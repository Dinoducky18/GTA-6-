// Dynamic resolution (round 20): the share of the picture the scene is drawn at, moved a little at a time to
// hold the frame rate the player chose (the frame-rate cap: Settings, Frame rate), with no browser in this file
// (web/test/dynres.test.mjs drives it with a simulated machine).
//
// What it moves: a factor (this.scale, between this.min and 1) on top of everything else that sets the drawn
// size (the resolution setting, the quality level's share, the upscaler's share, the pixel budget). The
// pipeline draws into a part of targets allocated at the full size (render/pipeline.js setScale: a viewport,
// not memory), and with temporal upscaling the full-size history hides the change; without it the last pass's
// sharpen follows the scale smoothly. Nothing is allocated or compiled when it moves.
//
// How it decides, every EVAL seconds of frames:
//   the load      with the graphics chip's own time (render/gputime.js: its 90th percentile over the last
//                 second) the load is that time over the frame's budget (1000 / the cap). Without a chip
//                 timer only late frames can tell (a frame on screen longer than the budget and half a
//                 refresh), and only when the main thread is not the cause (fewer pixels do not help it).
//   down, fast    the load over HI (or late frames): the scale drops at once to where the load should come
//                 back to AIM (the chip's time follows the pixels: scale squared, with a fixed part), at least
//                 one STEP, never under min. A frame-rate drop is answered within half a second.
//   up, slowly    the load under LO for `hold` seconds: one STEP up, if by the same estimate it still fits
//                 under FIT. At most one step up every UP_GAP seconds.
//   no swinging   a step down within FAIL seconds of a step up means that step up did not fit: the scale it
//                 reached becomes a ceiling for a while and the wait before the next try doubles (to HOLD_MAX).
//                 Between LO and HI nothing moves (a dead band), and the scale moves in STEP-sized notches.
//   hitches       a single long frame among good ones (a world chunk built, a collection) is not a load: the
//                 late-frame rule needs LATE_SHARE of the frames, the chip's rule its 90th percentile.
//
// The quality levels (Settings, Dynamic resolution: Automatic): on at Very low, Low and Medium; at High, Ultra
// and HD it is armed only, and starts working the first time the cap is missed (late frames over ARM seconds),
// so a machine that holds its rate keeps the full picture. The frame floor (core/floor.js) leaves the picture's
// size to it while it is on (its resolution steps are skipped) and takes its other graphics steps only when the
// scale is down at its minimum; the floor's steps come back only when the scale is at the top again.

// Held by picture size alone (round 22: "Max quality, locked 30", or whenever Dynamic resolution is On and the frame
// floor is Off, so that nothing else may give): the aim is the slowest 1 % of frames at 27 a second or better.
//   bounds        50 % to 100 % of the picture the settings draw (LOCK_MIN), in the same notches
//   what counts   the chip's SLOWEST frame in a hundred since the scale last moved (not its 90th percentile): a
//                 frame the chip cannot finish inside the budget is on screen for a refresh longer, and at a cap
//                 of 30 that is a frame at 20 a second
//   down, fast    two frames running over the budget are looked at at once (no half second's wait); the scale drops
//                 to where the slowest frame should come back to LOCK_AIM of the budget, and only frames drawn at
//                 the new size are counted from then on, so it does not drop twice for the same scene
//   up, slowly    two seconds of frames at one size with the slowest under LOCK_LO: one notch, if the estimate
//                 stays under LOCK_FIT; a notch that did not hold doubles the wait, as above
export const LOCK_MIN = 0.5, LOCK_HI = 0.95, LOCK_AIM = 0.8, LOCK_LO = 0.78, LOCK_FIT = 0.86;

export const EVAL = 0.5;            // s of frames between two looks
export const STEP = 0.025;          // the notch the scale moves in
export const HI = 0.93;             // chip load over this: down
export const LO = 0.72;             // chip load under this: room to go up
export const AIM = 0.82;            // a step down aims the load at this
export const FIT = 0.86;            // a step up must leave the load under this (estimated)
export const HOLD = 2;              // s of room before the first step up
export const HOLD_MAX = 64;         // the longest wait after steps up that did not hold
export const UP_GAP = 1;            // s between two steps up
export const FAIL = 6;              // s: a step down this soon after a step up undoes it
export const LATE_SHARE = 0.04;     // without a chip timer: this share of a look's frames late is a load
export const ARM = 2.5;             // High and above: s of a missed cap before it starts working
export const FIXED = 0.2;           // the share of the chip's time that does not follow the pixels

