// The 30 fps floor without a browser or a graphics card: the real tuner (core/autotune.js and
// core/floor.js) plays against a simulated machine whose frame time is a model:
//
//   frame = max(script, graphics) x noise (+ spikes), on a 60 Hz screen (a frame takes whole refreshes)
//   graphics = pixels x resolution^2 + post effects + reflections + shadows + geometry (draw distance, trees)
//              + particles + weather + interiors, all times the machine's speed
//   script   = base + people + traffic + soft bodies + hair + draw calls, times the machine's speed
//
// "Speed" 1 is an Intel HD Graphics 620 at the settings of High: about 55 ms a frame, 18 a second,
// which is what the owner's frame counter shows. 0.25 is a laptop with a graphics chip four times
// as fast, 5 is five times slower than the HD 620. The numbers of the model are estimates from the
// README's measurements (they are not measured on a graphics chip: this machine has none); what the
// test proves is the control loop, not the model.
//
//   node web/test/floor30.test.mjs
import { Pacing } from '../src/render/pacing.js';
import { AutoTune } from '../src/core/autotune.js';
import { DEFAULTS } from '../src/core/settings.js';
import { LADDER, LEVELS, knobsAt, floorSettings, FloorGovernor } from '../src/core/floor.js';

let failed = 0;
const check = (ok, what) => { if (!ok) { failed++; console.error(`FAIL ${what}`); } };
const rows = [];
const table = (head, body) => {
    const w = head.map((h, i) => Math.max(String(h).length, ...body.map((r) => String(r[i]).length)));
    const line = (r) => '| ' + r.map((c, i) => String(c).padEnd(w[i])).join(' | ') + ' |';
    console.log(line(head)); console.log('| ' + w.map((n) => '-'.repeat(n)).join(' | ') + ' |');
    for (const r of body) console.log(line(r));
};

const PERIOD = 1000 / 60;
const QF = { ultra: 1.35, high: 1, medium: 0.75, low: 0.5, verylow: 0.4 };       // the level's own cost against High

// The machine: the cost in ms of one frame at the knobs of the floor (k) and the settings (s).
export function cost(speed, s, k, eff) {
    const q = QF[s.quality] || 1;
    const res = eff.resScale / 1, r2 = res * res;
    const sh = eff.shadows === false || s.shadows === false ? 0 : 1;
    const post = k.post, refl = k.refl;
    const geo = (0.35 + 0.65 * Math.pow(k.draw, 1.5)) * (0.6 + 0.4 * k.veg);
    const gpu = (22 * r2 + 7 * r2 * post + 3 * refl + 9 * sh * (0.6 + 0.4 * r2) + 8 * geo + 2.5 * k.fx + 1.5 * k.weather + 0.5 * k.glass + 1 * k.interiors) * (0.5 + 0.5 * q) * speed;
    const soft = k.soft >= 2 ? 2.4 : k.soft === 1 ? 1.2 : 0.3;
    const heavy = (1.5 * k.people + 2.4 * k.traffic + 1.0) * k.rate;      // animals 1.0
    const cpu = (4 + heavy + soft + 1.5 * k.hair + 6 * geo) * speed;
    return { gpu, cpu, ms: Math.max(gpu, cpu) + 0.15 * Math.min(gpu, cpu) };
}

// A noise that is the same every run
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// One simulated game: the real tuner on a model machine.
function makeGame(speed, opts = {}) {
    const settings = { ...DEFAULTS, fpsCap: opts.fpsCap ?? 'auto', quality: opts.quality || 'high', autoRes: false, manual: opts.manual || {}, device: opts.device || { v: 1, raw: '', tier: 4, stepped: null } };
    const T = new AutoTune(settings);
    T.firstRun = false; T.changedDevice = false;
    const P = new Pacing();
    for (let i = 0; i < 120; i++) P.tick(i * PERIOD, 60);
    const eff = Object.create(settings);
    const said = [];
    const applied = [];
    const game = {
        state: 'playing', settings, eff, pacing: P, resScale: 1, rawDt: 0, floorK: knobsAt(0), floorLevel: 0, quality: { name: 'high' },
        applySettings() {}, ui: { message: (t) => said.push(t), buildSettings() {} }, post: { needsPrograms: () => false },
        applyFloor(knobs, level) { this.floorK = knobs; this.floorLevel = level; floorSettings(settings, knobs, eff); applied.push(level); },
    };
    T.game = game; T.ui = game.ui; game.tuner = T;
    const rnd = rng(opts.seed || 11);
    const m = { t: 0, frames: [], levels: [], game, T, settings, eff, said, applied, speed, spikeEvery: opts.spikeEvery || 0, spikeMs: opts.spikeMs || 0, bigEvery: opts.bigEvery || 4.1, bigMs: opts.bigMs ?? 14, rnd };
    return m;
}

