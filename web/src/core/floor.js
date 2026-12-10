// The frame floor: the fast half of the tuner, with no browser in it (web/test/floor30.test.mjs
// drives this file with a simulated machine).
//
// What it promises: the 1 % low (the frame rate of the slowest 1 % of frames) stays at the
// target (30 a second, or 60 when the player asks for it) by taking quality away when it is
// threatened and giving it back when there is room. It cannot make a device that cannot draw
// the emptiest picture at 30 draw it at 30.
//
// Three modes (Settings, "Frame floor"; settings.frameFloor):
//   off     nothing is taken away, ever.
//   gentle  (the default) only what is proven to help is taken, and from the right side:
//           a frame is late either because the graphics chip is slow (its time per frame is
//           measured: render/gputime.js) or because the main thread is (the game's own work:
//           traffic, people, soft bodies, streaming...). Two ladders, GPU_ORDER and CPU_ORDER;
//           the chip's time decides which one a step comes from. Single long frames among good
//           ones (a world chunk being built, a garbage collection, a shader compiled, a big
//           blast) are HITCHES: they are logged with their cause (hooks.cause) and never lower
//           the picture. A step that did not make the frames better is given back at once and
//           not tried again for three minutes. The picture is never drawn under 70 % of its
//           size unless the chip's time proves it is the chip that is too slow. Steps of the chip's
//           ladder come back as soon as its time says there is room (seconds, not a minute),
//           one at a time, with a quick undo when the try fails.
//   strict  the behaviour of rounds 5 to 7: one ladder (LADDER) in a fixed order, every late
//           frame counts, the way back after 60 s and only by the main thread's time.
//
// The measurement. Every frame's length goes into a ring. Four times a second the last WINDOW
// seconds are looked at: a frame is LATE when it was on screen for over 1000 / target ms plus
// half a refresh (on 60 Hz at 30: 41.7 ms). The floor is threatened when at least K frames of
// the window were late, K being 1 % of the window's frames and never fewer than 2, or more than
// 1 % of a longer window (LONG s).
//
// What the frames are (gentle): SLOW when the frame time itself is too long (more than SLOW_SHARE
// of the window's frames late, or its 75th percentile over the budget); otherwise the late frames
// are hitches. Which side: the chip's time (the 90th percentile of its last results) under 60 %
// of the budget is not the chip; over 85 % it is; between, the larger of the chip's time and the
// main thread's 95th percentile decides. Without a chip timer (some browsers): the main thread over
// 60 % of the budget is the main thread; otherwise the chip, but only its first steps (never under
// 70 % of the picture at High and Ultra).

export const FLOOR_FPS = 30;
export const WINDOW = 2.5;          // s of frame times the emergency looks at
export const LONG = 8;              // s of the second, slower look
export const EVAL = 250;            // ms of frames between two looks
export const SETTLE = 1.2;          // s after a step before the next look counts
export const STEP_GAP = 1.5;        // s between steps down while the floor is threatened
export const HOLD = 60;             // strict, and gentle without a chip timer: s without a threat before a step up is tried
export const HOLD_MIN = 60;         // (the same) never two steps up closer than this
export const HOLD_MAX = 900;
export const FAIL = 40;             // a threat this soon after a step up: the step up failed
export const MIN_RES = 0.4;         // the picture is never drawn smaller than this share of the window
export const GENTLE_RES = 0.7;      // gentle: not under this without the chip's time proving it is needed
export const QUICK = 4;             // gentle: s without a threat before a chip step comes back (chip timer known)
export const QUICK_FAIL = 8;        // gentle: a threat or a busy chip this soon after a quick step up undoes it
export const CPU_HOLD = 12;         // gentle: s without a threat before a main-thread step comes back
export const PROVE = 3.5;           // gentle: s of frames after a step down that decide whether it helped
export const NO_HELP = 180;         // gentle: s a step that did not help is left alone
export const SLOW_SHARE = 0.08;     // gentle: more late frames than this share of the window is slowness, not hitches
export const GPU_IDLE = 0.6;        // the chip's time under this share of the budget: not the chip
export const GPU_BUSY = 0.85;       // ... over this share: the chip

// What the game does at each knob. 1 is as the settings say; the numbers below are what a
// step sets. Several steps on: the lowest of each knob. soft: 2 = as the settings say, 1 = the
// player's car only, 0 = none (the cheap crumple model takes over). walls: the buildings' wall
// and roof detail (world/pbr/facade.js uDetail), stream: the world chunks built per frame.
export const KNOBS = { shadows: 1, res: 1, draw: 1, veg: 1, walls: 1, refl: 1, post: 1, fx: 1, soft: 2, hair: 1, people: 1, traffic: 1, glass: 1, interiors: 1, weather: 1, rate: 1, stream: 1, extras: 1 };