// the lowest scale per level (the factor on what the settings draw)
export const MIN_SCALE = { verylow: 0.6, low: 0.62, medium: 0.66, high: 0.72, ultra: 0.78, hd: 0.78, mini: 0.8, mini26: 0.5 };      // (round 29: half of the 720p canvas, 640 x 360, for Intel UHD 600 laptops measured at 22 a second)      // (round 26: mini26, the Mini edition's Modern look: down to half the picture before anything else gives)
// Settings, Dynamic resolution: 'auto' (by level), 'on', 'off'
export function dynResMode(settings) { const m = settings && settings.dynRes; return m === 'on' || m === 'off' ? m : 'auto'; }

export class DynRes {
    constructor() {
        this.mode = 'auto';
        this.on = false;                // working (or armed and triggered)
        this.armed = false;             // auto at High and above: waits for a missed cap
        this.scale = 1; this.min = 0.66; this.max = 1;
        this.ceiling = 1; this.ceilUntil = 0;
        this.budget = 1000 / 60; this.late = 1000 / 60 + 8.3; this.period = 16.7;
        this.ring = new Float32Array(256); this.busy = new Float32Array(256); this.gpu = new Float32Array(256);
        this.at = 0; this.n = 0; this.gAt = 0; this.gN = 0;
        this._tmp = new Float32Array(256);
        this.t = 0; this.sinceEval = 0; this.room = 0; this.missed = 0;
        this.upAt = -1e9; this.downAt = -1e9; this.hold = HOLD; this.fails = 0;
        this.ups = 0; this.downs = 0; this.undone = 0; this.changes = 0;
        this.load = -1;                 // the last look's chip load (-1: no chip timer)
        this.why = '';
        this.version = 0;               // goes up with every change of the scale (the game then resizes)
        this.log = [];                  // [t, scale, why] (the first 200)
        this.hooks = {};                // { stepDown(t) }: the game's link to the floor (an undo of its step back)
        this.lock = false;              // held by picture size alone (see LOCK_MIN above)
        this.hot = 0;                   // lock: frames running over the budget
        this.worst = -1;                // lock: the chip's slowest frame in a hundred at this size, as a share of the budget
        this.timer = false;             // a chip time has been seen
        this.changeAt = 0;              // when the scale last moved
        this.lateCap = 0;               // (round 26) a frame longer than this (ms) is late whatever the cap (Mini: 1000 / 27)
    }

    // mode: auto | on | off; level: the quality level ('verylow' .. 'hd', or 'mini'); fps: the cap's rate;
    // strict: the frame floor is on Strict (the rule of rounds 5 to 7 owns the picture's size: off).
    // lock: held by picture size alone (mode On and the frame floor Off): the bounds and the rule of LOCK_MIN above.
    configure(mode, level, fps, strict = false, lock = false) {
        const m = mode === 'on' || mode === 'off' ? mode : 'auto';
        lock = !!lock && m === 'on';
        const hiLevel = level === 'high' || level === 'ultra' || level === 'hd';
        const want = m === 'on' || (m === 'auto' && !strict);
        const armed = m === 'auto' && hiLevel;
        this.min = lock ? LOCK_MIN : MIN_SCALE[level] || MIN_SCALE.medium;
        if (lock !== this.lock) { this.lock = lock; this.hot = 0; this.worst = -1; this.gN = 0; }
        const b = 1000 / Math.max(10, Math.min(240, fps || 60));
        if (Math.abs(b - this.budget) > 0.01) { this.budget = b; this.late = b + this.period * 0.5; this.n = 0; this.gN = 0; }
        if (this.lateCap > 0) this.late = Math.min(this.late, this.lateCap);      // (round 26, Mini: 1000 / 27)
        const key = `${m}${armed ? 1 : 0}${want ? 1 : 0}`;
        if (key !== this.key) {
            this.key = key; this.mode = m; this.armed = armed && want;
            this.on = want && !armed;
            this.missed = 0; this.room = 0;
            if (!this.on) this.set(1, want ? 'armed' : 'off');
        }
        if (this.scale < this.min) this.set(this.min, 'limit');
        return this;
    }
    // the screen's refresh (render/pacing.js)
    setPeriod(ms) { if (ms > 3 && ms < 40) { this.period = ms; this.late = this.budget + ms * 0.5; if (this.lateCap > 0) this.late = Math.min(this.late, this.lateCap); } }
    get active() { return this.on; }
    // the floor may take a graphics step only when this has nothing left to give
    hasRoom() { return this.on && this.scale > this.min + 0.001; }
    atTop() { return !this.on || this.scale >= Math.min(this.max, this.ceiling) - 0.001; }

