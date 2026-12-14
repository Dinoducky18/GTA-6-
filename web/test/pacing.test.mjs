// The frame rate without a browser: the pace on screens of several refresh rates, and the
// tuner holding a target by its 1 % low (down: the even rate, then the quality; up again
// only with room).
//
//   node web/test/pacing.test.mjs
import { Pacing } from '../src/render/pacing.js';
import { AutoTune } from '../src/core/autotune.js';
import { DEFAULTS } from '../src/core/settings.js';

let failed = 0;
const check = (ok, what) => { if (!ok) { failed++; console.error(`FAIL ${what}`); } };
const log = (s) => console.log(`[pacing] ${s}`);

// ---- the pace: frames drawn on a screen of `hz` with a target, for `secs` seconds
function run(hz, cap, secs = 4, jitter = 0.3, atLeast = false) {
    const P = new Pacing(), period = 1000 / hz, drawn = [];
    P.atLeast = atLeast;
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
    // (the screen is measured for a second and a half first, as behind the loading screen)
    for (let i = 0; i < Math.round(hz * (secs + 1.5)); i++) {
        const now = 1000 + i * period + rnd() * jitter;
        if (P.tick(now, cap) && i > hz * 1.5) drawn.push(i);
    }
    const gaps = [];
    for (let i = 1; i < drawn.length; i++) gaps.push(drawn[i] - drawn[i - 1]);
    const kinds = [...new Set(gaps)].sort((a, b) => a - b);
    return { fps: drawn.length / secs, kinds, P };
}
for (const [hz, cap, fps, kinds] of [
    [60, 60, 60, [1]], [60, 30, 30, [2]], [60, 0, 60, [1]], [60, 45, 45, [1, 2]],
    [144, 60, 72, [2]], [144, 45, 48, [3]], [144, 30, 28.8, [5]], [144, 0, 144, [1]],
    [120, 60, 60, [2]], [120, 45, 40, [3]], [120, 30, 30, [4]],
    [90, 45, 45, [2]], [90, 30, 30, [3]], [75, 60, 75, [1]], [75, 30, 25, [3]], [165, 60, 55, [3]], [240, 60, 60, [4]], [50, 30, 25, [2]],
]) {
    const r = run(hz, cap);
    check(Math.abs(r.fps - fps) < 1.2 && r.kinds.join() === kinds.join(), `${cap || 'unlimited'} on ${hz} Hz: ${r.fps.toFixed(1)} a second in gaps of ${r.kinds.join('/')} refreshes, expected ${fps} in ${kinds.join('/')}`);
    check(Math.abs(r.P.refreshHz - hz) < hz * 0.02, `${hz} Hz measured as ${r.P.refreshHz.toFixed(1)}`);
}
{
    const l60 = run(60, 60).P.ladder().map((r) => Math.round(r.rate)), l144 = run(144, 60).P.ladder().map((r) => Math.round(r.rate)), l90 = run(90, 60).P.ladder().map((r) => Math.round(r.rate));
    log(`even rates: 60 Hz ${l60.join(', ')}; 144 Hz ${l144.join(', ')}; 90 Hz ${l90.join(', ')}`);
    check(l60.join() === '60,30' && l144.join() === '72,48,29' && l90.join() === '45,30', 'the ladders of even rates');
    // a slow device (every frame takes three refreshes) does not fool the measurement once a few frames were on time
    const P = new Pacing();
    let t = 0;
    for (let i = 0; i < 200; i++) { t += (i % 20 === 0 ? 1 : 3) * 16.667; P.tick(t, 60); }
    check(Math.abs(P.refreshHz - 60) < 1, `a slow device's screen measured as ${P.refreshHz.toFixed(1)} Hz`);
}

{
    // a device that is called only every 2nd refresh (its frames take 20 to 30 ms) and a target of 30 on 60 Hz:
    // every call draws (30 a second), not every other one (15)
    const P = new Pacing();
    let t = 0, drawn = 0, calls = 0;
    for (let i = 0; i < 120; i++) { t += 16.667; P.tick(t, 30); }
    for (let i = 0; i < 120; i++) { t += 33.333; calls++; if (P.tick(t, 30)) drawn++; }
    check(drawn === calls, `a device two refreshes a frame with a target of 30: ${drawn} of ${calls} calls drawn`);
    // ... and one called every 3rd refresh with a target of 30 draws every time too
    drawn = 0; calls = 0;
    for (let i = 0; i < 90; i++) { t += 50; calls++; if (P.tick(t, 30)) drawn++; }
    check(drawn === calls, `a device three refreshes a frame with a target of 30: ${drawn} of ${calls} calls drawn`);
}

{
    // a device never once on time (called every 2nd refresh from the start) is not taken for a 30 Hz screen
    const P = new Pacing();
    for (let i = 0; i < 400; i++) P.tick(1000 + i * 33.37, 60);
    check(Math.abs(P.refreshHz - 60) < 1.5 && P.plan(60).rate > 55, `a device called every 2nd refresh: screen taken as ${P.refreshHz.toFixed(1)} Hz`);
}