// Every step there is. kind: what it saves, the graphics chip's time ('gpu') or the main
// thread's ('cpu'). after: the share of a frame's cost on the reference machine (an Intel HD 620
// at High) it is estimated to leave (0.84: a saving of 16 %); estimates from the README's measured
// draw calls, triangles, script times and pixel counts, used only for how many steps to take at
// once and whether a step back fits. deep: gentle takes it only when the chip's time proves it.
export const STEPS = {
    // (round 9) the near extras that temporal upscaling's saving paid for (world/pbr/post.js: decals, parallax, contact
    // occlusion, denser near grass, the sharper wet-road mirror): the first thing given back
    extras: { kind: 'gpu', text: 'near-camera extras off (decals, parallax, contact shadows, denser grass)', set: { extras: 0 }, after: 0.95 },
    shadows: { kind: 'gpu', text: 'shadows off', set: { shadows: 0 }, after: 0.84 },
    res85: { kind: 'gpu', text: 'picture 85 % of its size', set: { res: 0.85 }, after: 0.85 },
    res70: { kind: 'gpu', text: 'picture 70 % of its size', set: { res: 0.7 }, after: 0.84 },
    draw: { kind: 'gpu', text: 'shorter draw distance and far detail', set: { draw: 0.7 }, after: 0.9 },
    veg: { kind: 'gpu', text: 'fewer trees, grass and street furniture', set: { veg: 0.6 }, after: 0.94 },
    vegwalls: { kind: 'gpu', text: 'fewer trees, grass, street furniture and plainer building walls', set: { veg: 0.6, walls: 0 }, after: 0.93 },
    walls: { kind: 'gpu', text: 'plainer building walls', set: { walls: 0 }, after: 0.97, deep: true },
    post: { kind: 'gpu', text: 'no reflections or post effects', set: { refl: 0, post: 0 }, after: 0.86 },
    res55: { kind: 'gpu', text: 'picture 55 % of its size', set: { res: 0.55 }, after: 0.85, deep: true },
    res45: { kind: 'gpu', text: 'picture 45 % of its size', set: { res: 0.45 }, after: 0.88, deep: true },
    near: { kind: 'gpu', text: 'draw distance and trees to the minimum', set: { draw: 0.45, veg: 0.25 }, after: 0.9, deep: true },
    res40: { kind: 'gpu', text: 'picture 40 % of its size', set: { res: 0.4 }, after: 0.95, deep: true },
    fx: { kind: 'cpu', text: 'fewer particles and effects', set: { fx: 0.5 }, after: 0.97 },
    soft1: { kind: 'cpu', text: 'soft-body damage on the player\'s car only', set: { soft: 1 }, after: 0.98 },
    hair: { kind: 'cpu', text: 'no hair simulation', set: { hair: 0 }, after: 0.97 },
    soft0: { kind: 'cpu', text: 'no soft bodies (simple crumple model)', set: { soft: 0 }, after: 0.98 },
    crowd: { kind: 'cpu', text: 'fewer people and cars', set: { people: 0.6, traffic: 0.6 }, after: 0.93 },
    stream: { kind: 'cpu', text: 'world built more slowly around the player', set: { stream: 0.5 }, after: 0.97 },
    interiors: { kind: 'cpu', text: 'plainer interiors', set: { interiors: 0.5 }, after: 0.98 },
    weather: { kind: 'cpu', text: 'fewer rain and snow particles, plain window glass', set: { weather: 0.5, glass: 0 }, after: 0.97 },
    crowd2: { kind: 'cpu', text: 'a third of the people and cars', set: { people: 0.3, traffic: 0.3 }, after: 0.93 },
    half: { kind: 'cpu', text: 'traffic, people and animals update at half rate', set: { rate: 0.5 }, after: 0.9 },
};
for (const id in STEPS) STEPS[id].id = id;

// strict: the order of rounds 5 to 7 (its last step drew the picture at 0.4 with the half rate: two steps here)
export const LADDER = ['shadows', 'res85', 'res70', 'draw', 'vegwalls', 'post', 'res55', 'fx', 'soft1', 'hair', 'soft0', 'crowd', 'interiors', 'weather', 'res45', 'near', 'crowd2', 'half', 'res40'].map((id) => STEPS[id]);
export const LEVELS = LADDER.length;
// gentle: the chip's ladder (the least seen first: 85 % of the picture with a sharpened upscale is
// hard to tell from 100 %; shadows are the most seen and come late) and the main thread's (the
// player's car keeps its soft body: 'soft0' is not on it)
export const GPU_ORDER = ['extras', 'res85', 'post', 'veg', 'res70', 'draw', 'shadows', 'res55', 'near', 'walls', 'res45', 'res40'];
// (round 9) with temporal upscaling on, the resolution steps are a lower upscaling level (Quality 77 % x 0.85 = 65 %:
// Balanced; x 0.7 = 54 %: about Performance) and come before anything is taken from the world
export const GPU_ORDER_UPSCALED = ['extras', 'res85', 'res70', 'post', 'veg', 'draw', 'shadows', 'res55', 'near', 'walls', 'res45', 'res40'];
export const CPU_ORDER = ['fx', 'soft1', 'hair', 'crowd', 'stream', 'weather', 'interiors', 'crowd2', 'half'];
export const GENTLE_LEVELS = GPU_ORDER.length + CPU_ORDER.length;
// (kept for the readers of round 7: the estimated saving of each strict level)
export const AFTER = LADDER.map((s) => s.after);

