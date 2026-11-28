// The sharper-picture boost and the floor (core/floor.js dropBoost): when the frame rate is threatened and the
// picture is drawn larger from spare speed, that is given back first and the floor's ladder is not touched; with no
// boost the floor behaves as before.   node web/test/boost.test.mjs
import { FloorGovernor } from '../src/core/floor.js';
let failed = 0;
const check = (ok, what) => { if (!ok) { failed++; console.error(`FAIL ${what}`); } };
function run(boost) {
    let dropped = 0, applied = [];
    const F = new FloorGovernor({ apply: (l) => applied.push(l), dropBoost: () => { dropped++; } });
    F.boost = boost;
    F.reset(); F.settleUntil = 0;
    // 60 ms frames (16 fps) for six seconds: far under the floor
    for (let i = 0; i < 100; i++) F.push(60, 10);
    return { dropped, applied, level: F.level, boost: F.boost, first: F.log.length ? F.log[0][2] : '' };
}
{
    const r = run(1.3);
    check(r.dropped === 1 && r.boost === 1, `boost dropped once (${r.dropped}) and cleared (${r.boost})`);
    check(r.first === 'boost off', `the first thing the floor did was to give the boost back (${r.first})`);
}
{
    const r = run(1);
    check(r.dropped === 0 && r.level > 0, `no boost: the ladder steps as before (level ${r.level})`);
}
if (failed) { console.error(`[boost] FAILED (${failed})`); process.exit(1); }
console.log('[boost] passed: the boost is given back before the floor takes a step');
