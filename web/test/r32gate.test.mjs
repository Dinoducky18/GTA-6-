// Round 32: a race (missions/steps.js) and a trial (content/steps.js) keep the route on "Gate 1" after the first
// second. missions.js runs, once a second, a place check for any step with a place and no o.p (and every 3 s re-places a
// provisional one); before round 32 neither step set o.p, so that check moved the marker back to the start.
//   node --import ./web/test/lib/three-node.mjs web/test/r32gate.test.mjs
import { STEPS } from '../src/game/missions/steps.js';
import { CONTENT_STEPS } from '../src/game/content/steps.js';

let fails = 0;
const check = (ok, what) => { console.log(`[r32gate] ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };
for (const [name, step, provisional] of [['race', STEPS.race, false], ['race (provisional start)', STEPS.race, true], ['trial', CONTENT_STEPS.trial, false]]) {
    const routes = [];
    const M = {
        game: { playerPos: () => ({ x: 0, z: 0 }), audio: null },
        place: () => ({ x: 100, z: 200, provisional }),
        raceGates: (s) => Object.assign([{ x: s.x + 300, z: s.z }, { x: s.x + 600, z: s.z }, { x: s.x + 900, z: s.z }], { len: 900 }),
        route: (p, label) => routes.push(label),
        spawnRivals: () => [], cars: { remove() {} }, showGate() {}, timer() {}, note() {},
    };
    const m = { def: { id: 't' }, t: 0, stats: {} }, o = { def: { type: name.split(' ')[0], at: { same: 'start' }, legs: 3 }, i: 0, t: 0 };
    step.start(M, m, o);
    // the two checks of missions.js (lines 653 and 667), as written there
    const placeCheck = !!(o.def.at && !o.p);
    const provisionalCheck = !!(o.p && o.p.provisional);
    check(routes[routes.length - 1] === 'Gate 1' && !placeCheck && !provisionalCheck, `${name}: the route stays on Gate 1 (o.p ${o.p ? 'set' : 'missing'}, routes: ${routes.join(', ')})`);
}
console.log(fails ? `[r32gate] FAILED ${fails}` : '[r32gate] passed');
process.exit(fails ? 1 : 0);