// The knobs of a set of steps (ids, or a number: the first n of the strict ladder), written into `out`.
export function knobsOf(ids, out = {}) {
    for (const k in KNOBS) out[k] = KNOBS[k];
    for (const id of ids) { const s = STEPS[id]; if (!s) continue; for (const k in s.set) if (s.set[k] < out[k]) out[k] = s.set[k]; }
    return out;
}
export function knobsAt(level, out = {}) {
    const n = Math.max(0, Math.min(LEVELS, level | 0));
    for (const k in KNOBS) out[k] = KNOBS[k];
    for (let i = 0; i < n; i++) { const s = LADDER[i].set; for (const k in s) if (s[k] < out[k]) out[k] = s[k]; }
    return out;
}

// The settings the game draws with at a level: `eff` has the player's settings behind it
// (it is made with Object.create(settings)) and carries only what the floor changed, so
// every other setting is read live through it. `presetDraw` gives the draw distance the
// quality preset allows. Returns eff.
export function floorSettings(settings, knobs, eff, presetDraw = Infinity) {
    const set = (k, v, same) => { if (same) delete eff[k]; else eff[k] = v; };
    set('shadows', false, knobs.shadows >= 1 || !settings.shadows);
    set('resScale', Math.max(Math.min(settings.resScale, MIN_RES), settings.resScale * knobs.res), knobs.res >= 1);
    const dd = settings.manual && settings.manual.drawDistance ? settings.drawDistance : Math.min(settings.drawDistance, presetDraw);
    set('drawDistance', Math.max(200, dd * knobs.draw), knobs.draw >= 1);
    set('ssao', 'off', knobs.post >= 1);
    set('bloom', 'off', knobs.post >= 1);
    set('reflections', 'env', knobs.refl >= 1);
    set('effects', 'reduced', knobs.fx >= 1 || settings.effects === 'reduced');
    set('softBody', false, knobs.soft >= 1 || !settings.softBody);
    set('crashDetail', 'simple', knobs.soft >= 2 || settings.crashDetail === 'simple');
    set('traffic', settings.traffic * knobs.traffic, knobs.traffic >= 1);
    set('people', settings.people * knobs.people, knobs.people >= 1);
    return eff;
}

// The mode as the settings hold it ('gentle' for anything unknown: settings saved before round 8).
export function floorMode(settings) { const m = settings && settings.frameFloor; return m === 'off' || m === 'strict' ? m : 'gentle'; }
export function floorTarget(settings) { return settings && Number(settings.floorTarget) === 60 ? 60 : 30; }

export function describe(level) {
    return level <= 0 ? 'as set' : `${level} of ${LEVELS}: ${LADDER[level - 1].text}`;
}

export class FloorGovernor {
    // hooks: { apply(level, knobs, why) } when the steps taken change; { dropBoost() } the picture boost
    // goes first; { cause() } the cause of the frame just measured, when it was a hitch (a short text).
    constructor(hooks = {}) {
        this.hooks = hooks;
        this.mode = 'gentle';
        this.target = FLOOR_FPS;
        this.hiQuality = false;                         // High or Ultra: gentle never goes under GENTLE_RES without proof
        this.ring = new Float32Array(1024);             // frame lengths, ms
        this.age = new Float32Array(1024);              // s since the start of play, for the window
        this.at = 0; this.n = 0; this.t = 0;
        this.taken = [];                                // the ids of the steps taken, in the order they were taken
        this.why = {};                                  // id -> 'gpu' | 'cpu' | 'strict' (why it was taken; the readout says it)
        this.level = 0;
        this.knobs = knobsOf([]);
        this.sinceEval = 0; this.sinceStep = 1e9; this.sinceUp = 1e9; this.quiet = 0;
        this.settleUntil = 0;
        this.fails = {};                                // id -> times a step back of it failed
        this.noHelp = {};                               // id -> time until which it is not taken (gentle)
        this.ratio = {};
        this.uselessSide = {};                          // kind -> time until which its steps are taken only when the other side has none                                // id -> the chip's time without the step against with it, as measured when a step back failed
        this.upG = -1;
        this.upAt = null;                               // the id the last step up gave back (null: none pending)
        this.trial = null;                              // gentle: a step down being proven { ids, kind, t, late, ms, gpu, busy }
        this.period = 16.7;
        this.late = 1000 / FLOOR_FPS + 8.3;
        this.busyRing = new Float32Array(256); this.busyAt = 0; this.busyN = 0;
        this.gpuRing = new Float32Array(128); this.gpuAt = 0; this.gpuN = 0;
        this.gpuSeen = false;                           // a chip timer has ever answered
        this.low = 0;
        this.longRing = new Float32Array(1024); this.longAt = 0; this.longN = 0;
        this.threat = 0;
        this.failAt = []; this.streak = 0; this.steps = 0; this.ups = 0; this.undone = 0; this.unhelpful = 0;
        this.hitches = 0; this.hitchLog = []; this.hitchCauses = {};
        this.lastSide = '';                             // the last look's verdict: 'gpu', 'cpu', 'hitch', ''
        this.ceiling = LEVELS;
        this.log = [];                                  // [t, level, why]
        this.wait = HOLD;
        this.boost = 1;
        this.wasLate = false;
        this.exhausted = false;                         // gentle: the last slow look found nothing left that could help
        this.capped = false;                            // the pace holds frames to the target (an even 30 at a target of 30): set by the tuner
        this.lateCap = 0;                               // (round 26) a frame longer than this (ms) is late whatever the target (Mini: 1000 / 27)
    }