// Play `secs` of virtual time. Records every frame's length and the level at that time.
function play(m, secs) {
    const { T, game, speed } = m;
    const end = m.t + secs;
    let nextBig = m.bigEvery, nextSpike = m.spikeEvery || 1e9;
    while (m.t < end) {
        const pc = T.pace(game), n = Math.max(1, game.pacing.plan(pc.cap).n || 1);
        const c = cost(speed, m.settings, game.floorK, m.eff);
        // noise: 6 % either way, and a long-tailed one (one frame in 120 is 40 % dearer)
        let ms = c.ms * (1 + (m.rnd() - 0.5) * 0.12) * (m.rnd() < 0.008 ? 1.4 : 1);
        let script = c.cpu * (1 + (m.rnd() - 0.5) * 0.12);
        if (m.extra) ms += m.extra(game.floorLevel);
        if (m.t >= nextBig) { nextBig += m.bigEvery; if (m.bigMs) { ms += m.bigMs; script += m.bigMs; } }
        if (m.t >= nextSpike) { nextSpike += m.spikeEvery; ms += m.spikeMs; script += m.spikeMs; }
        const refreshes = Math.max(n, Math.ceil(ms / PERIOD - 1e-6));
        const dt = refreshes * PERIOD / 1000;
        game.rawDt = dt;
        m.t += dt;
        m.frames.push(refreshes * PERIOD); m.levels.push(game.floorLevel);
        T.tick(game, dt, script);
    }
}

// the 1 % low (frames a second) of the frames between two times
function low(m, from, to) {
    const a = [];
    let t = 0;
    for (const f of m.frames) { t += f / 1000; if (t >= from && t < to) a.push(f); }
    if (a.length < 20) return 0;
    a.sort((x, y) => x - y);
    return 1000 / a[Math.min(a.length - 1, Math.floor(a.length * 0.99))];
}
const mean = (m, from, to) => {
    let t = 0, n = 0, s = 0;
    for (const f of m.frames) { t += f / 1000; if (t >= from && t < to) { n++; s += f; } }
    return n ? 1000 / (s / n) : 0;
};

// the emptiest picture can be held at 30 when it fits 33 ms with 10 % to spare and room for the model's 14 ms hiccup every 4 s
const feasibleAt = (min) => min * 1.1 + 14 < 1000 / 30;
const floorCost = (speed, s = { quality: 'high' }) => { const k = knobsAt(LEVELS), eff = Object.create(s); floorSettings({ ...DEFAULTS, ...s, shadows: true }, k, eff); return cost(speed, s, k, eff).ms; };

