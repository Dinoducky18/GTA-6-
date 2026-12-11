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
// Round 8: the machine also reports the graphics chip's time (game.fakeGpuMs, as render/gputime.js would), and the
// two halves can have their own speed (gpuSpeed, cpuSpeed). Sections 1 to 8 run the default mode (Gentle) with the
// chip timer, Strict (the old floor) and Gentle without a timer where they say so; 9 to 14 are the cases of round 8.
//
//   node web/test/floor30.test.mjs
import { Pacing } from '../src/render/pacing.js';
import { AutoTune, FLOOR_EPOCH } from '../src/core/autotune.js';
import { DEFAULTS } from '../src/core/settings.js';
import { LADDER, LEVELS, knobsAt, knobsOf, floorSettings, FloorGovernor, GPU_ORDER, CPU_ORDER } from '../src/core/floor.js';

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
export function cost(speed, s, k, eff, gpuSpeed = speed, cpuSpeed = speed) {
    const q = QF[s.quality] || 1;
    const res = eff.resScale / 1, r2 = res * res;
    const sh = eff.shadows === false || s.shadows === false ? 0 : 1;
    const post = k.post, refl = k.refl;
    const geo = (0.35 + 0.65 * Math.pow(k.draw, 1.5)) * (0.6 + 0.4 * k.veg);
    const gpu = (22 * r2 + 7 * r2 * post + 3 * refl + 9 * sh * (0.6 + 0.4 * r2) + 8 * geo + 2.5 * k.fx + 1.5 * k.weather + 0.5 * k.glass + 1 * k.interiors) * (0.5 + 0.5 * q) * gpuSpeed;
    const soft = k.soft >= 2 ? 2.4 : k.soft === 1 ? 1.2 : 0.3;
    const heavy = (1.5 * k.people + 2.4 * k.traffic + 1.0) * k.rate;      // animals 1.0
    const cpu = (4 + heavy + soft + 1.5 * k.hair + 6 * geo) * (0.9 + 0.1 * (k.stream ?? 1)) * cpuSpeed;
    return { gpu, cpu, ms: Math.max(gpu, cpu) + 0.15 * Math.min(gpu, cpu) };
}

// A noise that is the same every run
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// One simulated game: the real tuner on a model machine.
function makeGame(speed, opts = {}) {
    const settings = { ...DEFAULTS, fpsCap: opts.fpsCap ?? 'auto', quality: opts.quality || 'high', autoRes: false, manual: opts.manual || {}, device: opts.device || { v: 1, raw: '', tier: 4, stepped: null }, frameFloor: opts.mode || 'gentle', floorTarget: opts.target || 30 };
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
        hitchCause() { return m.cause || 'test spike'; },
        fakeGpuMs: -1,
    };
    T.game = game; T.ui = game.ui; game.tuner = T;
    const rnd = rng(opts.seed || 11);
    let m;
    m = { t: 0, frames: [], levels: [], res: [], hitch: [], game, T, settings, eff, said, applied, speed, gpuSpeed: opts.gpuSpeed, cpuSpeed: opts.cpuSpeed, timer: opts.timer !== false, extraGpu: true, spikeEvery: opts.spikeEvery || 0, spikeMs: opts.spikeMs || 0, bigEvery: opts.bigEvery || 4.1, bigMs: opts.bigMs ?? 14, rnd };
    return m;
}