    budget() { return 1000 / this.target; }
    // The screen's refresh in ms (from render/pacing.js): the late limit follows it.
    setPeriod(ms) { if (ms > 3 && ms < 40) { this.period = ms; this.late = 1000 / this.target + ms * 0.5; if (this.lateCap > 0) this.late = Math.min(this.late, this.lateCap); } }
    // mode: off | gentle | strict; target 30 or 60. Switching to off gives everything back.
    configure(mode, target = FLOOR_FPS, hiQuality = this.hiQuality) {
        const m = mode === 'off' || mode === 'strict' ? mode : 'gentle';
        const tg = Number(target) === 60 ? 60 : 30;
        const changed = m !== this.mode || tg !== this.target;
        this.mode = m; this.target = tg; this.hiQuality = !!hiQuality;
        this.late = 1000 / tg + this.period * 0.5;
        if (this.lateCap > 0) this.late = Math.min(this.late, this.lateCap);      // (round 26, Mini: a frame over 37 ms, under 27 a second, is late)
        this.ceiling = m === 'strict' ? LEVELS : GENTLE_LEVELS;
        if (changed) { this.trial = null; this.upAt = null; if (this.taken.length) this.setTaken([], m === 'off' ? 'off' : 'mode'); this.reset(); }
        return changed;
    }

    // The state restored from a save (settings.device.floor): applied by the caller. Version 2 keeps
    // the ids; what rounds 5 to 7 saved (a level of the old ladder, which is what made the picture so
    // poor) is not restored: the new floor starts from nothing and finds its own level within seconds.
    load(f) {
        if (!f || typeof f !== 'object') return false;
        let ids = [];
        if (f.v === 2 && Array.isArray(f.taken)) ids = f.taken.filter((id) => typeof id === 'string' && STEPS[id]).slice(0, LEVELS + GENTLE_LEVELS);
        else if (f.v !== 2 && Number(f.level) > 0 && this.mode === 'strict') ids = LADDER.slice(0, Math.max(0, Math.min(LEVELS, Number(f.level) | 0))).map((s) => s.id);
        ids = [...new Set(ids)];
        if (this.mode === 'off') ids = [];
        else if (this.mode === 'gentle') ids = ids.filter((id) => GPU_ORDER.includes(id) || CPU_ORDER.includes(id));
        this.taken = ids; this.level = ids.length; knobsOf(ids, this.knobs);
        this.why = {};
        if (f.why && typeof f.why === 'object') for (const id of ids) { const w = f.why[id]; if (w === 'gpu' || w === 'cpu' || w === 'strict') this.why[id] = w; }
        for (const id of ids) if (!this.why[id]) this.why[id] = this.mode === 'strict' ? 'strict' : STEPS[id].kind;
        this.fails = {};
        if (f.fails && typeof f.fails === 'object' && !Array.isArray(f.fails)) for (const id in f.fails) if (STEPS[id]) this.fails[id] = Math.max(0, Math.min(8, f.fails[id] | 0));
        this.wait = Math.max(HOLD, Math.min(HOLD_MAX, Number(f.wait) || HOLD));
        this.sinceUp = 1e9; this.quiet = 0;
        return ids.length > 0;
    }
    save() { return { v: 2, level: this.level, taken: this.taken.slice(), why: { ...this.why }, fails: { ...this.fails }, wait: this.wait }; }

    reset() { this.n = 0; this.at = 0; this.sinceEval = 0; this.settleUntil = this.t + SETTLE; this.busyN = 0; this.gpuN = 0; }

    // One frame: its length in ms, the main thread's own time and the graphics chip's latest time
    // (-1: not known). No allocation except when a hitch is logged.
    push(ms, busyMs = 0, gpuMs = -1) {
        if (!(ms > 0) || ms > 5000) return;
        const s = ms / 1000;
        this.t += s; this.sinceStep += s; this.sinceUp += s; this.sinceEval += ms;
        this.ring[this.at] = ms; this.age[this.at] = this.t; this.at = (this.at + 1) & 1023; if (this.n < 1024) this.n++;
        this.busyRing[this.busyAt] = busyMs; this.busyAt = (this.busyAt + 1) & 255; if (this.busyN < 256) this.busyN++;
        if (gpuMs >= 0) { this.gpuSeen = true; this.gpuRing[this.gpuAt] = gpuMs; this.gpuAt = (this.gpuAt + 1) & 127; if (this.gpuN < 128) this.gpuN++; }
        this.longRing[this.longAt] = ms; this.longAt = (this.longAt + 1) & 1023; if (this.longN < 1024) this.longN++;
        // a hitch: a late frame between frames that were not (logged with its cause; gentle never lowers the picture for it)
        const late = ms > this.late;
        if (late && !this.wasLate && this.n > 30 && this.mode !== 'off') this.logHitch(ms);
        this.wasLate = late;
        if (this.sinceEval >= EVAL) { this.sinceEval = 0; this.look(); }
    }