// ------------------------------------------------------------------ 1. devices, fast to five times slower than an HD 620
console.log('## 1. Simulated devices: 60 s of play, started at High with the frame rate on Automatic\n');
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5];
const out1 = [];
for (const speed of SPEEDS) {
    const m = makeGame(speed);
    const c0 = cost(speed, m.settings, knobsAt(0), m.settings).ms;
    play(m, 60);
    const min = floorCost(speed);
    const feasible = feasibleAt(min);
    const lv = m.T.floor.log.filter((l) => l[2] !== 'room');
    const settle = lv.length ? lv[lv.length - 1][0] : 0;
    // the first look comes 1.2 s after the settle of the first 2 s; the last step down must come within 20 s
    const steady = low(m, 22, 58);
    const start = low(m, 0, 20);
    const level = m.game.floorLevel;
    out1.push([`${speed}x`, `${Math.round(1000 / c0)}`, `${min.toFixed(1)} ms`, feasible ? 'yes' : 'no', `${level}/${LEVELS}`, `${settle.toFixed(1)} s`, `${steady.toFixed(1)}`, `${mean(m, 22, 58).toFixed(0)}`, m.T.floor.steps]);
    if (feasible) {
        check(settle <= 20, `${speed}x: the last step down came at ${settle} s (over 20 s)`);
        check(steady >= 29.5, `${speed}x: the 1 % low from 22 s to 58 s is ${steady.toFixed(1)} (under 30)`);
    } else {
        check(level >= LEVELS - 1, `${speed}x cannot hold 30 at any step: the floor should have reached the end of the ladder (${level}/${LEVELS})`);
    }
    check(m.T.floor.ups === 0, `${speed}x: stepped up inside the first minute (${m.T.floor.ups})`);
}
table(['speed', 'fps at start', 'emptiest picture', 'can hold 30', 'level', 'last step at', '1 % low 22-58 s', 'mean fps', 'steps down'], out1);

// ------------------------------------------------------------------ 2. started on Low and on Very low (the tuner's own guess)
console.log('\n## 2. The same, started on Low settings (the tuner\'s first guess for a weak chip)\n');
const out2 = [];
for (const speed of [1, 2, 3, 4]) {
    const m = makeGame(speed, { quality: 'low' });
    m.settings.shadows = false; m.settings.resScale = 0.6;
    play(m, 60);
    const steady = low(m, 22, 58);
    out2.push([`${speed}x`, `${m.game.floorLevel}/${LEVELS}`, steady.toFixed(1), m.T.floor.steps]);
    if (feasibleAt(floorCost(speed, { quality: 'low' }))) check(steady >= 29.5, `low start ${speed}x: 1 % low ${steady.toFixed(1)}`);
}
table(['speed', 'level', '1 % low 22-58 s', 'steps down'], out2);

// ------------------------------------------------------------------ 3. ten minutes: never oscillating, the way back up
console.log('\n## 3. Ten minutes on each device (the way back up, and how often it is tried)\n');
const out3 = [];
for (const speed of [0.5, 1, 2, 3]) {
    const m = makeGame(speed);
    play(m, 600);
    const F = m.T.floor;
    // up-steps per minute
    const perMin = new Array(10).fill(0);
    for (const [t, , why] of F.log) if (why === 'room') perMin[Math.min(9, Math.floor(t / 60))]++;
    const maxUp = Math.max(...perMin);
    // seconds under 30 in 20 s windows after the first minute, outside the 6 s after a step up (the try)
    let bad = 0, windows = 0;
    for (let a = 60; a + 20 <= 600; a += 20) {
        const nearTry = F.log.some(([t, , why]) => why === 'room' && t > a - 8 && t < a + 20);
        if (nearTry) continue;
        windows++;
        if (low(m, a, a + 20) < 29.5) bad++;
    }
    const tries = F.ups, undone = F.undone;
    out3.push([`${speed}x`, `${m.game.floorLevel}/${LEVELS}`, F.steps, tries, undone, maxUp, `${bad}/${windows}`, low(m, 60, 600).toFixed(1)]);
    check(maxUp <= 1, `${speed}x: ${maxUp} steps up in one minute`);
    // between two steps up there must be at least a minute
    const ups = F.log.filter((l) => l[2] === 'room').map((l) => l[0]);
    for (let i = 1; i < ups.length; i++) check(ups[i] - ups[i - 1] >= 59.5, `${speed}x: two steps up ${(ups[i] - ups[i - 1]).toFixed(1)} s apart`);
    check(bad === 0 || !feasibleAt(floorCost(speed)), `${speed}x: ${bad} of ${windows} windows away from a try had a 1 % low under 30`);
    // a failed try is remembered: tried less and less often
    if (undone >= 2) check(ups.length <= 3 + Math.log2(undone + 1) * 3, `${speed}x: ${ups.length} tries in ten minutes`);
}
table(['speed', 'level at 10 min', 'steps down', 'steps up', 'tries undone', 'most up in a minute', 'windows under 30 away from a try', '1 % low 1-10 min'], out3);

