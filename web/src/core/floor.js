// The 30 fps floor: the fast half of the tuner, with no browser in it (web/test/floor30.test.mjs
// drives this file with a simulated machine).
//
// What it promises: the 1 % low (the frame rate of the slowest 1 % of frames) stays at 30 a
// second or better, by taking quality away in a fixed order, the most saving and the least
// harm first, as soon as it is threatened, and by giving it back one step at a time when
// there is room. It cannot make a device that cannot draw the emptiest picture at 30 draw it
// at 30; it only makes sure nothing it controls is spent before that point is reached.
//
// The measurement. Every frame's length goes into a ring. Twice a second (every EVAL ms of
// frames) the last WINDOW seconds are looked at: a frame is LATE when it was on screen for
// over 1000 / 30 ms plus half a refresh (on 60 Hz: 41.7 ms, so a frame of two refreshes is on
// time and one of three is late). The floor is threatened when at least K frames of the window
// were late, K being 1 % of the window's frames and never fewer than 2: one slow frame in
// 2.5 s (a world chunk, a garbage collection) is not a reason to lower the picture, two are
// ("any single frame over 100 ms, repeatedly" is the same thing, those frames are late too).
//
// The emergency. Threatened: step down at once, and again every STEP_GAP seconds until a
// window with no threat has been seen. How many steps at once follows how late the
// K-th worst frame was (under 1.5 times the limit one, up to 2.5 times two, over it three):
// a device at 70 ms a frame must not take ten seconds to get to 30. After a step the
// frames before it are forgotten and a new window of SETTLE seconds must pass before it is
// judged (a change of resolution is itself a long frame).
//
// The way back. After HOLD seconds without a threat (60 at first, the memory of failures
// makes it longer) one step is taken back, only if the main thread's own time (busy) says
// there is room (the graphics chip's time cannot be seen from here: a step up is a try).
// A threat within FAIL seconds of a step up undoes it by the ordinary emergency path and is
// remembered against that step: the wait before that step is tried again doubles (60, 120,
// 240 ... HOLD_MAX seconds). Never more than one step up in HOLD_MIN seconds, whatever.

export const FLOOR_FPS = 30;
export const WINDOW = 2.5;          // s of frame times the emergency looks at
export const LONG = 8;              // s of the second, slower look (a few late frames a second: the 1 % low itself)
export const EVAL = 250;            // ms of frames between two looks
export const SETTLE = 1.2;          // s after a step before the next look counts
export const STEP_GAP = 1.5;        // s between steps down while the floor is threatened
export const HOLD = 60;             // s without a threat before a step up is tried
export const HOLD_MIN = 60;         // never two steps up closer than this
export const HOLD_MAX = 900;
export const FAIL = 40;             // a threat this soon after a step up: the step up failed
export const MIN_RES = 0.4;         // the picture is never drawn smaller than this share of the window

// What the game does at each knob. 1 is as the settings say; the numbers below are what the
// step sets (cumulative: a later step keeps the earlier ones). soft: 2 = as the settings say,
// 1 = the player's car only, 0 = none (the cheap crumple model takes over).
export const KNOBS = { shadows: 1, res: 1, draw: 1, veg: 1, refl: 1, post: 1, fx: 1, soft: 2, hair: 1, people: 1, traffic: 1, glass: 1, interiors: 1, weather: 1, rate: 1 };