    logHitch(ms) {
        this.hitches++;
        let c = '';
        try { c = this.hooks.cause ? String(this.hooks.cause(ms) || '') : ''; } catch (e) { c = ''; }
        c = c || 'unknown';
        this.hitchCauses[c] = (this.hitchCauses[c] || 0) + 1;
        if (this.hitchLog.length >= 32) this.hitchLog.shift();
        this.hitchLog.push([Math.round(this.t * 10) / 10, Math.round(ms), c]);
    }

    count(secs, limit) {
        let late = 0, frames = 0, sum = 0;
        const from = this.t - secs;
        for (let k = 1, i = (this.at - 1) & 1023; k <= this.n; k++, i = (i - 1) & 1023) {
            if (this.age[i] < from) break;
            frames++; sum += this.ring[i];
            if (this.ring[i] > limit) late++;
        }
        this.frames = frames; this.sum = sum;
        return late;
    }

    worst(secs, k) {
        let a = 0, b = 0, c = 0;
        const from = this.t - secs;
        for (let j = 1, i = (this.at - 1) & 1023; j <= this.n; j++, i = (i - 1) & 1023) {
            if (this.age[i] < from) break;
            const v = this.ring[i];
            if (v > a) { c = b; b = a; a = v; } else if (v > b) { c = b; b = v; } else if (v > c) c = v;
        }
        return k >= 3 ? c : k === 2 ? b : a;
    }

    // the p-th percentile of the frames of the last `secs` seconds
    pct(secs, p) {
        const tmp = this._tp || (this._tp = new Float32Array(1024));
        const from = this.t - secs;
        let n = 0;
        for (let k = 1, i = (this.at - 1) & 1023; k <= this.n; k++, i = (i - 1) & 1023) { if (this.age[i] < from) break; tmp[n++] = this.ring[i]; }
        if (!n) return 0;
        const a = tmp.subarray(0, n); a.sort();
        return a[Math.min(n - 1, Math.floor(n * p))];
    }

    oneLow() {
        const n = Math.min(this.longN, 600);
        if (n < 30) return 0;
        const tmp = this._tmp || (this._tmp = new Float32Array(600));
        for (let k = 0, i = (this.longAt - 1) & 1023; k < n; k++, i = (i - 1) & 1023) tmp[k] = this.longRing[i];
        const a = tmp.subarray(0, n);
        a.sort();
        const m = Math.max(1, Math.round(n * 0.01));
        return 1000 / a[n - m];
    }

    busy95(min = 20) {
        const n = this.busyN;
        if (n < min) return -1;
        const tmp = this._tb || (this._tb = new Float32Array(256));
        // (the last n results, newest first: after a reset the ring still holds older ones)
        for (let k = 0, i = (this.busyAt - 1) & 255; k < n; k++, i = (i - 1) & 255) tmp[k] = this.busyRing[i];
        const a = tmp.subarray(0, n);
        a.sort();
        return a[Math.floor(n * 0.95)];
    }

    // the chip's time: the 90th percentile of its last results since the last change (-1: not enough)
    gpu90(min = 12) {
        const n = this.gpuN;
        if (n < min) return -1;
        const tmp = this._tg || (this._tg = new Float32Array(128));
        for (let k = 0, i = (this.gpuAt - 1) & 127; k < n; k++, i = (i - 1) & 127) tmp[k] = this.gpuRing[i];
        const a = tmp.subarray(0, n);
        a.sort();
        return a[Math.floor(n * 0.9)];
    }

    look() {
        this.low = this.oneLow();
        if (this.mode === 'off') { this.threat = 0; this.lastSide = ''; return; }
        if (this.t < this.settleUntil) return;
        if (this.mode === 'strict') return this.lookStrict();
        return this.lookGentle();
    }

    // ------------------------------------------------------------------ gentle
    // the side a slow frame is on: 'gpu' | 'cpu', and whether the chip's time proves it (sure)
    side() {
        const B = this.budget(), g = this.gpu90(), b = this.busy95();
        if (g >= 0) {
            if (g < B * GPU_IDLE) return { side: 'cpu', sure: true, other: false, g, b };
            // (both over: the larger first, the other when the larger has nothing left)
            if (b > g && b > B * GPU_IDLE) return { side: 'cpu', sure: true, other: true, otherSure: g > B * GPU_BUSY, g, b };
            return { side: 'gpu', sure: g > B * GPU_BUSY, other: b > B * GPU_IDLE, otherSure: true, g, b };
        }
        // (a chip timer that answered before but has not yet enough results since the last change: wait for it)
        if (this.gpuSeen) return null;
        // (no chip timer: the main thread is the cause when it fills most of the frame, not when the frame is far longer than it)
        if (b > B * GPU_IDLE && b > this.pct(WINDOW, 0.5) * 0.75) return { side: 'cpu', sure: false, other: true, otherSure: false, g, b };
        return { side: 'gpu', sure: false, other: true, otherSure: false, g, b };
    }