    // One frame: its length, the main thread's time, the chip's latest result (-1: none). No allocation.
    push(ms, busyMs = 0, gpuMs = -1) {
        if (!(ms > 0) || ms > 5000) return false;
        this.t += ms / 1000; this.sinceEval += ms / 1000;
        this.ring[this.at] = ms; this.busy[this.at] = busyMs; this.at = (this.at + 1) & 255; if (this.n < 256) this.n++;
        if (gpuMs >= 0) { this.timer = true; this.gpu[this.gAt] = gpuMs; this.gAt = (this.gAt + 1) & 255; if (this.gN < 256) this.gN++; }
        if (this.lock && this.on) {
            // (two frames running that the chip, or with no chip timer something other than the main thread, did not
            // finish inside the budget: looked at now)
            const over = gpuMs >= 0 ? gpuMs > this.budget * 0.985 : ms > this.late && busyMs < this.budget * 0.8;
            this.hot = over ? this.hot + 1 : gpuMs >= 0 || ms <= this.late ? 0 : this.hot;
            if (this.hot >= 2 && this.sinceEval >= 0.06) { this.hot = 0; this.sinceEval = 0; return this.look(); }
        }
        if (this.sinceEval < EVAL) return false;
        this.sinceEval = 0;
        return this.look();
    }

    // the p-th percentile of the last k values of a ring (k <= 256)
    pct(ring, at, n, k, p) {
        k = Math.min(k, n);
        if (k <= 0) return -1;
        const a = this._tmp;
        for (let j = 0, i = (at - 1) & 255; j < k; j++, i = (i - 1) & 255) a[j] = ring[i];
        const s = a.subarray(0, k); s.sort();
        return s[Math.min(k - 1, Math.floor(k * p))];
    }

    // the frames of the last look: how many, how many late
    recent() {
        let frames = 0, late = 0, secs = 0;
        for (let j = 0, i = (this.at - 1) & 255; j < this.n && secs < 1; j++, i = (i - 1) & 255) { const v = this.ring[i]; secs += v / 1000; frames++; if (v > this.late) late++; }
        this._frames = frames; return late;
    }

