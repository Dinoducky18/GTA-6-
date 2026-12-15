// Round 31 (multiplayer): the multiplayer pack ('mp'). Its collector (web/tools/packs/mp.mjs) for each edition: under
// the cap, data only (JSON, no code), and its honest size; the game's reader (game/mppack.js) takes every emote and
// outfit, plays the emotes as clips with finite joint angles that move, and refuses broken or hostile data.
//   node --import ./web/test/lib/three-node.mjs web/test/r31mppack.test.mjs
import { collect, CAPS } from '../tools/packs/mp.mjs';
import { loadMpPack, readEmotes, readOutfits, readRaces, readLiveries } from '../src/game/mppack.js';
import { UPPER_CLIPS } from '../src/game/poses.js';
import { P } from '../src/game/figure.js';

let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[r31mppack] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };

const sizes = {};
for (const ed of ['full', 'light', 'mini']) {
    const items = await collect({ edition: ed, cap: CAPS[ed] });
    const total = items.reduce((a, i) => a + i.bytes.length, 0);
    sizes[ed] = total;
    check(total <= CAPS[ed] && items.length === (ed === 'mini' ? 4 : 14), `${ed}: under the cap`, `${items.length} files, ${total} bytes of ${CAPS[ed]}`);
    // data only: every file is JSON, nothing that looks like code
    check(items.every((i) => { const t = new TextDecoder().decode(i.bytes); try { JSON.parse(t); } catch (e) { return false; } return !/<script|function\s*\(|=>|import\s|eval\(/.test(t); }), `${ed}: data only (JSON, no code)`);
}
// a tiny cap keeps only what fits, most useful first
const tiny = await collect({ edition: 'mini', cap: 15000 });
check(tiny.length === 2 && tiny[0].path === 'mp/emotes.json' && tiny[1].path === 'mp/liveries.json', 'a small cap keeps what fits, most useful first', tiny.map((i) => i.path).join(', '));

// the game's reader, on the pack's own files
const items = await collect({ edition: 'full' });
const files = Object.fromEntries(items.map((i) => [i.path, i.bytes.buffer.slice(i.bytes.byteOffset, i.bytes.byteOffset + i.bytes.byteLength)]));
const pack = await loadMpPack(async (p) => files[`mp/${p}`] || null, 'miami');      // (as multiplayer.js reads them: mp/<name> in the pack)
check(pack.emotes.length === 28 && pack.outfits.length === 40 && pack.liveries.length === 24 && pack.races.length === 40 && pack.racesMini.length === 40, 'every emote, outfit, livery and Miami circuit is read', `${pack.emotes.length} emotes, ${pack.outfits.length} outfits, ${pack.liveries.length} liveries, ${pack.races.length} + ${pack.racesMini.length} circuits`);
// every city's circuits: loops (the last checkpoint back at the start), checkpoints 40-400 m apart, 1.2-12 km long
{
    let n = 0, bad = [];
    for (const [p, buf] of Object.entries(files)) {
        if (!p.startsWith('mp/races/')) continue;
        const rs = readRaces(JSON.parse(new TextDecoder().decode(buf)));
        for (const r of rs) {
            n++;
            const last = r.cp[r.cp.length - 1], back = Math.hypot(last[0] - r.start[0], last[1] - r.start[1]);
            let gapOk = true;
            for (let i = 1; i < r.cp.length; i++) { const d = Math.hypot(r.cp[i][0] - r.cp[i - 1][0], r.cp[i][1] - r.cp[i - 1][1]); if (d < 20 || d > 600) gapOk = false; }
            if (back > 80 || !gapOk || r.len < 1200 || r.len > 12000) bad.push(`${p} ${r.name}`);
        }
    }
    check(n === 440 && bad.length === 0, 'every circuit of the ten cities and the Mini island (40 each) is a loop with checkpoints at sensible gaps', `${n} circuits, ${bad.length} odd${bad.length ? ': ' + bad.slice(0, 3).join(', ') : ''}`);
}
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
check(readRaces({ v: 1, races: [{ name: 'X', start: [0, 0, 0], cp: [[0, 0], [1, 1], [2, 2]], len: 100 }, { name: 'Y', start: [0, 0, 0], cp: [[0, 0], [1, 1], [2, 2], [1e9, 0]], len: 100 }, { name: 'Z', start: [0, 0, 0], cp: [[0, 0], [1, 1], [2, 2], [3, 3]], len: 100 }] }).length === 1 && readLiveries({ v: 1, liveries: [{ name: 'A', paint: 1, trim: 2 }, { name: 'B', paint: -1, trim: 2 }] }).length === 1, 'circuits and liveries are checked (too short, off the map, bad colours refused)');
check(readOutfits({ v: 1, outfits: [{ name: 'X', shirt: -1, pants: 0, shoes: 0, hair: 0 }, { name: 'Y', shirt: 1, pants: 2, shoes: 3, hair: 4 }] }).length === 1 && readOutfits({ v: 2, outfits: [] }).length === 0, 'outfits are checked too');
console.log(`[r31mppack] sizes: full ${sizes.full} bytes, light ${sizes.light} bytes, mini ${sizes.mini} bytes`);
console.log(fails ? `[r31mppack] FAILED (${fails})` : '[r31mppack] passed');
process.exit(fails ? 1 : 0);
