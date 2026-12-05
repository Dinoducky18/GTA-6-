// Round 22: the AI texture step's governor (web/src/assets/aiupscale/governor.js) against a made-up game, with no
// browser. The made-up game has a frame budget, a cost of its own every frame (main thread and graphics chip), a state
// and a speed; the made-up worker takes every grant in full (the worst case). The checks: never while moving faster
// than walking pace nor just after, never when the frame has no room, at most 4 ms, no frame over its budget because
// of it, it stands back after a late frame, and it works on the title screen and in a pause.
//
//   node web/test/aigovernor.test.mjs
import { AiGovernor, SLICE_MS, WALK, HOLD, COOL, MARGIN } from '../src/assets/aiupscale/governor.js';

let failed = 0;
const ok = (cond, what, detail = '') => { console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${what} ${detail}`); if (!cond) failed++; };
// a small repeatable random number
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

// One stretch of frames. cost(i) gives [busyMs, gpuMs] of the game alone. Returns what happened.
function run(g, n, state, speed, budget, cost, hidden = false) {
    const out = { frames: n, grants: 0, ms: 0, maxGrant: 0, over: 0, overAlone: 0, firstGrant: -1, kinds: new Set() };
    let carry = 0;                         // the work the last frame carried: it makes this frame's interval longer
    for (let i = 0; i < n; i++) {
        const [busy, gpu] = cost(i);
        const alone = Math.max(busy, gpu);
        // the frame as the player sees it: the game's own cost plus the work it carried, never shorter than the budget (the frame-rate cap)
        const total = alone + carry;
        const interval = Math.max(budget, total);
        if (alone > budget) out.overAlone++;
        else if (total > budget) out.over++;                   // over budget BECAUSE of the work
        const ms = g.frame(state, typeof speed === 'function' ? speed(i) : speed, interval, busy, gpu, budget, hidden);
        carry = ms;                         // (taken in full, on the graphics chip: the worst case)
        if (ms > 0) { out.grants++; out.ms += ms; out.maxGrant = Math.max(out.maxGrant, ms); out.kinds.add(g.kind); if (out.firstGrant < 0) out.firstGrant = i; g.sliceDone(ms * 0.6, 'gpu'); }
    }
    return out;
}

console.log('governor: title screen and pause');
{
    const g = new AiGovernor();
    const a = run(g, 300, 'title', 0, 16.7, () => [6, 9]);
    ok(a.grants === 300 && a.maxGrant <= SLICE_MS, 'on the title screen every frame carries a piece, of at most 4 ms', `(${a.grants} of 300, largest ${a.maxGrant} ms)`);
    ok(g.idle, 'and the heavy one-off steps are allowed there');
    const b = run(g, 120, 'paused', 0, 33.3, () => [2, 1]);
    ok(b.grants === 120 && [...b.kinds].join() === 'idle', 'the same in a pause');
    const c = run(g, 120, 'title', 0, 16.7, () => [6, 9], true);
    ok(c.grants === 0, 'nothing while the window is hidden', `(${g.words()})`);
}

console.log('governor: driving');
{
    const g = new AiGovernor();
    run(g, 60, 'title', 0, 33.3, () => [5, 10]);
    const a = run(g, 1800, 'playing', (i) => 8 + 20 * Math.abs(Math.sin(i / 200)), 33.3, () => [8 + rnd() * 4, 14 + rnd() * 6]);
    ok(a.grants === 0, 'no work in a minute of driving, although the frames have room', `(${a.grants} grants; "${g.words()}")`);
    // he stops: nothing for HOLD seconds, then work
    const b = run(g, 300, 'playing', 0, 33.3, () => [8, 14]);
    ok(b.firstGrant >= Math.floor(HOLD * 30) - 1, `after stopping, nothing for ${HOLD} s`, `(the first piece in frame ${b.firstGrant}: ${(b.firstGrant / 30).toFixed(2)} s)`);
    ok(b.grants > 200 && [...b.kinds].join() === 'room', 'then it works while he stands', `(${b.grants} of 300 frames)`);
    ok(!g.idle, 'but no heavy one-off step while playing');
    // walking is allowed, running is not
    const c = run(g, 300, 'playing', WALK - 0.4, 33.3, () => [8, 14]);
    ok(c.grants > 250, 'walking: it works', `(${c.grants} of 300)`);
    const d = run(g, 300, 'playing', 5.5, 33.3, () => [8, 14]);
    ok(d.grants === 0, 'running: it does not');
    // a crawl in traffic above walking pace
    const e = run(g, 300, 'playing', 3.0, 33.3, () => [8, 14]);
    ok(e.grants === 0, 'a car crawling at 11 km/h: it does not');
}

console.log('governor: a busy game');
{
    const g = new AiGovernor();
    // the game alone uses 31 of 33.3 ms: no room
    const a = run(g, 600, 'playing', 0, 33.3, () => [12, 30.5 + rnd()]);
    ok(a.grants === 0 && a.over === 0, 'a game that fills its frames: no work at all', `(${a.grants} grants; "${g.words()}")`);
    // 27 ms of 33.3: room for a small piece only
    const g2 = new AiGovernor();
    const b = run(g2, 600, 'playing', 0, 33.3, () => [12, 27 + rnd() * 0.5]);
    ok(b.grants > 0 && b.maxGrant <= 33.3 - 27 - MARGIN + 0.01, 'a game with a little room: pieces no larger than the room', `(largest ${b.maxGrant.toFixed(2)} ms of ${(33.3 - 27 - MARGIN).toFixed(1)} free)`);
    ok(b.over === 0, 'and no frame over its budget because of them', `(${b.over} of ${b.frames})`);
    // a game whose cost jumps about: quiet stretches of 10 ms and heavy ones of 32 ms, a second or two each
    const g3 = new AiGovernor();
    let heavy = false, left = 0, heavyFrames = 0, grantsInHeavy = 0;
    const c = run(g3, 3600, 'playing', 0, 33.3, () => { if (--left <= 0) { heavy = !heavy; left = 30 + Math.floor(rnd() * 60); } if (heavy) heavyFrames++; return heavy ? [14, 31 + rnd() * 1.5] : [7, 10 + rnd() * 3]; });
    ok(c.grants > 60, 'a game that is busy in spells: it works in the quiet spells', `(${c.grants} of ${c.frames} frames)`);
    ok(c.over <= c.frames * 0.005, 'frames over budget because of it: under 0.5 % (only the first frame of a busy spell that begins without warning after two quiet seconds can still carry a piece)', `(${c.over} of ${c.frames}; the game alone was over in ${c.overAlone})`);
    ok(g3.lateAfterGrant >= c.over, 'every such frame made it stand back', `(${g3.lateAfterGrant} times, ${COOL} s each)`);
    void grantsInHeavy; void heavyFrames;
}

console.log('governor: a late frame');
{
    const g = new AiGovernor();
    run(g, 120, 'playing', 0, 33.3, () => [8, 14]);
    ok(g.granted, 'working while standing');
    // one frame comes late (60 ms on screen)
    g.frame('playing', 0, 60, 8, 14, 33.3, false);
    const a = run(g, Math.floor(COOL * 30) - 2, 'playing', 0, 33.3, () => [8, 14]);
    ok(a.grants === 0, `after a late frame: nothing for ${COOL} s`, `("${g.words()}")`);
    ok(g.slice <= SLICE_MS / 2, 'and the pieces are halved', `(${g.slice} ms)`);
    const b = run(g, 900, 'playing', 0, 33.3, () => [8, 14]);
    ok(b.grants > 800 && g.slice === SLICE_MS, 'then it works again and the pieces grow back', `(${g.slice} ms)`);
}

console.log('governor: a 60-a-second game');
{
    const g = new AiGovernor();
    const a = run(g, 1200, 'playing', 0, 16.7, () => [5, 9 + rnd()]);
    ok(a.grants > 1100 && a.over === 0 && a.maxGrant <= SLICE_MS, 'room of 6 ms: pieces of 4 ms, no frame over', `(${a.grants} grants, largest ${a.maxGrant} ms, ${a.over} over)`);
    const r = g.report();
    ok(r.sliceOver === 0 && r.sliceMaxMs <= SLICE_MS, 'no piece reported over 4 ms', `(longest ${r.sliceMaxMs} ms of ${r.slices})`);
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nall governor checks passed');
process.exit(failed ? 1 : 0);