    look() {
        const late = this.recent(), frames = this._frames;
        if (frames < 3) return false;
        const share = late / frames;
        const lateLoad = late >= 2 && share >= LATE_SHARE;
        const busy90 = this.pct(this.busy, this.at, this.n, frames, 0.9);
        const cpuBound = busy90 > this.budget * 0.8;
        // the chip's load over about the last second (its results come a few frames late)
        const g = this.gN >= 4 ? this.pct(this.gpu, this.gAt, this.gN, Math.max(4, frames), 0.9) : -1;
        this.load = g >= 0 ? g / this.budget : -1;
        if (this.ceiling < 1 && this.t > this.ceilUntil) this.ceiling = 1;
        // armed (High and above): starts working after the cap was missed for ARM seconds
        if (this.armed && !this.on) {
            const miss = (this.load >= 0 ? this.load > 1.0 : lateLoad) && !cpuBound;
            this.missed = miss ? this.missed + EVAL : 0;
            if (this.missed >= ARM) { this.on = true; this.why = 'cap missed'; if (this.log.length < 200) this.log.push([+this.t.toFixed(1), this.scale, 'armed: on']); }
            else return false;
        }
        if (!this.on) return false;
        const top = Math.min(this.max, this.ceiling);
        let want = this.scale, why = '';
        if (this.lock && this.gN >= 2) {
            // held by picture size alone: the chip's slowest frame in a hundred at this size
            const w = this.pct(this.gpu, this.gAt, this.gN, this.gN, 0.99) / this.budget;
            this.worst = w;
            if (w > LOCK_HI && !(cpuBound && w < 1)) {
                const k = (LOCK_AIM - FIXED * w) / ((1 - FIXED) * w);
                want = Math.min(this.scale - STEP, this.scale * Math.sqrt(Math.max(0.2, k)));
                why = 'chip busy (slowest frames)';
            } else if (w < LOCK_LO && this.gN >= 30 && this.t - this.changeAt >= this.hold) {       // (with the chip's own time known, late frames on the clock are another matter: the main thread's)
                const next = Math.min(top, this.scale + STEP), r = (next / this.scale) ** 2;
                if (this.t - this.upAt >= UP_GAP && next > this.scale + 0.001 && w * (FIXED + (1 - FIXED) * r) < LOCK_FIT) { want = next; why = 'room'; }
            }
        } else if (this.lock && this.timer) {
            /* (too few frames at this size yet to judge) */
        } else if (this.lock) {
            // no chip timer: late frames that are not the main thread's, one is enough; back up after a long clean spell
            if (late >= 1 && !cpuBound) { want = this.scale - (late >= 3 ? 3 : 2) * STEP; why = 'late frames'; this.room = 0; }
            else if (late === 0 && busy90 < this.budget * 0.6) {
                this.room += EVAL;
                if (this.room >= this.hold * 2 && this.t - this.upAt >= UP_GAP * 2 && this.scale < top - 0.001) { want = Math.min(top, this.scale + STEP); why = 'room'; }
            } else this.room = 0;
        } else if (this.load >= 0) {
            // the chip's time known: proportional down, a notch up
            if (this.load > HI && !(cpuBound && this.load < 1)) {
                const k = (AIM - FIXED * this.load) / ((1 - FIXED) * this.load);       // pixels' share that brings the load to AIM
                want = Math.min(this.scale - STEP, this.scale * Math.sqrt(Math.max(0.2, k)));
                why = 'chip busy';
            } else if (this.load < LO && !lateLoad) {
                this.room += EVAL;
                const next = Math.min(top, this.scale + STEP), r = (next / this.scale) ** 2;
                const est = this.load * (FIXED + (1 - FIXED) * r);
                if (this.room >= this.hold && this.t - this.upAt >= UP_GAP && next > this.scale + 0.001 && est < FIT) { want = next; why = 'room'; }
            } else this.room = 0;
        } else {
            // no chip timer: late frames that are not the main thread's
            // (round 29, Mini (lateCap set): room is a main thread under 75 % of the budget, not 60 %: a Celeron's main thread
            // alone is often 20 ms of the 33, and a picture lowered once by a crash came back to 720p never)
            if (lateLoad && !cpuBound) { want = this.scale - (share > 0.25 ? 3 : 2) * STEP; why = 'late frames'; }
            else if (late === 0 && busy90 < this.budget * (this.lateCap > 0 ? 0.75 : 0.6)) {
                this.room += EVAL;
                if (this.room >= this.hold * 2 && this.t - this.upAt >= UP_GAP * 2 && this.scale < top - 0.001) { want = Math.min(top, this.scale + STEP); why = 'room'; }
            } else this.room = 0;
        }
        want = Math.max(this.min, Math.min(top, Math.round(want / STEP) * STEP));
        if (Math.abs(want - this.scale) < 0.001) return false;
        if (want < this.scale) {
            this.room = 0;
            // a step up that did not hold: a ceiling just under it, a longer wait next time
            if (this.t - this.upAt < FAIL) {
                this.fails++; this.undone++;
                this.ceiling = Math.max(this.min, this.scale - STEP); this.ceilUntil = this.t + 10 * 2 ** Math.min(3, this.fails);
                this.hold = Math.min(HOLD_MAX, this.hold * 2);
            }
            this.downAt = this.t; this.downs++;
            if (this.hooks.stepDown) this.hooks.stepDown(this.t);
        } else {
            this.upAt = this.t; this.room = 0; this.ups++;
            // (a long good spell forgives a failure)
            if (this.t - this.downAt > 120) { this.hold = HOLD; this.fails = 0; }
        }
        this.set(want, why);
        return true;
    }

    set(s, why) {
        s = Math.max(0.25, Math.min(1, s));
        if (Math.abs(s - this.scale) < 0.0005) return;
        this.scale = s; this.why = why; this.version++; this.changes++;
        this.changeAt = this.t;
        if (this.lock) { this.gN = 0; this.hot = 0; }       // (only frames at the new size count from here)
        if (this.log.length < 200) this.log.push([+this.t.toFixed(1), +s.toFixed(3), why]);
    }

    // Back to the full picture and nothing remembered (a quality change, a new game).
    reset() {
        this.set(1, 'reset');
        this.n = 0; this.gN = 0; this.room = 0; this.missed = 0; this.hold = HOLD; this.fails = 0; this.ceiling = 1;
        if (this.armed) this.on = false;
        this.hot = 0; this.worst = -1;
    }

    report() {
        return { mode: this.mode, on: this.on, armed: this.armed, lock: this.lock, worst: this.worst >= 0 ? +this.worst.toFixed(2) : -1, scale: +this.scale.toFixed(3), min: this.min, ceiling: +this.ceiling.toFixed(3), load: this.load >= 0 ? +this.load.toFixed(2) : -1, ups: this.ups, downs: this.downs, undone: this.undone, changes: this.changes, hold: this.hold, why: this.why };
    }
}

