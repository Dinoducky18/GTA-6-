// Round 31 (sbs-r31-optimize): the frame budget. The world's building work (the city's chunks: their cells, ground,
// buildings, trees and props, world/stream.js) used to take a fixed 2.5 ms of every frame, whatever else the frame
// held. On a frame that is already heavy (a crash, a crowd, a garbage collection just before) those 2.5 ms, or one
// chunk step that runs over them, are what tips it over the frame rate's budget: a hitch. On a light frame the same
// 2.5 ms leave time unused and the city fills in more slowly than it could.
//
// This is not a fourth governor: it changes no setting and no quality. It only moves WHEN the building work happens,
// inside the budget the frame floor (core/floor.js: its 'stream' step halves the base) and the frame-rate cap give:
//
//   room   = the frame's budget (1000 / the frame-rate cap, 1000 / 60 when uncapped) x SHARE, minus the time the frame
//            has used so far, minus what usually comes after the building work (the drawing and the rest: `tail`, a
//            running average measured every frame)
//   heavy  room under MIN_ROOM: the building work waits for the next frame (at most SKIP_MAX frames running, then it
//          takes MIN_MS whatever: the city never stops filling in); the chunks right round the camera are not affected
//          (stream.js builds what must be there now outside any budget)
//   light  room over 2.5 x the base: the work may take up to BOOST x the base, always leaving 1.5 x the base of the room
//          unused. BOOST is 1 (off): measured on Mini, the extra work on light frames raised the slowest 1 % of frames in the
//          city (still inside the budget); the budget only ever takes work away from a heavy frame
//   after a hitch (a frame over HITCH x the usual), the next COOL frames take at most MIN_MS: two long frames running
//          are what a player sees as a stutter
//   a machine that is late anyway (the frame used, plus its tail, already over LATE x its budget) keeps the base: holding
//          back the city there would not bring the frame rate back, only leave the city empty for longer
//
// FB.stats counts the frames cut, skipped and boosted (the performance report and web/test/r31spread.mjs read them).
// web/test/spread.test.mjs tests the rule with no browser.

export const SPREAD = { SHARE: 0.85, MIN_ROOM: 0.4, MIN_MS: 0.6, SKIP_MAX: 2, BOOST: 1, HITCH: 2.2, COOL: 2, LATE: 1.6 };

export class FrameBudget {
    constructor() {
        this.t0 = 0; this.target = 1000 / 60; this.tail = 4; this.median = 16.7;
        this.skip = 0; this.cool = 0; this.streamEnd = 0; this.on = true;
        this.stats = { frames: 0, cut: 0, skipped: 0, boosted: 0, cooled: 0, late: 0 };
    }

    // the start of a frame: its time, the frame-rate cap (0: none) and the last frame's interval
    begin(t0, capFps, lastInterval) {
        this.t0 = t0;
        this.target = 1000 / (capFps > 0 ? capFps : 60);
        this.stats.frames++;
        if (lastInterval > 0 && lastInterval < 1000) {
            if (lastInterval > this.median * SPREAD.HITCH && lastInterval > this.target * 1.5) this.cool = SPREAD.COOL;
            this.median += (Math.min(lastInterval, this.median * 3) - this.median) * 0.05;
        }
        this.streamEnd = 0;
    }

    // the milliseconds the building work may take now (0: wait for the next frame). base: its own budget (stream.js)
    streamBudget(base, now) {
        if (!this.on || !(base > 0) || base >= 1e6) return base;
        const used = now - this.t0, budget = this.target * SPREAD.SHARE;
        if (used + this.tail > this.target * SPREAD.LATE) { this.stats.late++; return base; }
        if (this.cool > 0) { this.cool--; this.stats.cooled++; return Math.min(base, SPREAD.MIN_MS); }
        const room = budget - used - this.tail;
        if (room < SPREAD.MIN_ROOM) {
            if (this.skip < SPREAD.SKIP_MAX) { this.skip++; this.stats.skipped++; return 0; }
            this.skip = 0; this.stats.cut++; return Math.min(base, SPREAD.MIN_MS);
        }
        this.skip = 0;
        if (room < base) { this.stats.cut++; return Math.max(SPREAD.MIN_MS, room); }
        if (SPREAD.BOOST > 1 && room > base * 2.5) { this.stats.boosted++; return Math.min(room - base * 1.5, base * SPREAD.BOOST); }
        return base;
    }

    // the building work is over (its end time); end(now): the frame is over, what came after it is the tail
    streamDone(now) { this.streamEnd = now; }
    end(now) {
        if (!this.streamEnd) return;
        const t = now - this.streamEnd;
        if (t >= 0 && t < 500) this.tail += (t - this.tail) * (t > this.tail ? 0.3 : 0.08);      // (up fast, down slowly)
    }
}

export const FB = new FrameBudget();
