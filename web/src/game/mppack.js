// Round 31 (multiplayer): what the multiplayer pack adds. The pack holds DATA only (web/tools/packs/mp.mjs collects
// it); everything that uses it is here, in the game. Without the pack, multiplayer works exactly the same with the
// three built-in emotes and the players' session colours.
//
//   emotes.json    more emotes: each a short animation of the arms, head and face given as key poses (joint angles at
//                  moments in time, figure.js names), played by the game's own animator as an upper-body clip. They take
//                  the emote numbers 3 and up on the wire; a friend's game without the pack shows the emote's name only
//   outfits.json   outfits for the lobby: shirt, trousers, shoes and hair colours, by name. Friends see each other in
//                  their chosen outfit (a game without the pack shows the session colour)
//
// Everything read is checked: sizes, names (letters, digits, spaces), numbers finite and in range, joint names known.
// Nothing from a pack is ever run as code.

import { P, UPPER } from './figure.js';
import { UPPER_CLIPS } from './poses.js';
import { MAX_EMOTE } from '../net/protocol.js';

const UPPER_NAMES = Object.keys(P).filter((k) => UPPER.includes(P[k]));
const NAME = /^[A-Za-z0-9 '!-]{1,18}$/;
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
const parseJSON = (buf) => { try { return JSON.parse(new TextDecoder().decode(buf)); } catch (e) { return null; } };

// The pack's data for this game: { emotes, outfits } (empty lists without the pack). read(path) -> ArrayBuffer|null
export async function loadMpPack(read) {
    const get = async (p) => { try { const b = await read(p); return b ? parseJSON(b) : null; } catch (e) { return null; } };
    const [em, ou] = await Promise.all([get('emotes.json'), get('outfits.json')]);
    const emotes = readEmotes(em), outfits = readOutfits(ou);
    // the emotes become clips of the animator, under names of their own
    emotes.forEach((e, i) => { e.clip = `mp_${i}`; UPPER_CLIPS[e.clip] = keyedClip(e); });
    return { emotes, outfits };
}
