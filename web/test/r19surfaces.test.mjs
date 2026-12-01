// Round 19 (surfaces): checks that need no browser.
//   node --import ./web/test/lib/three-node.mjs web/test/r19surfaces.test.mjs
// 1 the surface settings follow the quality (nothing at Low and Very low, more as the level rises)
// 2 people re-dyed at spawn: casual jobs get new colours, uniforms and printed outfits never; the same look is never
//   shared between two spawns (no object reused), the four playable characters untouched
// 3 the car finishes carry flake numbers in range
import { SURF_Q, setSurfaceQuality, SURFQ, signAniso } from '../src/world/pbr/surfq.js';
import { ROSTER, varyLook, rosterLook, pickLook } from '../src/game/humanroster.js';
import { setLeafSeason, LEAF_SEASON } from '../src/world/foliage.js';

let fail = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fail++; };

// 1
const sum = (L) => SURF_Q[L][0][0] + SURF_Q[L][0][1] + SURF_Q[L][1].reduce((a, b) => a + b, 0);
ok(sum('verylow') === 0 && sum('low') === 0, 'Very low and Low: no anti-repetition, no new weathering');
ok(sum('medium') <= sum('high') && sum('high') <= sum('ultra') && sum('ultra') <= sum('hd'), 'more as the level rises');
setSurfaceQuality('ultra', false);
ok(SURFQ.uniforms.uAntiRep.value.x === 0 && SURFQ.uniforms.uWallAge.value.w === 0, 'the frame floor\'s walls step takes the costly parts away');
setSurfaceQuality('high', true);
ok(SURFQ.uniforms.uAntiRep.value.x === 1 && SURFQ.uniforms.uAntiRep.value.y === 0, 'High: natural ground hex-tiled, roads not');
ok(signAniso('ultra', { capabilities: { getMaxAnisotropy: () => 8 } }) === 8 && signAniso('low', null) === 4, 'sign anisotropy by level, clamped to the device');
setLeafSeason(45); const dry = LEAF_SEASON.value.x; setLeafSeason(225); const wet = LEAF_SEASON.value.x;
ok(dry > 0.7 && wet < 0.05 && LEAF_SEASON.value.y === 0, `Miami's calendar: dry season ${dry.toFixed(2)} in February, ${wet.toFixed(2)} in August, no autumn`);
setLeafSeason(200, 'autumn'); ok(LEAF_SEASON.value.y === 1, 'a temperate autumn chosen in the settings turns the leaves');

// 2
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const street = ROSTER.filter((e) => e.job === 'street' && !e.playable), police = ROSTER.filter((e) => e.job === 'police');
let dyed = 0; const cols = new Set();
for (let i = 0; i < 400; i++) { const e = street[i % street.length], l = varyLook(rosterLook(e), e, rnd); if (l.dye) { dyed++; if (l.dye.shirt !== undefined) cols.add(l.dye.shirt); } }
ok(dyed > 150 && cols.size > 12, `street people re-dyed: ${dyed} of 400 (printed outfits keep theirs), ${cols.size} shirt colours`);
let pd = 0; for (let i = 0; i < 200; i++) { const e = police[i % police.length], l = varyLook(rosterLook(e), e, rnd); if (l.dye && (l.dye.shirt !== undefined || l.dye.pants !== undefined)) pd++; }
ok(pd === 0, 'police uniforms are never re-dyed');
const e0 = street[0], a = varyLook(rosterLook(e0), e0, () => 0.1), b = varyLook(rosterLook(e0), e0, () => 0.1);
ok(a.gait && a.gait !== e0.gait && a.gait !== b.gait, 'a varied walk is a copy: the roster entry is untouched');
const pl = ROSTER.find((e) => e.playable); ok(!pl || varyLook(rosterLook(pl), pl, rnd).dye === undefined, 'the playable characters are untouched');
ok(typeof pickLook('ped', '', rnd) === 'object', 'pickLook still gives a look');

// 3 (carmaterial.js needs three.js's browser build; the numbers are read from the source)
const fs = await import('node:fs');
const src = fs.readFileSync(new URL('../src/vehicles/carmaterial.js', import.meta.url), 'utf8');
const sizes = [...src.matchAll(/flakeSize: (\d+)/g)].map((m) => +m[1]), tilts = [...src.matchAll(/flakeTilt: ([\d.]+)/g)].map((m) => +m[1]);
ok(sizes.length >= 4 && sizes.every((v) => v >= 200 && v <= 2000) && tilts.every((v) => v > 0 && v < 0.3), `flake sizes ${sizes.join(', ')} per metre, tilts ${tilts.join(', ')}`);
for (const f of ['garage.js', 'bodyshop.js']) { const t = fs.readFileSync(new URL(`../src/game/${f}`, import.meta.url), 'utf8'); ok(/candy: \d+/.test(t) && /metalflake: \d+/.test(t), `${f}: the new finishes have prices`); }

console.log(fail ? `${fail} check(s) failed` : 'all checks passed');
process.exit(fail ? 1 : 0);
