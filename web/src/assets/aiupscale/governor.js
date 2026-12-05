// AI texture enhancement, the governor (round 22): decides, once every frame of the game, whether the background
// work may do anything in that frame, and how much. No browser in this file (web/test/aigovernor.test.mjs drives it
// with a made-up game).
//
// The rules, in the order they are asked:
//   hidden                 the window is not on screen: nothing
//   title screen, paused   yes: a slice of at most SLICE_MS a frame ("idle": the heavy one-off steps, such as
//                          building the engine, are done only here)
//   moving                 faster than walking pace (WALK m/s), on foot or in any vehicle: never. And not for HOLD
//                          seconds after: the world is still streaming in behind a car that has just stopped
//   room                   otherwise the frame must have room. What a frame costs is the larger of the main thread's
//                          time and the graphics chip's time, and the WORST of the last 64 frames counts (one to two
//                          seconds: a game that was busy a moment ago may be busy again); the slice is what is left of
//                          the frame's budget after that and a margin, at most SLICE_MS, and nothing if less than
//                          MIN_MS is left
//   late frames            a frame that came late (on screen for longer than its budget), or whose own cost and the
//                          piece it carried came to more than its budget, stops the work for COOL seconds and halves
//                          the slice; the slice grows back slowly
//
// A slice is a promise about time, not a measure of it: the worker (aiupscale/worker.js) cuts its work into pieces it
// has measured to fit, does at most one piece for each grant, and reports how long every piece took; those reports come
// back here (slice()) and are kept for the progress line, the support report and the tests.

export const SLICE_MS = 4;          // the most work one frame may carry
export const MIN_MS = 1;            // less room than this: nothing
export const WALK = 2.2;            // m/s: walking pace
export const HOLD = 1.5;            // s after moving fast before work may start again
export const COOL = 3;              // s without work after a late frame
export const MARGIN = 1.5;          // ms kept free in every frame
export const LATE = 1.25;           // a frame on screen for longer than this share of its budget (and 2 ms) is late

const WHY = {
    idle: 'working: the game is on the title screen or paused',
    room: 'working: you are standing or walking and the frames have time to spare',
    hidden: 'waiting: the game window is not on screen',
    moving: 'waiting: you are moving faster than walking pace',
    settle: 'waiting: you have only just stopped',
    late: 'waiting: a frame came late',
    noroom: 'waiting: the frames have no time to spare',
    off: 'not running',
};

export class AiGovernor {
    constructor() {
        this.busy = new Float32Array(64); this.gpu = new Float32Array(64); this.at = 0; this.n = 0; this.gAt = 0; this.gN = 0;
        this.t = 0; this.calm = HOLD; this.cool = 0; this.slice = SLICE_MS; this.grown = 0;
        this.grant = 0; this.kind = ''; this.code = 'off'; this.granted = false;
        // what happened (the tests and the support report)
        this.frames = 0; this.grants = 0; this.idleGrants = 0; this.roomGrants = 0; this.msGranted = 0;
        this.refusedMoving = 0; this.refusedRoom = 0; this.refusedLate = 0; this.lateAfterGrant = 0;
        this.slices = 0; this.sliceMs = 0; this.sliceMax = 0; this.sliceOver = 0; this.lastSlices = new Float32Array(64); this.sAt = 0;
    }

    // the largest of the last n values of a ring of 64
    worst(ring, n) { let m = 0; for (let i = 0; i < n; i++) if (ring[i] > m) m = ring[i]; return m; }