// Play `secs` of virtual time. Records every frame's length and the level at that time.
function play(m, secs) {
    const { T, game, speed } = m;
    const end = m.t + secs;
    let nextBig = m.bigEvery, nextSpike = m.spikeEvery || 1e9;
    while (m.t < end) {
        const pc = T.pace(game), n = Math.max(1, game.pacing.plan(pc.cap).n || 1);
        const c = cost(m.speed, m.settings, game.floorK, m.eff, m.gpuSpeed ?? m.speed, m.cpuSpeed ?? m.speed);
        // noise: 6 % either way, and a long-tailed one (one frame in 120 is 40 % dearer)
        const tail = m.rnd() < 0.008;
        let ms = c.ms * (1 + (m.rnd() - 0.5) * 0.12) * (tail ? 1.4 : 1);
        let hitch = tail;
        let script = c.cpu * (1 + (m.rnd() - 0.5) * 0.12);
        let gpu = c.gpu * (1 + (m.rnd() - 0.5) * 0.1);
        if (m.extra) { const x = m.extra(game.floorLevel, game); ms += x; if (m.extraGpu) gpu += x; else { script += x; if (x > 0 && m.extraHitch) hitch = true; } }
        game.fakeGpuMs = m.timer ? gpu : -1;
        if (m.t >= nextBig) { nextBig += m.bigEvery; if (m.bigMs) { ms += m.bigMs; script += m.bigMs; hitch = true; } }
        if (m.t >= nextSpike) { nextSpike += m.spikeEvery; ms += m.spikeMs; script += m.spikeMs; hitch = true; }
        const refreshes = Math.max(n, Math.ceil(ms / PERIOD - 1e-6));
        const dt = refreshes * PERIOD / 1000;
        game.rawDt = dt;
        m.t += dt;
        m.frames.push(refreshes * PERIOD); m.levels.push(game.floorLevel); m.res.push(m.eff.resScale); m.hitch.push(hitch);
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
// the same without the model's hitches (its main-thread hiccup every 4 s, the long-tailed noise, spikes): what Gentle
// holds. Gentle does not lower the picture for frames that are late by a hitch (they are logged and cut at their cause);
// the raw 1 % low with them is printed beside it
function lowW(m, from, to) {
    const a = [];
    let t = 0;
    for (let i = 0; i < m.frames.length; i++) { const f = m.frames[i]; t += f / 1000; if (t >= from && t < to && !m.hitch[i]) a.push(f); }
    if (a.length < 20) return 0;
    a.sort((x, y) => x - y);
    return 1000 / a[Math.min(a.length - 1, Math.floor(a.length * 0.99))];
}
const lowOf = (m, from, to) => m.settings.frameFloor === 'gentle' ? lowW(m, from, to) : low(m, from, to);
const mean = (m, from, to) => {
    let t = 0, n = 0, s = 0;
    for (const f of m.frames) { t += f / 1000; if (t >= from && t < to) { n++; s += f; } }
    return n ? 1000 / (s / n) : 0;
};

// the emptiest picture can be held at 30 when it fits 33 ms with 10 % to spare and room for the model's 14 ms hiccup every 4 s
const feasibleAt = (min) => min * 1.1 + 14 < 1000 / 30;
const floorCost = (speed, s = { quality: 'high' }) => { const k = knobsAt(LEVELS), eff = Object.create(s); floorSettings({ ...DEFAULTS, ...s, shadows: true }, k, eff); return cost(speed, s, k, eff).ms; };

// (gentle's emptiest picture: every step of both of its ladders; the player's car keeps its soft body)
const floorCostG = (speed, s = { quality: 'high' }) => { const k = knobsOf([...GPU_ORDER, ...CPU_ORDER]), eff = Object.create(s); floorSettings({ ...DEFAULTS, ...s, shadows: true }, k, eff); return cost(speed, s, k, eff).ms; };
const taken = (m) => m.T.floor.taken.slice();
const gpuSteps = (m) => taken(m).filter((id) => GPU_ORDER.includes(id));
const cpuSteps = (m) => taken(m).filter((id) => CPU_ORDER.includes(id));
const minRes = (m, from = 0) => { let r = 1, t = 0; for (let i = 0; i < m.frames.length; i++) { t += m.frames[i] / 1000; if (t >= from) r = Math.min(r, m.res[i]); } return r; };

// ------------------------------------------------------------------ 1. devices, fast to five times slower than an HD 620
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5];
const strictLow = {}, gentle1 = {};
for (const mode of ['strict', 'gentle']) {
    console.log(`## 1${mode === 'strict' ? 'a' : 'b'}. Simulated devices: 60 s of play at High, frame rate Automatic, frame floor ${mode === 'strict' ? 'Strict (the old floor)' : 'Gentle with the chip timer'}\n`);
    const out1 = [];
    for (const speed of SPEEDS) {
        const m = makeGame(speed, { mode });
        const c0 = cost(speed, m.settings, knobsAt(0), m.settings).ms;
        play(m, 60);
        const min = mode === 'strict' ? floorCost(speed) : floorCostG(speed);
        const feasible = feasibleAt(min);
        const lv = m.T.floor.log.filter((l) => l[2] !== 'room');
        const settle = lv.length ? lv[lv.length - 1][0] : 0;
        const steady = lowOf(m, 22, 58);
        const level = m.game.floorLevel;
        out1.push([`${speed}x`, `${Math.round(1000 / c0)}`, `${min.toFixed(1)} ms`, feasible ? 'yes' : 'no', `${level}`, mode === 'gentle' ? `${gpuSteps(m).length}/${cpuSteps(m).length}` : '-', `${minRes(m, 20).toFixed(2)}`, `${settle.toFixed(1)} s`, `${low(m, 22, 58).toFixed(1)}`, mode === 'gentle' ? `${steady.toFixed(1)}` : '-', `${mean(m, 22, 58).toFixed(0)}`, m.T.floor.steps]);
        if (mode === 'strict') strictLow[speed] = steady;
        if (mode === 'gentle' && feasible) gentle1[speed] = { level, low: low(m, 22, 58) };
        if (feasible) {
            // (22 s: the noise of round 8's machine is drawn in another order than round 7's, which settled 1.5x at 11 s and 20.5 s)
            check(settle <= 22 || mode === 'gentle' && steady >= 29.5, `${mode} ${speed}x: the last step down came at ${settle} s (over 22 s)`);
            check(steady >= 29.5, `${mode} ${speed}x: the 1 % low from 22 s to 58 s is ${steady.toFixed(1)} (under 30)`);
        } else if (mode === 'strict') {
            check(level >= LEVELS - 1, `${speed}x cannot hold 30 at any step: the floor should have reached the end of the ladder (${level}/${LEVELS})`);
        } else {
            // a machine that cannot hold 30: gentle does about as well as strict did (it keeps the player's car's soft body)
            check(steady >= strictLow[speed] * 0.7 - 0.5, `gentle ${speed}x: 1 % low ${steady.toFixed(1)} against strict's ${strictLow[speed].toFixed(1)}`);
        }
        if (mode === 'strict') check(m.T.floor.ups === 0, `${speed}x: stepped up inside the first minute (${m.T.floor.ups})`);
    }
    table(['speed', 'fps at start', 'emptiest picture', 'can hold 30', 'steps', 'chip/processor', 'least picture', 'last step at', '1 % low 22-58 s', 'without hitches', 'mean fps', 'steps down'], out1);
    console.log('');
}

// ------------------------------------------------------------------ 1c. no chip timer (the careful fallback)
console.log('## 1c. Gentle without a chip timer (a browser without EXT_disjoint_timer_query): the careful fallback\n');
{
    const out = [];
    for (const speed of [0.5, 0.75, 1, 1.5, 2]) {
        const m = makeGame(speed, { timer: false });
        play(m, 60);
        const steady = lowOf(m, 22, 58);
        out.push([`${speed}x`, `${gpuSteps(m).length}/${cpuSteps(m).length}`, taken(m).join(' '), minRes(m).toFixed(2), steady.toFixed(1)]);
        check(minRes(m) >= 0.7 - 1e-6, `no timer ${speed}x at High: the picture went under 70 % (${minRes(m)})`);
        if (speed <= 1) check(steady >= 29.5, `no timer ${speed}x: 1 % low ${steady.toFixed(1)}`);
    }
    table(['speed', 'chip/processor steps', 'taken', 'least picture', '1 % low 22-58 s'], out);
}

// ------------------------------------------------------------------ 2. started on Low settings
console.log('\n## 2. The same, started on Low settings (the tuner\'s first guess for a weak chip)\n');
const out2 = [];
for (const speed of [1, 2, 3, 4]) {
    const m = makeGame(speed, { quality: 'low' });
    m.settings.shadows = false; m.settings.resScale = 0.6;
    play(m, 60);
    const steady = lowOf(m, 22, 58);
    out2.push([`${speed}x`, `${m.game.floorLevel}`, steady.toFixed(1), m.T.floor.steps]);
    if (feasibleAt(floorCostG(speed, { quality: 'low' }))) check(steady >= 29.5, `low start ${speed}x: 1 % low ${steady.toFixed(1)}`);
}
table(['speed', 'steps', '1 % low 22-58 s', 'steps down'], out2);

// ------------------------------------------------------------------ 3. ten minutes: never oscillating, the way back up
console.log('\n## 3. Ten minutes on each device (the way back up, and how often it is tried)\n');
const out3 = [];
for (const speed of [0.5, 1, 1.5, 2, 3]) {
    const m = makeGame(speed);
    play(m, 600);
    const F = m.T.floor;
    const perMin = new Array(10).fill(0);
    for (const [t, , why] of F.log) if (why === 'room') perMin[Math.min(9, Math.floor(t / 60))]++;
    let bad = 0, windows = 0;
    for (let a = 60; a + 20 <= 600; a += 20) {
        const nearTry = F.log.some(([t, , why]) => why === 'room' && t > a - 8 && t < a + 20);
        if (nearTry) continue;
        windows++;
        if (lowOf(m, a, a + 20) < 29.5) bad++;
    }
    out3.push([`${speed}x`, `${m.game.floorLevel}`, F.steps, F.ups, F.undone, F.unhelpful, Math.max(...perMin), `${bad}/${windows}`, low(m, 60, 600).toFixed(1), lowW(m, 60, 600).toFixed(1)]);
    if (process.env.F30_LOG) console.log(speed, JSON.stringify(F.log));
    check(bad === 0 || !feasibleAt(floorCostG(speed)), `${speed}x: ${bad} of ${windows} windows away from a try had a 1 % low under 30`);
    // no oscillation: a failed try is remembered and tried less and less often
    check(F.undone <= 4, `${speed}x: ${F.undone} failed tries in ten minutes`);
    check(F.ups <= 8 + F.steps, `${speed}x: ${F.ups} steps up against ${F.steps} down`);
}
table(['speed', 'steps at 10 min', 'steps down', 'steps up', 'tries undone', 'given back (no help)', 'most up in a minute', 'windows under 30 away from a try (without hitches)', '1 % low 1-10 min', 'without hitches'], out3);

// ------------------------------------------------------------------ 4. what must not happen: a step down with margin
console.log('\n## 4. Margin: nothing is given up while the floor holds\n');
const out4 = [];
for (const [name, speed, opts] of [['fast (0.25x), ultra', 0.25, { quality: 'ultra' }], ['0.33x at high', 0.33, {}], ['0.37x at high', 0.37, {}], ['0.37x at high, strict', 0.37, { mode: 'strict' }]]) {
    const m = makeGame(speed, opts);
    play(m, 300);
    out4.push([name, `${(cost(speed, m.settings, knobsAt(0), m.settings).ms).toFixed(1)} ms`, m.game.floorLevel, m.T.floor.steps, low(m, 5, 300).toFixed(1), Object.keys(m.eff).length]);
    check(m.T.floor.steps === 0 && m.game.floorLevel === 0, `${name}: stepped down with the floor held (${m.T.floor.steps} steps)`);
    check(Object.keys(m.eff).length === 0, `${name}: the settings were changed (${Object.keys(m.eff)})`);
}
table(['machine', 'frame', 'steps', 'steps down', '1 % low', 'changed settings'], out4);

// ------------------------------------------------------------------ 5. spikes
console.log('\n## 5. Spikes of 100 ms every 10 s, on a machine at 17 ms a frame\n');
{
    const m = makeGame(0.3, { spikeEvery: 10, spikeMs: 100, bigMs: 0 });
    play(m, 240);
    const l = low(m, 10, 240);
    table(['frame', 'steps down', 'steps', '1 % low 10-240 s', 'frames over 100 ms', 'hitches logged'], [[`${cost(0.3, m.settings, knobsAt(0), m.settings).ms.toFixed(1)} ms`, m.T.floor.steps, m.game.floorLevel, l.toFixed(1), m.frames.filter((f) => f > 100).length, m.T.floor.hitches]]);
    check(m.T.floor.steps === 0, `a lone 100 ms frame every 10 s lowered the picture (${m.T.floor.steps} steps)`);
    check(l >= 29.5, `with a spike every 10 s the 1 % low is ${l.toFixed(1)}`);
    check(m.T.floor.hitches >= 20, `the lone spikes were not logged as hitches (${m.T.floor.hitches})`);
    // the same, about once a second: strict lowers the picture (as rounds 5 to 7 did); gentle does not, the chip being idle
    for (const mode of ['strict', 'gentle']) {
        const m2 = makeGame(0.3, { mode });
        play(m2, 10);
        m2.spikeEvery = 1.2; m2.spikeMs = 100; m2.bigEvery = 1e9;
        const before = m2.T.floor.steps;
        play(m2, 30);
        const r = minRes(m2, 10);
        console.log(`repeated spikes (100 ms every 1.2 s), ${mode}: ${m2.T.floor.steps - before} step(s) down, ${m2.game.floorLevel} taken at the end, least picture ${r.toFixed(2)}, hitches ${m2.T.floor.hitches} (${Object.entries(m2.T.floor.hitchCauses).map(([k, v]) => `${k} ${v}`).join(', ')})`);
        if (mode === 'strict') check(m2.T.floor.steps > before, 'strict: repeated 100 ms frames did not lower the picture');
        else check(r >= 0.999 && !gpuSteps(m2).length, `gentle: repeated hitches with the chip idle lowered the picture (${taken(m2).join(' ')}, least ${r})`);
    }
    console.log('');
}

// ------------------------------------------------------------------ 6. a setting the player chose
console.log('## 6. The player\'s choices are respected until the floor is threatened\n');
{
    const m = makeGame(0.3, { quality: 'ultra', manual: { quality: true, shadows: true, resScale: true, drawDistance: true } });
    m.settings.shadows = true; m.settings.resScale = 1; m.settings.drawDistance = 1500;
    play(m, 120);
    check(m.game.floorLevel === 0 && m.settings.quality === 'ultra' && m.settings.shadows === true && m.eff.shadows === true, 'a fast machine kept the player\'s Ultra settings');
    m.speed = 2.5; m.game.settings.quality = 'ultra';
    play(m, 25);
    const eff = m.eff;
    check(m.game.floorLevel > 0, 'a slow machine did not trigger the floor');
    check(m.settings.shadows === true && m.settings.resScale === 1 && m.settings.quality === 'ultra', 'the floor rewrote the player\'s own settings');
    check(eff.resScale < 1, 'the floor did not take resolution away from what is drawn');
    console.log(`player: Ultra, shadows on, resolution 1.0 -> after the slowdown: ${m.game.floorLevel} steps (${taken(m).join(' ')}), drawn at ${eff.resScale.toFixed(2)}, shadows ${eff.shadows === false ? 'off' : 'on'}; settings still Ultra / on / 1.0\n`);
    const w = makeGame(1.2, { fpsCap: 60 });
    play(w, 60);
    check(lowOf(w, 22, 58) >= 29.5, `60 chosen by hand on a slow machine: the floor is still held (${lowOf(w, 22, 58).toFixed(1)})`);
}

// ------------------------------------------------------------------ 7. the saved state
console.log('## 7. The state kept in the settings\n');
{
    const m = makeGame(1.5);
    play(m, 30);
    const saved = JSON.parse(JSON.stringify(m.settings.device.floor));
    check(saved && saved.v === 2 && saved.level === m.game.floorLevel && saved.level > 0 && saved.taken.length === saved.level, `the settings hold the steps (${JSON.stringify(saved)})`);
    // (round 28: with the epoch the game writes since round 21; without it the state is dropped once, by design)
    const n = makeGame(1.5, { device: { v: 1, raw: '', tier: 4, stepped: null, floor: saved, floorEpoch: FLOOR_EPOCH } });
    n.T.attach(n.game, n.game.ui);
    check(n.T.floor.level === saved.level && n.game.floorLevel === saved.level && n.applied.at(-1) === saved.level, 'a saved state is applied at the start');
    play(n, 12);
    check(lowOf(n, 4, 12) >= 29.5, `after loading the saved state the 1 % low is ${lowOf(n, 4, 12).toFixed(1)}`);
    // what rounds 5 to 7 saved (a level of the old ladder) is not restored in gentle; damaged values cannot hurt
    for (const bad of [null, 'x', 5, { level: 'many' }, { level: -3 }, { level: 18, fails: [1, 2] }, { level: 99, fails: 'no' }, { v: 2, taken: ['res85', 'nonsense', 3, 'res85'], fails: { res85: 99, x: 1 }, wait: 'long' }, { v: 2, taken: 'all' }]) {
        const g = new FloorGovernor();
        g.load(bad);
        const fv = Object.values(g.fails);
        check(g.level >= 0 && g.level <= 2 && g.level === g.taken.length && fv.every((v) => v >= 0 && v <= 8) && new Set(g.taken).size === g.taken.length, `a damaged state ${JSON.stringify(bad)} loaded as ${JSON.stringify(g.save())}`);
    }
    { const g = new FloorGovernor(); g.load({ level: 18, fails: [] }); check(g.level === 0, 'gentle restored an old floor level'); }
    { const g = new FloorGovernor(); g.configure('strict'); g.load({ level: 5 }); check(g.level === 5 && g.knobs.res === 0.7, 'strict did not restore an old floor level'); }
    n.T.floor.load({ level: 0 });
    check(n.T.floor.level === 0, 'detecting the device clears the floor');
}

// ------------------------------------------------------------------ 8. a try that fails is undone and remembered
console.log('## 8. A step up that fails is undone, remembered, and tried less and less often (no chip timer: the cliff cannot be seen)\n');
for (const opts of [{ timer: false }, { mode: 'strict' }]) {
    const m = makeGame(1.0, opts);
    play(m, 40);
    const L = m.game.floorLevel, base = taken(m), G = opts.mode === 'strict' ? L : gpuSteps(m).length;
    // a cliff: with fewer steps (of the chip's, in gentle) than where the floor settled, the frame costs 25 ms more
    m.extra = (level) => (opts.mode === 'strict' ? level : gpuSteps(m).length) < G ? 25 : 0;
    play(m, 560);
    const F = m.T.floor;
    if (process.env.F30_LOG) console.log(JSON.stringify(F.log));
    // (gentle: the chip's steps only; its processor steps come and go by the main thread's own time)
    const mine = (l) => opts.mode === 'strict' || GPU_ORDER.includes(l[3]);
    const ups = F.log.filter((l) => l[2] === 'room' && mine(l)).map((l) => l[0]);
    const gaps = ups.map((t, i, a) => i ? Math.round(t - a[i - 1]) : 0).slice(1);
    const trial = [];
    for (let i = 0; i < F.log.length - 1; i++) if (F.log[i][2] === 'room' && mine(F.log[i]) && F.log[i + 1][2] !== 'room') trial.push(+(F.log[i + 1][0] - F.log[i][0]).toFixed(1));
    const failAt = opts.mode === 'strict' ? F.failAt : F.log.filter((l) => l[2] === 'undo' && mine(l)).map((l) => l[0]);
    table(['mode', 'settled at', 'at 10 min', 'tries', 'undone', 'gaps between tries (s)', 'length of each failed try (s)'], [[opts.mode || 'gentle, no timer', `${L} (${base.join(' ')})`, m.game.floorLevel, F.ups, F.undone, gaps.join(', '), trial.join(', ')]]);
    check(failAt.length >= 2, `the cliff was not tried twice (${failAt.length})`);
    const fg = failAt.map((t, i, a) => i ? t - a[i - 1] : 0).slice(1);
    console.log(`failed tries at ${failAt.join(', ')} s of play; gaps between failures ${fg.map((g) => Math.round(g)).join(', ')} s\n`);
    for (let i = 1; i < fg.length; i++) check(fg[i] >= fg[i - 1] * 1.7 || fg[i] >= 800, `the wait after a failed try did not double: ${fg.join(', ')}`);
    for (let i = 1; i < gaps.length; i++) check(gaps[i] >= 59.5, `tries ${gaps[i]} s apart`);
    check(trial.every((s) => s <= 6), `a failed try lasted over 6 s: ${trial.join(', ')}`);
    check((opts.mode === 'strict' ? m.game.floorLevel : gpuSteps(m).length) >= G, 'the floor went back under the cliff and stayed there');
    check(failAt.length <= 5, `${failAt.length} failed tries in ten minutes`);
}

// ------------------------------------------------------------------ 9. round 8: the owner's case
console.log('## 9. The owner\'s case: the chip idle (about 9 ms), the main thread hitching (chunks, collections)\n');
{
    const rows9 = [];
    for (const mode of ['strict', 'gentle']) {
        // 60 a second most of the time; a 55 to 90 ms hitch on the main thread about every 0.9 s (the chip is not involved)
        const m = makeGame(1, { mode, gpuSpeed: 0.2, cpuSpeed: 0.35, quality: 'ultra', bigMs: 0 });
        m.cause = 'world chunk built';
        m.extraGpu = false; m.extraHitch = true;
        let next = 3;
        m.extra = (lv, g) => { if (m.t >= next) { next = m.t + 0.7 + m.rnd() * 0.4; return 40 + m.rnd() * 35; } return 0; };
        play(m, 120);
        const gp = cost(1, m.settings, knobsAt(0), m.settings, 0.2, 0.35);
        rows9.push([mode, `${gp.gpu.toFixed(1)} ms`, `${gp.cpu.toFixed(1)} ms`, mean(m, 10, 120).toFixed(0), low(m, 10, 120).toFixed(1), m.game.floorLevel, taken(m).join(' ') || '-', minRes(m).toFixed(2), m.T.floor.hitches, Object.keys(m.T.floor.hitchCauses).join(', ')]);
        if (mode === 'gentle') {
            check(minRes(m) >= 0.999, `gentle: the picture was lowered for main-thread hitches with an idle chip (least ${minRes(m)})`);
            check(!gpuSteps(m).length, `gentle: chip steps were taken for main-thread hitches (${gpuSteps(m)})`);
            check(m.eff.shadows !== false && m.eff.ssao !== 'off', 'gentle: shadows or post effects were taken for hitches');
            check(m.T.floor.hitches > 50 && m.T.floor.hitchCauses['world chunk built'] > 50, `gentle: the hitches were not logged with their cause (${JSON.stringify(m.T.floor.hitchCauses)})`);
        } else check(minRes(m) < 0.9, 'strict: the old floor did not lower the picture in the owner\'s case (the model is wrong)');
    }
    table(['mode', 'chip', 'main thread', 'mean fps', '1 % low', 'steps', 'taken', 'least picture', 'hitches', 'causes'], rows9);
}

// ------------------------------------------------------------------ 10. chip-bound
console.log('\n## 10. Chip-bound: a slow graphics chip, a fast processor\n');
{
    const m = makeGame(1, { gpuSpeed: 1.2, cpuSpeed: 0.3 });
    play(m, 60);
    const l = lowOf(m, 25, 60);
    table(['taken', 'chip steps', 'processor steps', 'least picture', '1 % low 25-60 s', 'without hitches'], [[taken(m).join(' '), gpuSteps(m).length, cpuSteps(m).length, minRes(m).toFixed(2), low(m, 25, 60).toFixed(1), l.toFixed(1)]]);
    check(minRes(m) < 0.9, `chip-bound: the resolution was not lowered (${minRes(m)})`);
    check(gpuSteps(m).length >= 2 && cpuSteps(m).length === 0, `chip-bound: wrong side (${taken(m)})`);
    check(l >= 29.5, `chip-bound: 1 % low ${l.toFixed(1)}`);
}

// ------------------------------------------------------------------ 11. processor-bound
console.log('\n## 11. Processor-bound: a fast chip, a slow main thread\n');
{
    const m = makeGame(1, { gpuSpeed: 0.3, cpuSpeed: 2.2 });
    play(m, 60);
    const l = low(m, 30, 60);
    table(['taken', 'chip steps', 'processor steps', 'least picture', '1 % low 30-60 s'], [[taken(m).join(' '), gpuSteps(m).length, cpuSteps(m).length, minRes(m).toFixed(2), l.toFixed(1)]]);
    check(minRes(m) >= 0.999 && gpuSteps(m).length === 0, `processor-bound: chip steps taken (${taken(m)})`);
    check(cpuSteps(m).length >= 1, 'processor-bound: no processor step taken');
}

// ------------------------------------------------------------------ 12. quick give-back
console.log('\n## 12. The chip gets its room back (another program closes): how fast the picture comes back\n');
{
    const m = makeGame(1, { gpuSpeed: 1.3, cpuSpeed: 0.3 });
    play(m, 40);
    const was = gpuSteps(m).length, t0 = m.t;
    m.gpuSpeed = 0.3;
    play(m, 60);
    const backAt = m.T.floor.log.filter((l) => l[0] >= t0 && l[2] === 'room').map((l) => +(l[0] - t0).toFixed(1));
    table(['chip steps before', 'chip steps after 60 s', 'given back at (s after the change)', 'undone'], [[was, gpuSteps(m).length, backAt.join(', '), m.T.floor.undone]]);
    check(was >= 2 && gpuSteps(m).length === 0, `the chip's steps did not all come back within 60 s (${gpuSteps(m)})`);
    check(backAt.length && backAt[0] <= 10, `the first step came back after ${backAt[0]} s (over 10 s)`);
}

// ------------------------------------------------------------------ 13. off, and a target of 60
console.log('\n## 13. Frame floor Off, and a target of 60\n');
{
    const off = makeGame(1.5, { mode: 'off' });
    play(off, 60);
    check(off.T.floor.steps === 0 && Object.keys(off.eff).length === 0, `Off took steps (${off.T.floor.steps})`);
    const t30 = makeGame(0.5, { fpsCap: 0 }), t60 = makeGame(0.5, { fpsCap: 0, target: 60 });
    play(t30, 60); play(t60, 60);
    table(['machine', 'Off: steps', 'target 30: steps', 'target 60: steps', 'target 60: 1 % low 30-60 s'], [['1.5x / 0.5x', off.T.floor.steps, t30.game.floorLevel, `${t60.game.floorLevel} (${taken(t60).join(' ')})`, low(t60, 30, 60).toFixed(1)]]);
    check(t60.game.floorLevel > t30.game.floorLevel, 'a target of 60 took no more than a target of 30');
    // switching to Off gives everything back
    const sw = makeGame(1.5);
    play(sw, 30);
    const had = sw.game.floorLevel;
    sw.settings.frameFloor = 'off';
    play(sw, 2);
    check(had > 0 && sw.game.floorLevel === 0 && Object.keys(sw.eff).length === 0, `switching to Off did not give everything back (${had} -> ${sw.game.floorLevel})`);
}

// ------------------------------------------------------------------ 14. a step that does not help is given back
console.log('\n## 14. A step that does not help is given back (a slow main thread the steps cannot reach)\n');
{
    // the main thread is slow for a reason none of the steps touch (a fixed 45 ms of work a frame), the chip idle
    const m = makeGame(1, { gpuSpeed: 0.3, cpuSpeed: 0.3, bigMs: 0 });
    m.extraGpu = false;
    m.extra = () => 30;
    play(m, 90);
    table(['steps at the end', 'given back (no help)', 'least picture', 'log'], [[m.game.floorLevel, m.T.floor.unhelpful, minRes(m).toFixed(2), m.T.floor.log.slice(0, 8).map((l) => `${l[0]}:${l[2]}`).join(' ')]]);
    check(m.T.floor.unhelpful >= 1, 'a step that could not help was kept');
    check(minRes(m) >= 0.999, 'the picture was lowered for a main thread the chip cannot help');
}

console.log(failed ? `\n[floor30] ${failed} check(s) failed` : '\n[floor30] all checks pass');
process.exit(failed ? 1 : 0);
