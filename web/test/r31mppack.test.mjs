// Round 31 (multiplayer): the multiplayer pack ('mp'). Its collector (web/tools/packs/mp.mjs) for each edition: under
// the cap, data only (JSON, no code), and its honest size; the game's reader (game/mppack.js) takes every emote and
// outfit, plays the emotes as clips with finite joint angles that move, and refuses broken or hostile data.
//   node --import ./web/test/lib/three-node.mjs web/test/r31mppack.test.mjs
import { collect, CAPS } from '../tools/packs/mp.mjs';
import { loadMpPack, readEmotes, readOutfits } from '../src/game/mppack.js';
import { UPPER_CLIPS } from '../src/game/poses.js';
import { P } from '../src/game/figure.js';

let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[r31mppack] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };

const sizes = {};
for (const ed of ['full', 'light', 'mini']) {
    const items = await collect({ edition: ed, cap: CAPS[ed] });
    const total = items.reduce((a, i) => a + i.bytes.length, 0);
    sizes[ed] = total;
    check(total <= CAPS[ed] && items.length === 2, `${ed}: under the cap`, `${items.length} files, ${total} bytes of ${CAPS[ed]}`);
    // data only: every file is JSON, nothing that looks like code
    check(items.every((i) => { const t = new TextDecoder().decode(i.bytes); try { JSON.parse(t); } catch (e) { return false; } return !/<script|function\s*\(|=>|import\s|eval\(/.test(t); }), `${ed}: data only (JSON, no code)`);
}
// a tiny cap keeps only what fits, most useful first
const tiny = await collect({ edition: 'mini', cap: 8000 });
check(tiny.length === 1 && tiny[0].path === 'mp/emotes.json', 'a cap too small for both keeps the emotes (most useful) only');

// the game's reader, on the pack's own files
const items = await collect({ edition: 'full' });
const files = Object.fromEntries(items.map((i) => [i.path, i.bytes.buffer.slice(i.bytes.byteOffset, i.bytes.byteOffset + i.bytes.byteLength)]));
const pack = await loadMpPack(async (p) => files[`mp/${p}`] || null);      // (as multiplayer.js reads them: mp/<name> in the pack)
check(pack.emotes.length === 16 && pack.outfits.length === 40, 'every emote and outfit is read', `${pack.emotes.length} emotes, ${pack.outfits.length} outfits`);
let moving = 0, finite = true;
for (const e of pack.emotes) {
    const clip = UPPER_CLIPS[e.clip], o = new Float32Array(64), seen = new Set();
    for (let t = 0; t <= e.secs; t += 0.1) { o.fill(0); clip(o, t); seen.add(Array.from(o.slice(0, 40)).map((v) => v.toFixed(2)).join()); if (!o.every(Number.isFinite)) finite = false; }
    if (seen.size > 2) moving++;
}
check(finite && moving === pack.emotes.length, 'each emote plays as a clip of the animator: finite angles that move', `${moving} of ${pack.emotes.length}`);
const clap = UPPER_CLIPS[pack.emotes[0].clip], o = new Float32Array(64);
clap(o, 0.15);
check(Math.abs(o[P.LSR] + 0.28) < 0.01 && Math.abs(o[P.LSP] - 1.1) < 0.01, 'a key pose is met exactly at its moment (Clap, hands together at 0.15 s)', `LSR ${o[P.LSR].toFixed(3)}`);
const none = await loadMpPack(async () => null);
check(none.emotes.length === 0 && none.outfits.length === 0, 'without the pack: no emotes or outfits added (the game runs as before)');

// hostile or broken data is refused
const bad = readEmotes({ v: 1, emotes: [
    { name: 'Hack', secs: 1, joints: ['X'], keys: [{ t: 0, v: [1] }, { t: 1, v: [1] }] },                 // a whole-body joint (the pelvis): not an upper-body clip
    { name: 'Big', secs: 1, joints: ['RSP'], keys: [{ t: 0, v: [1e6] }, { t: 1, v: [0] }] },              // an angle off the scale
    { name: '<img src=x>', secs: 1, joints: ['RSP'], keys: [{ t: 0, v: [1] }, { t: 1, v: [0] }] },         // a name that is not a name
    { name: 'Back', secs: 2, joints: ['RSP'], keys: [{ t: 1, v: [1] }, { t: 0.5, v: [0] }] },             // time going backwards
    { name: 'Long', secs: 99, joints: ['RSP'], keys: [{ t: 0, v: [1] }, { t: 1, v: [0] }] },              // too long
    { name: 'Good', secs: 1, joints: ['RSP'], keys: [{ t: 0, v: [1] }, { t: 1, v: [0] }] },
] });
check(bad.length === 1 && bad[0].name === 'Good', 'broken or hostile emotes are refused, a good one kept', `${bad.length} kept`);
check(readOutfits({ v: 1, outfits: [{ name: 'X', shirt: -1, pants: 0, shoes: 0, hair: 0 }, { name: 'Y', shirt: 1, pants: 2, shoes: 3, hair: 4 }] }).length === 1 && readOutfits({ v: 2, outfits: [] }).length === 0, 'outfits are checked too');
console.log(`[r31mppack] sizes: full ${sizes.full} bytes, light ${sizes.light} bytes, mini ${sizes.mini} bytes`);
console.log(fails ? `[r31mppack] FAILED (${fails})` : '[r31mppack] passed');
process.exit(fails ? 1 : 0);