// The ladder, in the order they are given up: by what each saves, and how much it shows.
// `gain` is the share of a frame's cost on the reference machine (an Intel HD 620 at the
// settings of High) this step is estimated to give back; the README says which of these
// are measured and which are modelled. The test's machine uses the same ids.
export const LADDER = [
    { id: 'shadows', text: 'shadows off', set: { shadows: 0 } },
    { id: 'res85', text: 'picture 85 % of its size', set: { res: 0.85 } },
    { id: 'res70', text: 'picture 70 % of its size', set: { res: 0.7 } },
    { id: 'draw', text: 'shorter draw distance and far detail', set: { draw: 0.7 } },
    { id: 'veg', text: 'fewer trees, grass, street furniture and plainer building walls', set: { veg: 0.6 } },
    { id: 'post', text: 'no reflections or post effects', set: { refl: 0, post: 0 } },
    { id: 'res55', text: 'picture 55 % of its size', set: { res: 0.55 } },
    { id: 'fx', text: 'fewer particles and effects', set: { fx: 0.5 } },
    { id: 'soft1', text: 'soft-body damage on the player\'s car only', set: { soft: 1 } },
    { id: 'hair', text: 'no hair simulation', set: { hair: 0 } },
    { id: 'soft0', text: 'no soft bodies (simple crumple model)', set: { soft: 0 } },
    { id: 'crowd', text: 'fewer people and cars', set: { people: 0.6, traffic: 0.6 } },
    { id: 'interiors', text: 'plainer interiors', set: { interiors: 0.5 } },
    { id: 'weather', text: 'fewer rain and snow particles, plain window glass', set: { weather: 0.5, glass: 0 } },
    { id: 'res45', text: 'picture 45 % of its size', set: { res: 0.45 } },
    { id: 'near', text: 'draw distance and trees to the minimum', set: { draw: 0.45, veg: 0.25 } },
    { id: 'crowd2', text: 'a third of the people and cars', set: { people: 0.3, traffic: 0.3 } },
    { id: 'half', text: 'traffic, people and animals update at half rate', set: { rate: 0.5, res: 0.4 } },
];
export const LEVELS = LADDER.length;

// What each step is estimated to leave of a frame's cost on the reference machine (an HD 620 at High,
// graphics-bound): 0.84 is a saving of 16 %. They are estimates, from the README's measured draw-call,
// triangle and script numbers and the pixel counts (nothing here is measured on a graphics chip), and
// they are used for one thing only: how many steps to take at once when a frame is far too long.
// A wrong figure makes a jump too short or too long, never the end state: the next look corrects it.
export const AFTER = [0.84, 0.85, 0.84, 0.9, 0.93, 0.86, 0.85, 0.97, 0.98, 0.97, 0.98, 0.93, 0.98, 0.97, 0.88, 0.9, 0.93, 0.85];

// The knobs at a level (0: none lowered), written into `out`.
export function knobsAt(level, out = {}) {
    for (const k in KNOBS) out[k] = KNOBS[k];
    const n = Math.max(0, Math.min(LEVELS, level | 0));
    for (let i = 0; i < n; i++) Object.assign(out, LADDER[i].set);
    return out;
}

// The settings the game draws with at a level: `eff` has the player's settings behind it
// (it is made with Object.create(settings)) and carries only what the floor changed, so
// every other setting is read live through it. `base` gives the draw distance the player's
// settings and the quality preset allow. Returns eff.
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

// The saving a step is estimated to give, used by the report and by nothing else.
export function describe(level) {
    return level <= 0 ? 'as set' : `${level} of ${LEVELS}: ${LADDER[level - 1].text}`;
}

export class FloorGovernor {
    // hooks: { apply(level, knobs, reason) } is called when the level changes; { say(text) }
    // when the player is to be told (the first step down of a session only; the game decides).
    constructor(hooks = {}) {
        this.hooks = hooks;
        this.ring = new Float32Array(1024);     // frame lengths, ms
        this.age = new Float32Array(1024);       // s since the start of play, for the window
        this.at = 0; this.n = 0; this.t = 0;    // write index, frames held, clock (s)
        this.level = 0;
        this.knobs = knobsAt(0);
        this.sinceEval = 0; this.sinceStep = 1e9; this.sinceUp = 1e9; this.quiet = 0;
        this.settleUntil = 0;
        this.fails = new Uint8Array(LEVELS + 1);       // times the step into level i failed
        this.upAt = 0;                                  // the level the last step up went to (0: none pending)
        this.period = 16.7;                             // one refresh of the screen, ms
        this.late = 1000 / FLOOR_FPS + 8.3;
        this.busy = 0;                                  // the main thread's own time, ms (slow average of the 95th)
        this.busyRing = new Float32Array(256); this.busyAt = 0; this.busyN = 0;
        this.low = 0;                                   // the 1 % low of the last LONG seconds, frames a second
        this.longRing = new Float32Array(1024); this.longAt = 0; this.longN = 0; this.longT = 0;
        this.threat = 0;                                // the last look's count of late frames
        this.failAt = []; this.streak = 0; this.steps = 0; this.ups = 0; this.undone = 0; this.said = false;
        this.first = 0;                                 // how long the first threat took to answer (s)
        this.ceiling = LEVELS;                          // the level reached at most (some hardware cannot hold 30 at any)
        this.log = [];                                  // [t, level, why] (the test and the report read it)
        this.wait = HOLD;
        this.boost = 1;                                 // the share the picture is drawn larger by, from spare speed (set by the game; 1: none)
    }

