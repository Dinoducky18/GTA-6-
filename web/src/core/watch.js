// Round 31 (sbs-r31-optimize): the watchdogs' scheduler. Each watchdog (game/watchdog.js, game/dogs.js) has ONE job, its own
// period and its own log line; this file decides WHEN each runs so that together they never make a frame late:
//
//   staggered   each dog starts at a different point of its period, and at most MAX_PER_FRAME run in one frame, the
//               ones waiting longest first (round-robin), so their looks are spread over the frames
//   budgeted    a frame stops running dogs once BUDGET ms (Mini: BUDGET_MINI) of their time is spent; what did not run
//               waits for the next frame
//   heavy       on a frame already over HEAVY of the frame's budget, only a dog overdue by 4 periods runs (at most one)
//   idle        between frames (requestIdleCallback where the browser has it) the dogs due within half a period run in
//               the idle time instead, so most of their work is not in a frame at all
//
// Every dog: { id, job, every (s), when: 'play' | 'any', mini (false: not in the Mini edition), run(step) }. The set
// measures each dog (runs, mean and worst ms, faults) and the time per frame of all of them (stats), which the tests
// and the performance report read. No browser in this file: web/test/watchdogs.test.mjs drives it.

export const WATCH = { BUDGET: 0.3, BUDGET_MINI: 0.15, MAX_PER_FRAME: 3, HEAVY: 0.75, IDLE_MIN_MS: 1.5 };

export class WatchSet {
    constructor(opts = {}) {
        this.dogs = [];
        this.budget = opts.budget ?? WATCH.BUDGET;
        this.now = opts.now || (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
        this.mini = !!opts.mini;
        this.cursor = 0;
        this.stats = { frames: 0, ms: 0, maxFrameMs: 0, idleMs: 0, idleRuns: 0, skippedHeavy: 0, overBudget: 0 };
    }

    add(dog) {
        if (this.mini && dog.mini === false) return null;
        const n = this.dogs.length;
        dog.every = dog.every || 1;
        // (staggered: the dogs' first looks are spread over their periods)
        dog.wait = ((n * 0.618) % 1) * dog.every;
        dog.runs = 0; dog.ms = 0; dog.maxMs = 0; dog.faults = dog.faults || 0; dog.when = dog.when || 'play';
        this.dogs.push(dog);
        return dog;
    }
    get(id) { return this.dogs.find((d) => d.id === id) || null; }

    runDog(d) {
        const t0 = this.now();
        const step = d.wait;
        d.wait = 0;
        try { d.run(step); } catch (e) { d.error = String(e && e.message || e); }
        const ms = this.now() - t0;
        d.runs++; d.ms += ms; if (ms > d.maxMs) d.maxMs = ms;
        return ms;
    }

    // once a frame: dt (s) of game time, playing (the dogs of 'play' run only then), heavy (the frame is full already)
    frame(dt, playing, heavy = false) {
        const D = this.dogs, n = D.length;
        if (!n) return 0;
        for (let i = 0; i < n; i++) { const d = D[i]; if (d.when === 'any' || playing) d.wait += dt; }
        let spent = 0, ran = 0;
        for (let k = 0; k < n && ran < WATCH.MAX_PER_FRAME; k++) {
            const d = D[(this.cursor + k) % n];
            if (d.when !== 'any' && !playing) continue;
            if (d.wait < d.every) continue;
            if (heavy && d.wait < d.every * 4) { this.stats.skippedHeavy++; continue; }
            spent += this.runDog(d); ran++;
            if (heavy || spent >= this.budget) { if (spent > this.budget) this.stats.overBudget++; break; }
        }
        this.cursor = (this.cursor + Math.max(1, ran)) % n;
        this.stats.frames++; this.stats.ms += spent; if (spent > this.stats.maxFrameMs) this.stats.maxFrameMs = spent;
        return spent;
    }

    // between frames: the dogs due within half a period, while the idle time lasts
    idle(timeLeft, playing) {
        let spent = 0;
        for (const d of this.dogs) {
            if (timeLeft() < WATCH.IDLE_MIN_MS) break;
            if (d.when !== 'any' && !playing) continue;
            if (d.wait < d.every * 0.5) continue;
            spent += this.runDog(d); this.stats.idleRuns++;
        }
        this.stats.idleMs += spent;
        return spent;
    }

    // what the tests and the performance report show
    summary() {
        const s = this.stats;
        return {
            dogs: this.dogs.length, perFrameMs: s.frames ? s.ms / s.frames : 0, maxFrameMs: s.maxFrameMs, idleMs: s.idleMs, idleRuns: s.idleRuns,
            skippedHeavy: s.skippedHeavy, overBudget: s.overBudget,
            each: this.dogs.map((d) => ({ id: d.id, runs: d.runs, meanMs: d.runs ? d.ms / d.runs : 0, maxMs: d.maxMs, faults: d.faults, error: d.error || '' })),
        };
    }
}
