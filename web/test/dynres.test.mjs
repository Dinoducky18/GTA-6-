// Dynamic resolution (core/dynres.js) with a simulated machine: no browser.
//
//   node web/test/dynres.test.mjs
//
// The machine: a 60 Hz screen, the frame-rate cap at 60 (or 30), the graphics chip's time a fixed part plus a
// part that follows the pixels (scale squared), the main thread's own time, a little noise. A frame is on
// screen for whole refreshes. Checked: a drop is answered within a second; the way back is slow and in
// notches; a load that sits near the limit does not make the scale swing; single long frames and a busy main
// thread do not lower it; without a chip timer late frames drive it; Automatic at Ultra waits for a missed cap;
// Off never moves; the floor's link (hasRoom / atTop) says what the floor may do.
import { DynRes, STEP, MIN_SCALE } from '../src/core/dynres.js';
import { FloorGovernor, STEPS } from '../src/core/floor.js';

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('FAIL ' + msg); } else console.log('ok   ' + msg); };
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

// runs secs seconds; scene(t) -> { fixed, pix, cpu } in ms at scale 1; returns a trace
function run(d, secs, scene, opts = {}) {
    const period = 1000 / 60, cap = opts.cap || 60, budget = 1000 / cap;
    const trace = [];
    let t = 0;
    while (t < secs) {
        const s = scene(t);
        const noise = 1 + (rnd() - 0.5) * (opts.noise ?? 0.08);
        const gpu = (s.fixed + s.pix * d.scale * d.scale) * noise;
        const cpu = s.cpu * (1 + (rnd() - 0.5) * 0.1);
        let work = Math.max(gpu, cpu, budget - 0.01);
        if (s.spike && rnd() < s.spike) work += 60;
        const ms = Math.ceil(work / period - 1e-6) * period;
        d.push(ms, cpu, opts.noTimer ? -1 : gpu);
        t += ms / 1000;
        trace.push([t, d.scale, gpu, ms]);
    }
    return trace;
}
const changesAfter = (tr, t0) => { let n = 0; for (let i = 1; i < tr.length; i++) if (tr[i][0] > t0 && tr[i][1] !== tr[i - 1][1]) n++; return n; };
const scaleAt = (tr, t) => { let s = tr[0][1]; for (const r of tr) { if (r[0] > t) break; s = r[1]; } return s; };