    // The screen's refresh in ms (from render/pacing.js): the late limit follows it.
    setPeriod(ms) { if (ms > 3 && ms < 40) { this.period = ms; this.late = 1000 / FLOOR_FPS + ms * 0.5; } }

    // The level restored from a save (settings.device.floor): applied by the caller.
    load(f) {
        if (!f || typeof f !== 'object') return false;
        const lvl = Math.max(0, Math.min(LEVELS, Number(f.level) | 0));
        this.level = lvl; knobsAt(lvl, this.knobs);
        if (Array.isArray(f.fails)) for (let i = 0; i < Math.min(f.fails.length, this.fails.length); i++) this.fails[i] = Math.max(0, Math.min(8, f.fails[i] | 0));
        this.wait = Math.max(HOLD, Math.min(HOLD_MAX, Number(f.wait) || HOLD));
        this.sinceUp = 1e9; this.quiet = 0;
        return lvl > 0;
    }
    save() { return { level: this.level, fails: Array.from(this.fails), wait: this.wait }; }

    // Forget the frames (play starts, a screen has been open): the clock goes on.
    reset() { this.n = 0; this.at = 0; this.sinceEval = 0; this.settleUntil = this.t + SETTLE; this.busyN = 0; }

    // One frame: its length in ms (what the screen showed it for) and the main thread's own time.
    // No allocation; the look runs twice a second.
    push(ms, busyMs = 0) {
        if (!(ms > 0) || ms > 5000) { return; }
        const s = ms / 1000;
        this.t += s; this.sinceStep += s; this.sinceUp += s; this.sinceEval += ms;
        this.ring[this.at] = ms; this.age[this.at] = this.t; this.at = (this.at + 1) & 1023; if (this.n < 1024) this.n++;
        this.busyRing[this.busyAt] = busyMs; this.busyAt = (this.busyAt + 1) & 255; if (this.busyN < 256) this.busyN++;
        // the long window (the number the frame counter shows): the last ~10 s
        this.longRing[this.longAt] = ms; this.longAt = (this.longAt + 1) & 1023; if (this.longN < 1024) this.longN++;
        if (this.sinceEval >= EVAL) { this.sinceEval = 0; this.look(); }
    }

    // How many frames of the last `secs` seconds were over `limit` ms, and the K-th worst of them.
    count(secs, limit) {
        let late = 0, frames = 0;
        const from = this.t - secs;
        for (let k = 1, i = (this.at - 1) & 1023; k <= this.n; k++, i = (i - 1) & 1023) {
            if (this.age[i] < from) break;
            frames++;
            if (this.ring[i] > limit) late++;
        }
        this.frames = frames;
        return late;
    }

    // the K-th longest frame of the window (K from its size): what the steps' size follows
    worst(secs, k) {
        let a = 0, b = 0, c = 0;        // the three longest, a >= b >= c
        const from = this.t - secs;
        for (let j = 1, i = (this.at - 1) & 1023; j <= this.n; j++, i = (i - 1) & 1023) {
            if (this.age[i] < from) break;
            const v = this.ring[i];
            if (v > a) { c = b; b = a; a = v; } else if (v > b) { c = b; b = v; } else if (v > c) c = v;
        }
        return k >= 3 ? c : k === 2 ? b : a;
    }

    // The 1 % low over the last ~10 s, in frames a second: the frame time that 1 % of the frames
    // exceeded (so one slow frame in a hundred does not show, two do). Sorts twice a second only.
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

    busy95() {
        const n = this.busyN;
        if (n < 20) return -1;
        const tmp = this._tb || (this._tb = new Float32Array(256));
        for (let k = 0; k < n; k++) tmp[k] = this.busyRing[k];
        const a = tmp.subarray(0, n);
        a.sort();
        return a[Math.floor(n * 0.95)];
    }