    // One frame of the game. state: the game's ('title', 'paused', 'playing', a shop ...); speed: how fast the player
    // moves, m/s; intervalMs: this frame's time on the clock; busyMs: the main thread's work in it; gpuMs: the graphics
    // chip's time for a frame where it is known (-1: not); budgetMs: what a frame may take (1000 / the frame-rate goal);
    // hidden: the window is not on screen. Returns the milliseconds of work this frame may carry (0: none); this.kind
    // says of which sort ('idle' or 'room'), this.code and words() why.
    frame(state, speed, intervalMs, busyMs, gpuMs, budgetMs, hidden) {
        const dt = intervalMs > 0 && intervalMs < 1000 ? intervalMs / 1000 : 0.016;
        this.t += dt; this.frames++;
        if (this.cool > 0) this.cool -= dt;
        this.busy[this.at] = busyMs > 0 ? busyMs : 0; this.at = (this.at + 1) & 63; if (this.n < 64) this.n++;
        if (gpuMs >= 0) { this.gpu[this.gAt] = gpuMs; this.gAt = (this.gAt + 1) & 63; if (this.gN < 64) this.gN++; }
        const late = intervalMs > budgetMs * LATE && intervalMs > budgetMs + 2;
        // (a late frame right after work was allowed, or a frame that with its piece came to more than its budget:
        // whatever the cause, the work stands back)
        if (this.granted && (late || Math.max(busyMs, gpuMs) + this.grant > budgetMs)) { this.lateAfterGrant++; this.cool = COOL; this.slice = Math.max(MIN_MS, this.slice / 2); this.grown = 0; }
        else if (this.slice < SLICE_MS && (this.grown += dt) > 5) { this.grown = 0; this.slice = Math.min(SLICE_MS, this.slice + 0.5); }
        this.granted = false; this.grant = 0; this.kind = '';
        if (hidden) { this.code = 'hidden'; return 0; }
        if (state === 'title' || state === 'paused') {
            this.calm = HOLD;
            return this.give(SLICE_MS, 'idle');
        }
        if (state === 'loading' || state === 'boot') { this.code = 'off'; return 0; }
        if (speed > WALK) { this.calm = 0; this.code = 'moving'; this.refusedMoving++; return 0; }
        if (this.calm < HOLD) { this.calm += dt; this.code = 'settle'; this.refusedMoving++; return 0; }
        if (late) { this.cool = Math.max(this.cool, COOL); }
        if (this.cool > 0) { this.code = 'late'; this.refusedLate++; return 0; }
        if (this.n < 16) { this.code = 'noroom'; this.refusedRoom++; return 0; }       // (not enough frames seen yet to tell)
        const cost = Math.max(this.worst(this.busy, this.n), this.worst(this.gpu, this.gN));
        const room = budgetMs - cost - MARGIN;
        if (room < MIN_MS) { this.code = 'noroom'; this.refusedRoom++; return 0; }
        return this.give(Math.min(this.slice, room), 'room');
    }
    give(ms, kind) {
        this.grant = ms; this.kind = kind; this.code = kind; this.granted = true;
        this.grants++; this.msGranted += ms;
        if (kind === 'idle') this.idleGrants++; else this.roomGrants++;
        return ms;
    }
    // may heavy one-off work (building the engine) be done right now?
    get idle() { return this.kind === 'idle'; }
    words() { return WHY[this.code] || WHY.off; }

    // A piece of work the worker did for a grant: how long it took, and on what ('gpu': the graphics chip, which the
    // game's frames share; 'npu' and 'cpu': not shared with the frame).
    sliceDone(ms, device) {
        this.slices++; this.sliceMs += ms;
        if (device === 'gpu' || device === 'main') { if (ms > this.sliceMax) this.sliceMax = ms; if (ms > SLICE_MS) this.sliceOver++; }
        this.lastSlices[this.sAt] = ms; this.sAt = (this.sAt + 1) & 63;
    }

    report() {
        return {
            frames: this.frames, grants: this.grants, idleGrants: this.idleGrants, roomGrants: this.roomGrants, msGranted: +this.msGranted.toFixed(1),
            refusedMoving: this.refusedMoving, refusedRoom: this.refusedRoom, refusedLate: this.refusedLate, lateAfterGrant: this.lateAfterGrant,
            slices: this.slices, sliceAvgMs: this.slices ? +(this.sliceMs / this.slices).toFixed(2) : 0, sliceMaxMs: +this.sliceMax.toFixed(2), sliceOver: this.sliceOver,
            slice: this.slice, state: this.code, words: this.words(),
        };
    }
}