    // the next step of a ladder that may be taken now ('' when there is none)
    nextOf(kind, sure) {
        const order = kind === 'gpu' ? (this.upscaled ? GPU_ORDER_UPSCALED : GPU_ORDER) : CPU_ORDER;
        for (const id of order) {
            if (this.taken.includes(id)) continue;
            if (id === 'extras' && !this.extrasLive) continue;      // (round 9: only while the game draws them)
            if (this.dynRes && STEPS[id].set.res !== undefined) continue;      // (round 20: dynamic resolution owns the picture's size, core/dynres.js)
            if ((this.noHelp[id] || 0) > this.t) continue;
            const s = STEPS[id];
            // under 70 % of the picture (and the other deep steps): only with the chip's time proving it is the chip,
            // or without a chip timer on a level under High where the main thread is clearly not the cause
            if (s.deep && !sure && (this.hiQuality || this.gpuSeen)) return '';
            if (s.deep && !sure && !(this.busy95() >= 0 && this.busy95() < this.budget() * 0.4)) return '';
            if (kind === 'gpu' && s.set.res !== undefined && s.set.res < GENTLE_RES && !sure && this.hiQuality) return '';
            return id;
        }
        return '';
    }

    lookGentle() {
        let late = this.count(WINDOW, this.late), frames = this.frames, win = WINDOW;
        if (frames < 2) return;
        let K = Math.max(2, Math.round(frames * 0.01));
        if (late < K) {
            const l2 = this.count(LONG, this.late), f2 = this.frames;
            if (f2 >= 60 && l2 >= Math.max(3, Math.floor(f2 * 0.01) + 1)) { late = l2; frames = f2; K = Math.max(3, Math.floor(f2 * 0.01) + 1); win = LONG; }
        }
        this.threat = late;
        const B = this.budget();
        // a step down being proven: did the frames get better?
        if (this.trial && this.t - this.trial.t >= PROVE + SETTLE && this.prove()) return;
        if (late >= K) {
            this.quiet = 0;
            // slowness or hitches: the share of late frames, and the frame that a quarter of them exceed
            const share = late / Math.max(1, frames), p75 = this.pct(win, 0.75);
            // (slowness: the late frames are many, or the work of a usual frame leaves little room, so that a usual
            // variation makes a frame late. Hitches: a few late frames although the usual frame has room: a step cannot
            // help them. The work is the chip's and the main thread's time; without a chip timer the usual frame's length
            // stands in, and where the pace holds every frame to the target that cannot tell either: every threat counts)
            const g9 = this.gpu90(), b95 = this.busy95();
            const work = g9 >= 0 ? Math.max(g9, b95) : !this.capped ? Math.max(b95, this.pct(win, 0.5)) : Infinity;
            const slow = share > SLOW_SHARE || p75 > B * 1.05 || work > B * GPU_IDLE;
            if (!slow) { this.lastSide = 'hitch'; return; }
            if (this.boost > 1.001 && this.hooks.dropBoost) { this.dropBoost(late); return; }
            // a step up that failed: undone exactly, remembered
            if (this.upAt && this.sinceUp < (this.upQuick ? QUICK_FAIL : FAIL)) { this.failUp(); return; }
            if (this.sinceStep < STEP_GAP && this.level > 0) return;
            const sd = this.side();
            if (!sd) return;
            this.lastSide = sd.side;
            // (round 20) the chip is slow and dynamic resolution can still lower the picture's size: that comes first
            if (sd.side === 'gpu' && this.hooks.resRoom && this.hooks.resRoom()) { this.lastSide = 'res'; return; }
            // (a side whose steps were just shown not to help: the other side first, where it is not proven innocent)
            if (sd.other && (this.uselessSide[sd.side] || 0) > this.t) { const o = sd.side === 'gpu' ? 'cpu' : 'gpu'; const s2 = sd.otherSure; sd.side = o; sd.sure = s2; sd.otherSure = true; }
            let id = this.nextOf(sd.side, sd.sure), sure = sd.sure;
            // (nothing left on the side that is slow: the other side only when it is not proven innocent)
            if (!id && sd.other) { id = this.nextOf(sd.side === 'gpu' ? 'cpu' : 'gpu', sd.otherSure); sure = sd.otherSure; }
            this.exhausted = !id && (share > SLOW_SHARE || p75 > B * 1.05);
            if (!id) return;
            const kind = STEPS[id].kind;
            // how many at once: as the estimates need for the slow frames to fit (at most three)
            const over = this.worst(win, K) / this.late;
            const ids = [id];
            let f = STEPS[id].after;
            this.streak = this.sinceStep < 8 ? this.streak + 1 : 0;
            while (ids.length < 3 && f > 0.9 / over) {
                this.taken.push(...ids);           // (so that nextOf skips them)
                const nx = this.nextOf(kind, sure);
                this.taken.length -= ids.length;
                if (!nx) break;
                ids.push(nx); f *= STEPS[nx].after;
            }
            while (ids.length < 3 && this.streak > ids.length) {
                this.taken.push(...ids); const nx = this.nextOf(kind, sure); this.taken.length -= ids.length;
                if (!nx) break; ids.push(nx);
            }
            const before = { late: share, ms: this.sum / Math.max(1, frames), gpu: sd.g, busy: sd.b };
            for (const x of ids) this.why[x] = kind;
            this.setTaken([...this.taken, ...ids], kind === 'gpu' ? 'gpu slow' : 'cpu slow');
            this.steps++;
            this.upAt = null;
            if (this.trial && this.t - this.trial.t < PROVE + SETTLE + STEP_GAP + 1) this.trial.ids.push(...ids);
            else this.trial = { ids: ids.slice(), kind, t: this.t, ...before };
            return;
        }
        this.lastSide = '';
        // not threatened: the way back
        this.quiet += EVAL / 1000;
        if (this.upAt && this.sinceUp >= QUICK_FAIL && this.upQuick) {
            // a quick step up is over its try: a chip near its limit undoes it too
            const g = this.gpu90();
            if (g > B * 0.92 && STEPS[this.upAt] && STEPS[this.upAt].kind === 'gpu') { this.failUp(); return; }
            this.upAt = null;
        }
        if (!this.level || this.trial) return;
        const g = this.gpu90(), b = this.busy95();
        // the chip's steps first (the picture is what the player sees)
        // (round 20: a graphics step comes back only once dynamic resolution is at the top again)
        const lastG = this.hooks.resTop && !this.hooks.resTop() ? '' : this.lastTaken('gpu');
        if (lastG) {
            // (a step whose try failed waits 15 s, then 30, 60 ... before the next)
            const fl = this.fails[lastG] || 0, w = fl ? Math.min(HOLD_MAX, 15 * 2 ** (fl - 1)) : QUICK;
            if (g >= 0) {
                // the step back must fit: the chip's time after it, by the estimate, under 70 % of the budget
                // (what a step back really cost the last time it failed is remembered: ratio)
                if (this.quiet >= w && this.sinceStep >= QUICK && this.sinceUp >= QUICK && g / (this.ratio[lastG] || STEPS[lastG].after) < B * 0.7) { this.up(lastG, true); return; }
            } else if (this.quiet >= Math.max(HOLD, HOLD * 2 ** (this.fails[lastG] || 0)) && this.sinceUp >= HOLD_MIN && this.sinceStep >= HOLD_MIN) {
                if (b >= 0 && b > B * 0.6) { this.quiet *= 0.5; return; }
                this.up(lastG, false); return;
            }
        }
        const lastC = this.lastTaken('cpu');
        if (lastC) {
            const w = Math.max(CPU_HOLD, CPU_HOLD * 2 ** (this.fails[lastC] || 0));
            if (this.quiet >= w && this.sinceStep >= CPU_HOLD && this.sinceUp >= CPU_HOLD && b >= 0 && b / STEPS[lastC].after < B * 0.5) { this.up(lastC, true); return; }
        }
    }