// 1. a heavy scene at Medium (chip 22 ms at full size against a 16.7 ms budget): down within a second, then still
{
    const d = new DynRes().configure('auto', 'medium', 60);
    const tr = run(d, 60, () => ({ fixed: 4, pix: 18, cpu: 6 }));
    check(scaleAt(tr, 1.1) < 0.97, `heavy scene: the scale drops within a second (at 1.1 s: ${scaleAt(tr, 1.1).toFixed(3)})`);
    const end = d.scale, g = 4 + 18 * end * end;
    check(g < 16.7 * 0.95, `heavy scene: the chip's time fits after it settles (${g.toFixed(1)} ms at ${end.toFixed(3)})`);
    check(changesAfter(tr, 10) <= 2, `heavy scene: at most two changes after it settled (${changesAfter(tr, 10)})`);
}
// 2. the scene gets lighter: back up, slowly and in notches
{
    const d = new DynRes().configure('auto', 'medium', 60);
    const tr = run(d, 80, (t) => (t < 20 ? { fixed: 4, pix: 18, cpu: 6 } : { fixed: 3, pix: 8, cpu: 6 }));
    const low = scaleAt(tr, 19.9);
    check(low < 0.9, `lighter scene: it was down before (${low.toFixed(3)})`);
    check(scaleAt(tr, 21) <= low + STEP + 1e-6, `lighter scene: no more than a notch up in the first second (${scaleAt(tr, 21).toFixed(3)})`);
    check(d.scale > 0.999, `lighter scene: back at the full picture in time (${d.scale.toFixed(3)})`);
    let maxJump = 0; for (let i = 1; i < tr.length; i++) if (tr[i][1] > tr[i - 1][1]) maxJump = Math.max(maxJump, tr[i][1] - tr[i - 1][1]);
    check(maxJump <= STEP + 1e-6, `lighter scene: every step up is one notch (largest ${maxJump.toFixed(3)})`);
}
// 3. a load right at the limit, with noise: no swinging
{
    const d = new DynRes().configure('auto', 'medium', 60);
    const tr = run(d, 300, () => ({ fixed: 3, pix: 13.2, cpu: 5 }), { noise: 0.2 });
    const n = changesAfter(tr, 20);
    check(n <= 8, `load at the limit: few changes in 280 s (${n}), undone steps up ${d.undone}, wait ${d.hold} s`);
}
// 4. single long frames among good ones: no change
{
    const d = new DynRes().configure('auto', 'medium', 60);
    run(d, 60, () => ({ fixed: 3, pix: 7, cpu: 5, spike: 0.004 }));
    check(d.scale === 1 && d.downs === 0, `hitches only: the scale stays at the top (${d.scale}, downs ${d.downs})`);
}
// 5. the main thread is what is slow: fewer pixels would not help, nothing moves
{
    const d = new DynRes().configure('auto', 'medium', 60);
    run(d, 30, () => ({ fixed: 3, pix: 7, cpu: 24 }));
    check(d.scale === 1, `busy main thread: the scale stays (${d.scale})`);
}
// 6. no chip timer: late frames drive it down; then room brings it back
{
    const d = new DynRes().configure('auto', 'low', 60);
    const tr = run(d, 200, (t) => (t < 30 ? { fixed: 4, pix: 18, cpu: 5 } : { fixed: 2, pix: 6, cpu: 5 }), { noTimer: true });
    check(scaleAt(tr, 3) < 1, `no chip timer: late frames take it down (${scaleAt(tr, 3).toFixed(3)} at 3 s)`);
    check(scaleAt(tr, 29) >= MIN_SCALE.low - 1e-6, `no chip timer: never under the level's minimum (${scaleAt(tr, 29).toFixed(3)})`);
    check(d.scale > 0.999, `no chip timer: back up when there is room (${d.scale.toFixed(3)})`);
}
// 7. Automatic at Ultra: armed; a machine that holds its rate keeps the full picture; a missed cap starts it
{
    const d = new DynRes().configure('auto', 'ultra', 60);
    run(d, 30, () => ({ fixed: 3, pix: 10, cpu: 5 }));
    check(!d.on && d.scale === 1, `Ultra, holding its rate: armed only, full picture (on ${d.on})`);
    const tr = run(d, 30, () => ({ fixed: 4, pix: 18, cpu: 5 }));
    check(d.on && d.scale < 1, `Ultra, cap missed: it starts working (on ${d.on}, scale ${d.scale.toFixed(3)})`);
    check(scaleAt(tr, 2) === 1, 'Ultra: not before the cap was missed for a while');
    check(d.scale >= MIN_SCALE.ultra - 1e-6, `Ultra: never under its minimum ${MIN_SCALE.ultra} (${d.scale.toFixed(3)})`);
}
// 8. Off: never moves; Strict floor on Automatic: off
{
    const d = new DynRes().configure('off', 'low', 60);
    run(d, 20, () => ({ fixed: 4, pix: 30, cpu: 5 }));
    check(d.scale === 1 && !d.on, 'Off: the scale never moves');
    const e = new DynRes().configure('auto', 'low', 60, true);
    run(e, 20, () => ({ fixed: 4, pix: 30, cpu: 5 }));
    check(e.scale === 1 && !e.on, 'Automatic with the floor on Strict: off');
    const f = new DynRes().configure('on', 'ultra', 60);
    run(f, 10, () => ({ fixed: 4, pix: 30, cpu: 5 }));
    check(f.on && f.scale < 1, 'On at Ultra: works at once');
}
// 9. the cap at 30: the budget is 33 ms, a 22 ms chip has room
{
    const d = new DynRes().configure('auto', 'medium', 30);
    run(d, 30, () => ({ fixed: 4, pix: 18, cpu: 6 }), { cap: 30 });
    check(d.scale === 1, `cap 30: a 22 ms frame fits, no change (${d.scale})`);
}
// 10. the floor's link: room while above the minimum, at the top when back
{
    const d = new DynRes().configure('auto', 'medium', 60);
    check(!d.hasRoom() || d.scale > d.min, 'link: hasRoom at the top');
    check(d.atTop(), 'link: atTop at the start');
    run(d, 30, () => ({ fixed: 6, pix: 60, cpu: 5 }));
    check(d.scale <= d.min + 1e-6 && !d.hasRoom(), `link: at the minimum there is no room left for the floor to wait on (${d.scale.toFixed(3)})`);
    let downs = 0; d.hooks.stepDown = () => downs++;
    run(d, 10, () => ({ fixed: 1, pix: 4, cpu: 5 }));
    run(d, 1, () => ({ fixed: 6, pix: 60, cpu: 5 }));
    check(downs > 0, 'link: a step down tells the game (the floor undoes a step it just gave back)');
}
// 11. the frame floor with dynamic resolution on: no resolution step ever; no graphics step while the scale has room;
// graphics steps once it is at its minimum; none given back until the scale is at the top
{
    const d = new DynRes().configure('auto', 'medium', 30);
    const F = new FloorGovernor({ resRoom: () => d.hasRoom(), resTop: () => d.atTop() });
    F.configure('gentle', 30, false); F.dynRes = true;
    const period = 1000 / 60;
    let pix = 70;      // a chip far too slow for 30 a second, even at the minimum scale
    const step = (secs) => { for (let t = 0; t < secs;) { const gpu = (4 + pix * d.scale * d.scale) * (1 + (rnd() - 0.5) * 0.06); const ms = Math.ceil(Math.max(gpu, 1000 / 30 - 0.01) / period - 1e-6) * period; d.push(ms, 6, gpu); F.push(ms, 6, gpu); t += ms / 1000; } };
    step(1.2);
    check(F.taken.length === 0 || d.scale <= d.min + 1e-6, `floor link: nothing taken while the scale was still going down (taken ${F.taken.join(',') || '-'}, scale ${d.scale.toFixed(3)})`);
    step(40);
    check(!F.taken.some((id) => STEPS[id].set.res !== undefined), `floor link: no resolution step taken (${F.taken.join(',') || '-'})`);
    check(F.taken.length > 0 && d.scale <= d.min + 1e-6, `floor link: graphics steps once the scale is at its minimum (${F.taken.join(',') || '-'})`);
}
// 12. one setting (round 20): a save from before it with Automatic resolution off loads as Dynamic resolution Off;
// a save with it on, or a new player, gets Automatic; the merged rule in the game (dynResFrame) honours either Off
{
    const store = new Map();
    globalThis.window = { localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } };
    const { loadSettings } = await import('../src/core/settings.js');
    store.set('sbs.migrated', '1');
    store.set('sbs.settings.v1', JSON.stringify({ quality: 'medium', autoRes: false, wxv: 2, fpv: 2 }));
    const a = loadSettings();
    check(a.dynRes === 'off' && a.drv === 1, `old save with Automatic resolution off: Dynamic resolution Off (${a.dynRes})`);
    store.set('sbs.settings.v1', JSON.stringify({ quality: 'medium', autoRes: true, wxv: 2, fpv: 2 }));
    check(loadSettings().dynRes === 'auto', 'old save with Automatic resolution on: Automatic');
    store.set('sbs.settings.v1', JSON.stringify({ quality: 'medium', autoRes: true, dynRes: 'off', drv: 1, wxv: 2, fpv: 2 }));
    check(loadSettings().dynRes === 'off', 'a new save keeps its own choice');
    const { dynResFrame } = await import('../src/core/dynres.js');
    const game = { state: 'playing', settings: { quality: 'medium', dynRes: 'auto', autoRes: true, fpsCap: 60, frameFloor: 'gentle' }, eff: { resScale: 1 }, resScale: 1, dynRes: new DynRes(), boost: 1 };
    dynResFrame(game, 16.7, 4);
    check(game.dynRes.on, 'the game: Automatic at Medium is on');
    game.settings.dynRes = 'off'; game.dynRes._cfgT = 0; dynResFrame(game, 16.7, 4);
    check(!game.dynRes.on && game.settings.autoRes === false, 'Settings: Off turns both rules off');
    game.settings.dynRes = 'auto'; game.dynRes._cfgT = 0; dynResFrame(game, 16.7, 4);
    check(game.dynRes.on && game.settings.autoRes === true, 'Settings: back to Automatic turns both on');
    game.settings.autoRes = false; game.dynRes._cfgT = 0; dynResFrame(game, 16.7, 4);
    check(!game.dynRes.on, 'the old flag switched off by other code (a fixed size wanted): off here too');
    delete globalThis.window;
}
// 13. (round 22) held by picture size alone ("Max quality, locked 30": Dynamic resolution On, the frame floor Off, the cap
// at 30): the slowest 1 % of frames stays at 27 a second or better, the scale stays between 50 % and 100 %, down fast, up slowly
{
    const low1 = (tr, t0 = 0) => { const a = tr.filter((r) => r[0] > t0).map((r) => r[3]).sort((x, y) => x - y); return 1000 / a[Math.min(a.length - 1, Math.floor(a.length * 0.99))]; };
    const minScale = (tr) => tr.reduce((m, r) => Math.min(m, r[1]), 1), maxScale = (tr, t0) => tr.filter((r) => r[0] > t0).reduce((m, r) => Math.max(m, r[1]), 0);
    const lock = () => new DynRes().configure('on', 'hd', 30, false, true);
    // a. a chip that needs 52 ms for the full picture (19 frames a second): two minutes
    {
        const d = lock();
        check(d.lock && d.on && d.min === 0.5, `locked: on, bounds 50 % to 100 % (min ${d.min})`);
        const tr = run(d, 120, () => ({ fixed: 6, pix: 46, cpu: 9 }), { cap: 30 });
        check(scaleAt(tr, 0.6) < 0.9, `locked, slow chip: down within 0.6 s (${scaleAt(tr, 0.6).toFixed(3)})`);
        check(low1(tr, 2) >= 27, `locked, slow chip: the slowest 1 % of frames after the first 2 s is ${low1(tr, 2).toFixed(1)} a second (27 or more)`);
        check(low1(tr) >= 27, `locked, slow chip: and over the whole two minutes, the start included: ${low1(tr).toFixed(1)}`);
        check(minScale(tr) >= 0.5 - 1e-6 && d.scale < 0.85 && d.scale > 0.5, `locked, slow chip: settles between the bounds (${d.scale.toFixed(3)}, lowest ${minScale(tr).toFixed(3)})`);
        check(changesAfter(tr, 20) <= 6, `locked, slow chip: it does not swing (${changesAfter(tr, 20)} changes after 20 s)`);
    }
    // b. a chip so slow that half the picture is not enough (120 ms at full size): it stops at 50 % and stays
    {
        const d = lock();
        const tr = run(d, 30, () => ({ fixed: 20, pix: 100, cpu: 9 }), { cap: 30 });
        check(Math.abs(d.scale - 0.5) < 1e-6 && minScale(tr) >= 0.5 - 1e-6, `locked, hopeless chip: stops at 50 % (${d.scale.toFixed(3)})`);
    }
    // c. the load comes and goes slowly (a drive through town and out: 24 to 44 ms at full size, a round every 60 s)
    {
        const d = lock();
        const tr = run(d, 240, (t) => ({ fixed: 5, pix: 29 + 10 * Math.sin(t / 60 * 2 * Math.PI), cpu: 9 }), { cap: 30 });
        check(low1(tr, 2) >= 27, `locked, a load that comes and goes: slowest 1 % ${low1(tr, 2).toFixed(1)} a second`);
        check(maxScale(tr, 5) > 0.9, `locked, a load that comes and goes: the picture comes back when there is room (up to ${maxScale(tr, 5).toFixed(3)})`);
        let up = 0; for (let i = 1; i < tr.length; i++) if (tr[i][1] > tr[i - 1][1]) up = Math.max(up, tr[i][1] - tr[i - 1][1]);
        check(up <= STEP + 1e-6, `locked: every step up is one notch (largest ${up.toFixed(3)})`);
    }
    // d. sudden heavy scenes, four in two minutes (a light 20 ms chip that jumps to 48 ms for 12 s)
    {
        const d = lock();
        const tr = run(d, 120, (t) => ({ fixed: 5, pix: (t % 30) > 18 ? 43 : 15, cpu: 9 }), { cap: 30 });
        check(low1(tr) >= 27, `locked, sudden heavy scenes: slowest 1 % ${low1(tr).toFixed(1)} a second`);
        const slow = tr.filter((r) => r[3] > 37).length;
        check(slow <= 4 * 5, `locked, sudden heavy scenes: at most five slow frames each (${slow} in four)`);
    }
    // e. hitches of the main thread do not shrink the picture (a chunk built, a collection: 3 frames in 100 take 60 ms more)
    {
        const d = lock();
        const tr = run(d, 60, () => ({ fixed: 5, pix: 14, cpu: 9, spike: 0.03 }), { cap: 30 });
        check(d.scale > 0.999 && minScale(tr) > 0.95, `locked: single long frames of the main thread leave the picture alone (${d.scale.toFixed(3)}, lowest ${minScale(tr).toFixed(3)})`);
    }
    // f. no chip timer: late frames alone drive it, and the slowest 1 % still holds once it has settled
    {
        const d = lock();
        const tr = run(d, 180, () => ({ fixed: 6, pix: 40, cpu: 9 }), { cap: 30, noTimer: true });
        check(d.scale < 0.9, `locked, no chip timer: down on late frames (${d.scale.toFixed(3)})`);
        check(low1(tr, 60) >= 27, `locked, no chip timer: slowest 1 % after the first minute ${low1(tr, 60).toFixed(1)} a second`);
    }
    // g. the game's side: On with the floor Off is the locked rule; with the floor on it is the ordinary one
    {
        globalThis.window = {};
        const { dynResFrame } = await import('../src/core/dynres.js');
        const game = { state: 'playing', settings: { quality: 'ultra', dynRes: 'on', autoRes: true, fpsCap: 30, frameFloor: 'off' }, eff: { resScale: 1 }, resScale: 1, dynRes: new DynRes(), boost: 1 };
        dynResFrame(game, 33.3, 4);
        check(game.dynRes.lock && game.dynRes.min === 0.5, 'the game: Dynamic resolution On and the frame floor Off: held by picture size alone, down to 50 %');
        game.settings.frameFloor = 'gentle'; game.dynRes._cfgT = 0; dynResFrame(game, 33.3, 4);
        check(!game.dynRes.lock && game.dynRes.min === MIN_SCALE.ultra, `the game: with the frame floor on, the level's own bound (${game.dynRes.min})`);
        delete globalThis.window;
    }
}
console.log(fails ? `dynres: ${fails} FAILED` : 'dynres: all passed');
process.exit(fails ? 1 : 0);