// ---- the tuner: a game that takes `ms` of work a frame at a level, on a 60 Hz screen
function world(fpsCap, costOf) {
    // (round 28: the frame floor's Strict mode, the old behaviour this test was written for: since round 8 the default
    // Gentle floor lowers the picture level only after its own steps are used up, and floor30.test.mjs tests that)
    const settings = { ...DEFAULTS, fpsCap, quality: 'high', autoRes: false, manual: {}, frameFloor: 'strict', device: { v: 1, raw: '', tier: 4, stepped: null } };
    const T = new AutoTune(settings);
    const P = new Pacing();
    for (let i = 0; i < 120; i++) P.tick(i * 16.667, 60);
    const said = [];
    const game = { state: 'playing', settings, pacing: P, resScale: 1, rawDt: 0, applySettings() {}, ui: { message: (t) => said.push(t) }, post: { needsPrograms: () => false } };
    T.game = game;
    // one frame: its work decides how many refreshes it is on screen at the pace of now
    const step = () => {
        const pc = T.pace(game), n = Math.max(1, P.plan(pc.cap).n || 1);
        const ms = costOf(settings.quality);
        const refreshes = Math.max(n, Math.ceil(ms / 16.667 - 1e-6));
        const dt = refreshes * 16.667 / 1000;
        game.rawDt = dt;
        T.govern(game, dt, ms * 0.6);           // (of which the main thread's share)
        return dt;
    };
    const play = (secs) => { let t = 0; while (t < secs) t += step(); return `${settings.quality}@${Math.round(T.pace(game).fps)}`; };
    return { T, settings, game, play, said };
}
{
    // High costs 24 ms, Medium 19, Low 14: 60 cannot be held at High, 30 can
    const cost = { ultra: 30, high: 24, medium: 19, low: 14, verylow: 10 };
    const A = world('auto', (q) => cost[q]);
    const a1 = A.play(8), a2 = A.play(30), a3 = A.play(120);
    log(`Automatic, High at 24 ms a frame: ${a1} after 8 s, ${a2} after 38 s, ${a3} after 158 s; said: ${A.said.join(' | ')}`);
    check(a1 === 'high@60' && a2 === 'high@30' && a3 === 'high@30', 'Automatic: the rate goes to an even 30 and the picture stays');
    check(A.settings.device.rung === 1 && !A.settings.device.stepped, 'Automatic: the rung is kept with the settings');
    // 60 chosen by hand: the quality goes down until 60 holds
    const B = world(60, (q) => cost[q]);
    const b1 = B.play(8), b2 = B.play(60);
    log(`60 by hand: ${b1} after 8 s, ${b2} after 68 s; said: ${B.said.join(' | ')}`);
    check(b1 === 'high@60' && b2 === 'low@60', '60 by hand: the picture quality goes down until 60 holds');
    check(B.settings.device.stepped && B.settings.device.stepped.quality === 'high', 'the settings remember where it was');
    // the scene gets lighter: everything costs a third. It goes back up, one level at a time, after a wait
    cost.high = 8; cost.medium = 6; cost.low = 5;
    const b3 = B.play(30), b4 = B.play(40), b5 = B.play(120);
    log(`... then lighter: ${b3} after 30 s, ${b4} after 70 s, ${b5} after 190 s; said: ${B.said.slice(-2).join(' | ')}`);
    check(b3 === 'low@60' && b4 === 'medium@60' && b5 === 'high@60' && !B.settings.device.stepped, 'with room it goes back up, a level at a time');
    // Automatic comes back to 60 the same way
    const a4 = A.play(30), a5 = A.play(40);
    log(`Automatic, lighter: ${a4} after 30 s, ${a5} after 70 s`);
    check(a4 === 'high@30' && a5 === 'high@60', 'Automatic: back to 60 with room');
    // a step up that does not hold doubles the wait: the graphics chip, not the main thread, is the limit
    const c = world('auto', () => 24);
    const game = c.game; let ups = 0;
    const orig = c.T.stepUp.bind(c.T); c.T.stepUp = (...a) => { ups++; return orig(...a); };
    // (the main thread is idle: 2 ms of 24; the rest is the chip)
    const gov = c.T.govern.bind(c.T); c.T.govern = (g, dt) => gov(g, dt, 2);
    c.play(600);
    log(`a chip-bound device on Automatic: ${ups} tries to go back to 60 in ten minutes, wait now ${c.T.hold} s, at ${Math.round(c.T.pace(game).fps)} a second`);
    check(ups >= 1 && ups <= 4 && c.T.hold >= 180, 'a step up that does not hold is tried less and less often');
    // a hand-chosen quality is left alone; an uneven target (45 on 60 Hz) is not taken for missed frames
    const D = world(60, () => 24); D.settings.manual.quality = true;
    check(D.play(60) === 'high@60', 'a quality chosen by hand is left alone');
    const E = world(45, () => 12);
    check(E.play(60) === 'high@45' && !E.settings.device.stepped, '45 on a 60 Hz screen: its uneven frames are not counted as late');
}
// (round 29) the Mini edition: 30 is a floor too - the most refreshes per frame that still give 30 or more, always even
for (const [hz, fps, kinds] of [[60, 30, [2]], [59.94, 29.97, [2]], [75, 37.5, [2]], [90, 30, [3]], [120, 30, [4]], [144, 36, [4]], [165, 33, [5]], [50, 50, [1]], [240, 30, [8]]]) {
    const r = run(hz, 30, 4, 0.3, true);
    check(Math.abs(r.fps - fps) < 1.2 && r.kinds.join() === kinds.join(), `Mini 30 on ${hz} Hz: ${r.fps.toFixed(1)} a second in gaps of ${r.kinds.join('/')} refreshes, expected ${fps} in ${kinds.join('/')}`);
}
console.log(failed ? `[pacing] ${failed} check(s) failed` : '[pacing] all checks pass');
process.exit(failed ? 1 : 0);