    // the step of a kind taken last (the one that comes back first)
    lastTaken(kind) {
        for (let i = this.taken.length - 1; i >= 0; i--) if (STEPS[this.taken[i]].kind === kind) return this.taken[i];
        return '';
    }

    // the step down that is being proven: kept if the frames got better, given back if not
    prove() {
        const T = this.trial;
        this.trial = null;
        const secs = Math.max(1, this.t - this.settleUntil);
        const late = this.count(Math.min(secs, LONG), this.late), frames = Math.max(1, this.frames);
        const share = late / frames, ms = this.sum / frames;
        // (a slow device has few frames in the proof's seconds: three results are enough to judge by)
        const g = this.gpu90(3), b = this.busy95(3);
        const helped = share < T.late * 0.7 || ms < T.ms * 0.96
            || (T.kind === 'gpu' && T.gpu > 0 && g >= 0 && g < T.gpu * 0.92)
            || (T.kind === 'cpu' && T.busy > 0 && b >= 0 && b < T.busy * 0.92);
        if (helped) return false;
        // it did not help: back, and not tried again for a while
        for (const id of T.ids) this.noHelp[id] = this.t + NO_HELP;
        this.uselessSide[T.kind] = this.t + NO_HELP / 3;
        this.unhelpful++;
        this.setTaken(this.taken.filter((id) => !T.ids.includes(id)), 'no help');
        return true;
    }

    failUp() {
        const id = this.upAt;
        this.upAt = null;
        const g2 = this.gpu90();
        if (this.upG > 0 && g2 > this.upG) this.ratio[id] = Math.max(0.3, Math.min(STEPS[id].after, this.upG / g2));
        if (this.failAt.length < 64) this.failAt.push(Math.round(this.t * 10) / 10);
        this.fails[id] = Math.min(8, (this.fails[id] || 0) + 1);
        this.wait = Math.min(HOLD_MAX, Math.max(this.wait, HOLD * 2 ** this.fails[id]));
        this.undone++;
        this.why[id] = STEPS[id].kind;
        this.setTaken([...this.taken, id], 'undo', id);
        this.steps++;
    }