// ------------------------------------------------------------------ 4. what must not happen: a step down with margin
console.log('\n## 4. Margin: nothing is given up while the floor holds\n');
const out4 = [];
for (const [name, speed, opts] of [['fast (0.25x), ultra', 0.25, { quality: 'ultra' }], ['0.33x at high', 0.33, {}], ['0.37x at high', 0.37, {}]]) {
    const m = makeGame(speed, opts);
    play(m, 300);
    out4.push([name, `${(cost(speed, m.settings, knobsAt(0), m.settings).ms).toFixed(1)} ms`, m.game.floorLevel, m.T.floor.steps, low(m, 5, 300).toFixed(1), Object.keys(m.eff).length]);
    check(m.T.floor.steps === 0 && m.game.floorLevel === 0, `${name}: stepped down with the floor held (${m.T.floor.steps} steps)`);
    check(Object.keys(m.eff).length === 0, `${name}: the settings were changed (${Object.keys(m.eff)})`);
}
table(['machine', 'frame', 'level', 'steps', '1 % low', 'changed settings'], out4);

// ------------------------------------------------------------------ 5. spikes
console.log('\n## 5. Spikes of 100 ms every 10 s , on a machine at 17 ms a frame\n');
{
    const m = makeGame(0.3, { spikeEvery: 10, spikeMs: 100, bigMs: 0 });
    play(m, 240);
    const l = low(m, 10, 240);
    table(['frame', 'steps down', 'level', '1 % low 10-240 s', 'frames over 100 ms'], [[`${cost(0.3, m.settings, knobsAt(0), m.settings).ms.toFixed(1)} ms`, m.T.floor.steps, m.game.floorLevel, l.toFixed(1), m.frames.filter((f) => f > 100).length]]);
    check(m.T.floor.steps === 0, `a lone 100 ms frame every 10 s lowered the picture (${m.T.floor.steps} steps)`);
    check(l >= 29.5, `with a spike every 10 s the 1 % low is ${l.toFixed(1)}`);
    // the same, twice in a row (a stutter: repeated slow frames), is an emergency
    const m2 = makeGame(0.3);
    play(m2, 10);
    m2.spikeEvery = 1.2; m2.spikeMs = 100; m2.t0 = m2.t; m2.bigEvery = 1e9;
    const before = m2.T.floor.steps;
    // (one 100 ms frame about every second: more than one in a window)
    const oldPlay = play; oldPlay(m2, 12);
    check(m2.T.floor.steps > before, 'repeated 100 ms frames did not lower the picture');
    console.log(`\nrepeated spikes (100 ms every 1.2 s): ${m2.T.floor.steps - before} step(s) down, level ${m2.game.floorLevel}\n`);
}

// ------------------------------------------------------------------ 6. a setting the player chose
console.log('## 6. The player\'s choices are respected until the floor is threatened\n');
{
    const m = makeGame(0.3, { quality: 'ultra', manual: { quality: true, shadows: true, resScale: true, drawDistance: true } });
    m.settings.shadows = true; m.settings.resScale = 1; m.settings.drawDistance = 1500;
    play(m, 120);
    check(m.game.floorLevel === 0 && m.settings.quality === 'ultra' && m.settings.shadows === true && m.eff.shadows === true, 'a fast machine kept the player\'s Ultra settings');
    // the machine gets slow (another program starts): the floor takes over, and the player's settings are left as they were
    m.speed = 2.5; m.game.settings.quality = 'ultra';
    play(m, 25);
    const eff = m.eff;
    check(m.game.floorLevel > 0, 'a slow machine did not trigger the floor');
    check(m.settings.shadows === true && m.settings.resScale === 1 && m.settings.quality === 'ultra', 'the floor rewrote the player\'s own settings');
    check(eff.shadows === false && eff.resScale < 1, 'the floor did not take the shadows and resolution away from what is drawn');
    console.log(`player: Ultra, shadows on, resolution 1.0 -> after the slowdown: level ${m.game.floorLevel}, drawn at ${eff.resScale.toFixed(2)}, shadows ${eff.shadows === false ? 'off' : 'on'}; settings still Ultra / on / 1.0\n`);
    // and 60 chosen by hand: the floor is still 30
    const w = makeGame(1.2, { fpsCap: 60 });
    play(w, 60);
    check(low(w, 22, 58) >= 29.5, `60 chosen by hand on a slow machine: the floor is still held (${low(w, 22, 58).toFixed(1)})`);
}

