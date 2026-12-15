// Round 31 (multiplayer): what the multiplayer pack adds. The pack holds DATA only (web/tools/packs/mp.mjs collects
// it); everything that uses it is here, in the game. Without the pack, multiplayer works exactly the same with the
// three built-in emotes and the players' session colours.
//
//   emotes.json    more emotes: each a short animation of the arms, head and face given as key poses (joint angles at
//                  moments in time, figure.js names), played by the game's own animator as an upper-body clip. They take
//                  the emote numbers 3 and up on the wire; a friend's game without the pack shows the emote's name only
//   outfits.json   outfits for the lobby: shirt, trousers, shoes and hair colours, by name. Friends see each other in
//                  their chosen outfit (a game without the pack shows the session colour)
//   liveries.json  team colours for the race grid: each place on the grid gets its car painted in its team's colour
//   races/<city>.json  race circuits (loops) baked from that city's own road network (web/tools/packs/mp_bake_races.mjs):
//                  the lobby offers them beside the game's own six races (numbers 100 up); each is checked against the
//                  roads when used. races/miami_mini.json: circuits inside the Mini edition's island (numbers 300 up),
//                  read by every Miami game, so Mini, Light and Full can race them together
//
// Everything read is checked: sizes, names (letters, digits, spaces), numbers finite and in range, joint names known.
// Nothing from a pack is ever run as code.

import { P, UPPER } from './figure.js';
import { UPPER_CLIPS } from './poses.js';
import { MAX_EMOTE } from '../net/protocol.js';

const UPPER_NAMES = Object.keys(P).filter((k) => UPPER.includes(P[k]));
const NAME = /^[A-Za-z0-9 '!-]{1,24}$/;
const fin = (v) => typeof v === 'number' && Number.isFinite(v);

// A key-pose clip as an animator clip: smoothstep between the key poses; looped or held at the end
export function keyedClip(E) {
    const keys = E.keys, idx = E.joints.map((j) => P[j]), n = idx.length;
    return (o, t) => {
        const T = E.loop ? t % E.secs : Math.min(t, E.secs);
        let i = 0;
        while (i < keys.length - 2 && keys[i + 1].t <= T) i++;
        const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
        let k = b.t > a.t ? (T - a.t) / (b.t - a.t) : 0;
        k = k < 0 ? 0 : k > 1 ? 1 : k; k = k * k * (3 - 2 * k);
        for (let j = 0; j < n; j++) o[idx[j]] = a.v[j] + (b.v[j] - a.v[j]) * k;
    };
}

// emotes.json -> [{ name, secs, loop, joints, keys }] (checked), or [] when it is not right
export function readEmotes(json) {
    const out = [];
    if (!json || json.v !== 1 || !Array.isArray(json.emotes)) return out;
    for (const e of json.emotes.slice(0, MAX_EMOTE - 2)) {
        if (!e || !NAME.test(e.name) || !fin(e.secs) || e.secs <= 0 || e.secs > 12 || !Array.isArray(e.joints) || !Array.isArray(e.keys)) continue;
        if (!e.joints.length || e.joints.length > UPPER_NAMES.length || !e.joints.every((j) => UPPER_NAMES.includes(j))) continue;
        if (e.keys.length < 2 || e.keys.length > 64) continue;
        let prev = -1, ok = true;
        for (const k of e.keys) {
            if (!k || !fin(k.t) || k.t < prev || k.t > e.secs || !Array.isArray(k.v) || k.v.length !== e.joints.length || !k.v.every((v) => fin(v) && Math.abs(v) <= 3.5)) { ok = false; break; }
            prev = k.t;
        }
        if (ok) out.push({ name: e.name, secs: e.secs, loop: !!e.loop, joints: e.joints.slice(), keys: e.keys.map((k) => ({ t: k.t, v: k.v.slice() })) });
    }
    return out;
}
// outfits.json -> [{ name, shirt, pants, shoes, hair }] (checked)
export function readOutfits(json) {
    const col = (c) => Number.isInteger(c) && c >= 0 && c <= 0xffffff;
    if (!json || json.v !== 1 || !Array.isArray(json.outfits)) return [];
    return json.outfits.slice(0, 200).filter((o) => o && NAME.test(o.name) && col(o.shirt) && col(o.pants) && col(o.shoes) && col(o.hair)).map((o) => ({ name: o.name, shirt: o.shirt, pants: o.pants, shoes: o.shoes, hair: o.hair }));
}
// races/<city>.json -> [{ name, start: [x, z, yaw], cp: [[x, z], ...], len, laps }] (checked)
export function readRaces(json, limit = 60000) {
    if (!json || json.v !== 1 || !Array.isArray(json.races)) return [];
    const ok = (v) => fin(v) && Math.abs(v) < limit;
    return json.races.slice(0, 200).filter((r) => r && NAME.test(r.name) && Array.isArray(r.start) && r.start.length === 3 && r.start.every(ok)
        && Array.isArray(r.cp) && r.cp.length >= 4 && r.cp.length <= 200 && r.cp.every((c) => Array.isArray(c) && c.length === 2 && ok(c[0]) && ok(c[1])) && fin(r.len) && r.len > 0 && r.len < 50000)
        .map((r) => ({ name: r.name, start: r.start.slice(), cp: r.cp.map((c) => c.slice()), len: r.len, laps: Number.isInteger(r.laps) && r.laps >= 1 && r.laps <= 5 ? r.laps : 1 }));
}
// liveries.json -> [{ name, paint, trim }] (checked)
export function readLiveries(json) {
    const col = (c) => Number.isInteger(c) && c >= 0 && c <= 0xffffff;
    if (!json || json.v !== 1 || !Array.isArray(json.liveries)) return [];
    return json.liveries.slice(0, 64).filter((l) => l && NAME.test(l.name) && col(l.paint) && col(l.trim)).map((l) => ({ name: l.name, paint: l.paint, trim: l.trim }));
}

const parseJSON = (buf) => { try { return JSON.parse(new TextDecoder().decode(buf)); } catch (e) { return null; } };

// The pack's data for this game: { emotes, outfits, liveries, races } (empty lists without the pack).
// read(path) -> ArrayBuffer|null; city: the race file to read ('miami', 'newyork' ..., 'miami_mini' for the Mini island)
export async function loadMpPack(read, city) {
    const get = async (p) => { try { const b = await read(p); return b ? parseJSON(b) : null; } catch (e) { return null; } };
    // (the Mini island's circuits have numbers of their own, so a Mini player and a Full or Light player in Miami can race
    // the same one: every Miami game reads them; the city's own circuits only the editions that have the whole city)
    const mini = city === 'miami_mini';
    const [em, ou, li, ra, rm] = await Promise.all([get('emotes.json'), get('outfits.json'), get('liveries.json'), city && !mini ? get(`races/${city}.json`) : null, city === 'miami' || mini ? get('races/miami_mini.json') : null]);
    const emotes = readEmotes(em), outfits = readOutfits(ou), liveries = readLiveries(li), races = readRaces(ra), racesMini = readRaces(rm);
    // the emotes become clips of the animator, under names of their own
    emotes.forEach((e, i) => { e.clip = `mp_${i}`; UPPER_CLIPS[e.clip] = keyedClip(e); });
    return { emotes, outfits, liveries, races, racesMini };
}