    dropBoost(late) {
        this.quiet = 0;
        this.hooks.dropBoost(late);
        this.boost = 1;
        this.settleUntil = this.t + SETTLE; this.n = 0; this.at = 0; this.sinceEval = 0;
        if (this.log.length < 200) this.log.push([Math.round(this.t * 10) / 10, this.level, 'boost off']);
    }

    up(id, quick) {
        this.upG = this.gpu90();
        this.sinceUp = 0;
        this.quiet = 0;
        this.upQuick = quick;
        delete this.why[id];
        this.setTaken(this.taken.filter((x) => x !== id), 'room', id);
        this.ups++;
        this.upAt = id;
    }

    // ------------------------------------------------------------------ strict (rounds 5 to 7)
    lookStrict() {
        let late = this.count(WINDOW, this.late), frames = this.frames, win = WINDOW;
        if (frames < 2) return;
        let K = Math.max(2, Math.round(frames * 0.01));
        if (late < K) {
            const l2 = this.count(LONG, this.late), f2 = this.frames;
            if (f2 >= 60 && l2 >= Math.max(3, Math.floor(f2 * 0.01) + 1)) { late = l2; frames = f2; K = Math.max(3, Math.floor(f2 * 0.01) + 1); win = LONG; }
        }
        this.threat = late;
        if (late >= K && this.boost > 1.001 && this.hooks.dropBoost) { this.dropBoost(late); return; }
        if (late >= K) {
            this.quiet = 0;
            this.lastSide = 'strict';
            if (this.sinceStep < STEP_GAP && this.level > 0) return;
            if (this.level >= this.ceiling) return;
            const w = this.worst(win, K);
            const over = w / this.late;
            const failed = this.upAt !== null && this.sinceUp < FAIL;
            if (failed) {
                const f = this.upAt;
                if (this.failAt.length < 64) this.failAt.push(Math.round(this.t * 10) / 10);
                this.fails[f] = Math.min(8, (this.fails[f] || 0) + 1);
                this.wait = Math.min(HOLD_MAX, Math.max(this.wait, HOLD * 2 ** this.fails[f]));
                this.undone++;
            }
            let n = 1, f = AFTER[this.level] || 1;
            const spikes = over > 1.8 && late <= 4 && frames > 40;
            this.streak = this.sinceStep < 8 ? this.streak + 1 : 0;
            if (!spikes && !failed) {
                while (n < 4 && this.level + n < this.ceiling && f > 0.9 / over) { f *= AFTER[this.level + n] || 1; n++; }
                n = Math.min(4, n + Math.min(2, this.streak));
            }
            this.down(n, over > 2.5 ? 'far over' : 'over');
            return;
        }
        this.lastSide = '';
        this.quiet += EVAL / 1000;
        if (this.level > 0 && this.quiet >= this.waitFor(this.level) && this.sinceUp >= HOLD_MIN && this.sinceStep >= HOLD_MIN) {
            const b = this.busy95();
            if (b >= 0 && b > (1000 / this.target) * 0.6) { this.quiet = this.waitFor(this.level) * 0.5; return; }
            this.sinceUp = 0; this.quiet = 0;
            const id = this.taken[this.taken.length - 1];
            this.set(this.level - 1, 'room');
            this.ups++;
            this.upAt = id;
        }
    }

    waitFor(level) { const s = LADDER[level - 1]; return Math.max(HOLD, HOLD * 2 ** ((s && this.fails[s.id]) || 0)); }

    down(n, why) {
        const to = Math.min(this.ceiling, this.level + n);
        if (to === this.level) return;
        this.set(to, why);
        this.steps++;
        this.upAt = null;
    }

    // strict: the first `level` steps of LADDER (the tests set any level with it)
    set(level, why) {
        const ids = LADDER.slice(0, Math.max(0, Math.min(LEVELS, level | 0))).map((s) => s.id);
        for (const id of ids) this.why[id] = 'strict';
        this.setTaken(ids, why);
    }

    setTaken(ids, why, id = '') {
        this.taken = ids;
        this.level = ids.length;
        for (const id in this.why) if (!ids.includes(id)) delete this.why[id];
        knobsOf(ids, this.knobs);
        this.sinceStep = 0;
        this.settleUntil = this.t + SETTLE;
        this.n = 0; this.at = 0;
        this.sinceEval = 0;
        this.gpuN = 0;                                  // (the chip's figures before the change are not the new picture's)
        if (this.log.length < 200) this.log.push([Math.round(this.t * 10) / 10, this.level, why, id]);
        if (this.hooks.apply) this.hooks.apply(this.level, this.knobs, why);
    }

    // What the readout and the settings show: the steps taken by side, and the hitches by cause.
    summary() {
        const g = [], c = [];
        for (const id of this.taken) (STEPS[id].kind === 'gpu' ? g : c).push(id);
        let top = '', topN = 0;
        for (const k in this.hitchCauses) if (this.hitchCauses[k] > topN) { topN = this.hitchCauses[k]; top = k; }
        return { mode: this.mode, target: this.target, gpu: g, cpu: c, total: this.mode === 'strict' ? LEVELS : GENTLE_LEVELS, side: this.lastSide, hitches: this.hitches, topHitch: top };
    }
}