// ------------------------------------------------------------------ 7. the saved state
console.log('## 7. The state kept in the settings\n');
{
    const m = makeGame(2);
    play(m, 30);
    const saved = JSON.parse(JSON.stringify(m.settings.device.floor));         // as localStorage keeps it
    check(saved && saved.level === m.game.floorLevel && saved.level > 0, `the settings hold the level (${JSON.stringify(saved)})`);
    // a new session: the same device
    const n = makeGame(2, { device: { v: 1, raw: '', tier: 4, stepped: null, floor: saved } });
    n.T.attach(n.game, n.game.ui);
    check(n.T.floor.level === saved.level && n.game.floorLevel === saved.level && n.applied.at(-1) === saved.level, 'a saved level is applied at the start');
    play(n, 12);
    check(low(n, 4, 12) >= 29.5, `after loading the saved level the 1 % low is ${low(n, 4, 12).toFixed(1)}`);
    // damaged values cannot hurt
    for (const bad of [null, 'x', 5, { level: 'many' }, { level: -3 }, { level: 99, fails: 'no' }, { level: 4, fails: [99, -1, 'z'], wait: 'long' }]) {
        const g = new FloorGovernor();
        g.load(bad);
        check(g.level >= 0 && g.level <= LEVELS && g.fails.every((v) => v >= 0 && v <= 8), `a damaged state ${JSON.stringify(bad)} loaded as level ${g.level}`);
    }
    // "Detect my device" starts from nothing
    n.T.floor.load({ level: 0 });
    check(n.T.floor.level === 0, 'detecting the device clears the floor');
}

// ------------------------------------------------------------------ 8. a try that fails is undone and remembered
console.log('## 8. A step up that fails is undone, remembered, and tried less and less often\n');
{
    // a machine with a cliff: one level up from where the floor settles, the frame costs 25 ms more
    // (a chip-bound cost the main thread's time cannot show)
    const m = makeGame(1.0);
    play(m, 40);
    const L = m.game.floorLevel;
    m.extra = (level) => level < L ? 25 : 0;
    play(m, 560);
    const F = m.T.floor;
    const ups = F.log.filter((l) => l[2] === 'room').map((l) => l[0]);
    const gaps = ups.map((t, i, a) => i ? Math.round(t - a[i - 1]) : 0).slice(1);
    // how long each try lasted: from the step up to the step down after it
    const trial = [];
    for (let i = 0; i < F.log.length - 1; i++) if (F.log[i][2] === 'room' && F.log[i + 1][2] !== 'room') trial.push(+(F.log[i + 1][0] - F.log[i][0]).toFixed(1));
    table(['settled at', 'level at 10 min', 'tries', 'undone', 'gaps between tries (s)', 'length of each failed try (s)'], [[L, m.game.floorLevel, F.ups, F.undone, gaps.join(', '), trial.join(', ')]]);
    check(F.undone >= 2, `the cliff was not tried twice (${F.undone})`);
    const fg = F.failAt.map((t, i, a) => i ? t - a[i - 1] : 0).slice(1);
    console.log(`failed tries at ${F.failAt.join(', ')} s of play; gaps between failures ${fg.map((g) => Math.round(g)).join(', ')} s`);
    for (let i = 1; i < fg.length; i++) check(fg[i] >= fg[i - 1] * 1.7 || fg[i] >= 800, `the wait after a failed try did not double: ${fg.join(', ')}`);
    for (let i = 1; i < gaps.length; i++) check(gaps[i] >= 59.5, `tries ${gaps[i]} s apart`);
    check(trial.every((s) => s <= 6), `a failed try lasted over 6 s: ${trial.join(', ')}`);
    check(m.game.floorLevel >= L, 'the floor went back under the cliff and stayed there');
    check(F.undone <= 5, `${F.undone} failed tries in ten minutes`);
}

console.log(failed ? `\n[floor30] ${failed} check(s) failed` : '\n[floor30] all checks pass');
process.exit(failed ? 1 : 0);