// ---------------------------------------------------------------- the game's side (called from Game.measure)
// Once a second the mode, the level and the cap are read from the settings; every frame of play is pushed;
// a change of the scale asks the game for a resize (main.js resize: only the pipeline's viewport moves, the
// canvas keeps its size). The picture boost (game.boostStep: more pixels than the settings when there is
// plenty of room) runs only while the scale is at the top and is dropped before the scale goes down. The
// floor (core/floor.js) is told whether this is on (its resolution steps are then skipped); a step down soon
// after the floor gave a graphics step back undoes that step instead (the two never pull the same way).
// Nothing here allocates per frame.
export function dynResFrame(game, ms, cpuMs, floorSteps = null, quickFail = 8) {
    const d = game.dynRes;
    if (!d) return;
    const F = game.tuner && game.tuner.floor;
    if (game.state !== 'playing') { d._run = false; return; }
    if (!d._run) { d._run = true; d.n = 0; d.gN = 0; d.sinceEval = 0; d._cfgT = 0; d._boostT = 0; }
    if ((d._cfgT -= ms / 1000) <= 0) {
        d._cfgT = 1;
        const s = game.settings, mini = typeof window !== 'undefined' && window.__NH_EDITION === 'mini';
        const fps = game.tuner ? game.tuner.goalFps(game) : s.fpsCap > 0 ? s.fpsCap : 60;
        // (one setting: a change of Dynamic resolution in the settings carries the older Automatic resolution flag with it, and
        // that flag switched off (by an old save, a preset or a test that wants a fixed size) means off here too; Mini keeps
        // the flag off for its own old rule and still has this)
        const mode = dynResMode(s);
        if (d._lastSet !== undefined && mode !== d._lastSet && !mini) s.autoRes = mode !== 'off';
        d._lastSet = mode;
        // (round 22: Dynamic resolution On with the frame floor Off, as "Max quality, locked 30" sets them: the picture's
        // size is the only thing that may give, between 50 % and 100 %, to keep the slowest 1 % of frames at 27 or more)
        d.configure(!mini && s.autoRes === false ? 'off' : mode, mini ? (game.miniGuard ? 'mini26' : 'mini') : s.quality, fps, s.frameFloor === 'strict', !mini && mode === 'on' && s.frameFloor === 'off');
        if (game.pacing && game.pacing.measured) d.setPeriod(game.pacing.period);
        if (F) F.dynRes = d.on;
        if (!d.hooks.stepDown) d.hooks.stepDown = () => {
            const fl = game.tuner && game.tuner.floor;
            if (fl && fl.upAt && floorSteps && floorSteps[fl.upAt] && floorSteps[fl.upAt].kind === 'gpu' && fl.upQuick && fl.sinceUp < quickFail) fl.failUp();
        };
        // (Automatic resolution's old rule stands aside while this is on: what it took is given back)
        if (d.on && game.resScale < game.eff.resScale - 0.001) { game.resScale = game.eff.resScale; game.pendingResize = true; }
    }
    // the chip's time: a new result only (render/gputime.js; game.fakeGpuMs stands in for it in a browser test)
    const gt = game.post && game.post.pipeline && game.post.pipeline.gpuT;
    let gpu = -1;
    if (typeof game.fakeGpuMs === 'number' && game.fakeGpuMs >= 0) gpu = game.fakeGpuMs;
    else if (gt && gt.ok) {
        if (d.on || d.armed) gt.enabled = true;       // (measured while this needs it, not only while the counter shows)
        if (gt.n > 0 && gt.samples !== d._gpuSeen) { d._gpuSeen = gt.samples; gpu = gt.ring[(gt.at + gt.ring.length - 1) % gt.ring.length]; }
    }
    d.push(ms, cpuMs, gpu);
    // the boost goes first; it comes back only with the scale at the top
    if (d.on && d.scale < 0.999 && game.boost > 1.001 && game.setBoost) { game.setBoost(1, 'dynamic resolution'); d.set(1, 'boost dropped first'); }
    if (d.version !== d._seenV) { d._seenV = d.version; game.pendingResize = true; }
    if (d.on && (d._boostT += ms / 1000) >= 3) {
        d._boostT = 0;
        if (d.atTop() && game.boostStep && game.settings.autoRes) {
            const med = d.pct(d.ring, d.at, d.n, 120, 0.5), goal = game.tuner ? Math.min(60, game.tuner.goalFps(game)) : 60;
            if (med > 0) game.boostStep(1000 / med, goal);
        }
    }
}