    look() {
        this.low = this.oneLow();
        if (this.t < this.settleUntil) return;
        let late = this.count(WINDOW, this.late), frames = this.frames, win = WINDOW;
        if (frames < 2) return;                         // (two frames at least: on a device at 2 a second that is all a window holds)
        let K = Math.max(2, Math.round(frames * 0.01));
        // the slower look: over the last LONG seconds more than 1 % of the frames late is the 1 % low itself under 30
        if (late < K) {
            const l2 = this.count(LONG, this.late), f2 = this.frames;
            if (f2 >= 60 && l2 >= Math.max(3, Math.floor(f2 * 0.01) + 1)) { late = l2; frames = f2; K = Math.max(3, Math.floor(f2 * 0.01) + 1); win = LONG; }
        }
        this.threat = late;
        if (late >= K && this.boost > 1.001 && this.hooks.dropBoost) {
            // the picture is drawn larger than the settings say, from spare speed (game.js boostStep): that goes first,
            // before any step of the ladder, and the frames before it are forgotten as after a step
            this.quiet = 0;
            this.hooks.dropBoost(late);
            this.boost = 1;
            this.settleUntil = this.t + SETTLE; this.n = 0; this.at = 0; this.sinceEval = 0;
            if (this.log.length < 200) this.log.push([Math.round(this.t * 10) / 10, this.level, 'boost off']);
            return;
        }
        if (late >= K) {
            this.quiet = 0;
            if (this.sinceStep < STEP_GAP && this.level > 0) return;
            if (this.level >= this.ceiling) return;
            const w = this.worst(win, K);
            const over = w / this.late;
            // a try that failed: this step goes into the memory, the wait before it gets longer
            const failed = this.upAt > 0 && this.sinceUp < FAIL;
            if (failed) {
                const f = this.upAt;
                if (this.failAt.length < 64) this.failAt.push(Math.round(this.t * 10) / 10);
                if (this.fails[f] < 8) this.fails[f]++;
                this.wait = Math.min(HOLD_MAX, Math.max(this.wait, HOLD * 2 ** this.fails[f]));
                this.undone++;
            }
            // how many steps at once: as many as the estimated factors need for the slow frames to fit
            // (with a tenth to spare), at most four
            // (a few very slow frames among good ones are spikes, which lower the picture one step at a time;
            // steps that follow each other within seconds mean the estimate was short: one more each time;
            // a try that failed goes back exactly one step)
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
        // not threatened: time counts towards a step up
        this.quiet += EVAL / 1000;
        if (this.level > 0 && this.quiet >= this.waitFor(this.level) && this.sinceUp >= HOLD_MIN && this.sinceStep >= HOLD_MIN) {
            const b = this.busy95();
            // the main thread's side must have room for a dearer frame (the chip's side is the try)
            if (b >= 0 && b > (1000 / FLOOR_FPS) * 0.6) { this.quiet = this.waitFor(this.level) * 0.5; return; }
            this.up();
        }
    }

    // the wait before the step into `level` - 1 is taken back: the level's own failures count
    waitFor(level) { return Math.max(HOLD, HOLD * 2 ** this.fails[level]); }

    down(n, why) {
        const to = Math.min(this.ceiling, this.level + n);
        if (to === this.level) return;
        this.set(to, why);
        this.steps++;
        this.upAt = 0;
    }

    up() {
        const to = this.level - 1;
        this.sinceUp = 0;
        this.quiet = 0;
        this.set(to, 'room');
        this.ups++;
        this.upAt = to + 1;         // the step that was taken back: if it fails, this is the one remembered
    }

    set(level, why) {
        this.level = level;
        knobsAt(level, this.knobs);
        this.sinceStep = 0;
        this.settleUntil = this.t + SETTLE;
        this.n = 0; this.at = 0;                        // (the frames before the step are not the new picture's)
        this.sinceEval = 0;
        if (this.log.length < 200) this.log.push([Math.round(this.t * 10) / 10, level, why]);
        if (this.hooks.apply) this.hooks.apply(level, this.knobs, why);
    }
}
