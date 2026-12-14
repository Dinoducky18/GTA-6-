// The frame rate (Settings, Frame rate: Automatic, 60, 45, 30 or Unlimited), at an even pace.
//
// The browser calls the game once per refresh of the screen (requestAnimationFrame). With a
// target the game draws only on some refreshes. Where a whole number of refreshes per
// frame comes within a quarter of the target, that number is taken and counted (30 or 60
// on 60 Hz, 60 on 120 Hz, 45 on 90 Hz; 60 on 144 Hz is every 2nd refresh, 72 a second; 45
// on 144 Hz every 3rd, 48 a second): every frame is on screen for the same time. Where no
// whole number fits (45 on 60 Hz) a schedule of ideal frame times 1000 / target apart is
// kept in phase and each frame is drawn on the refresh nearest its time: the closest the
// screen can show (2-1-1 refreshes), which is not even, and the settings say so.
// After a stall (a long frame, a hidden tab) the pace restarts from now instead of
// trying to catch up with a burst of frames.
//
// The screen's refresh interval is measured from the first frame of the loading screen
// on: the shortest interval of the last 90 calls, then the mean of the intervals within
// 7 % of it (one early callback does not shorten it), then the nearest common refresh
// rate when one is within 2.5 %.
// game.frame() asks tick() first and does nothing on a refresh it is not due.
//
// plan(target) says what a target comes to on this screen; ladder() lists the even rates
// the Automatic setting may choose from (core/autotune.js chooses).

const COMMON = [50, 59.94, 60, 72, 75, 85, 90, 100, 120, 144, 165, 170, 180, 200, 240, 360];
export const TARGETS = [60, 45, 30];

export class Pacing {
    constructor() {
        this.ring = new Float32Array(90);
        this.at = 0; this.filled = 0;
        this.period = 16.7;         // one refresh of the screen, ms
        this.measured = false;      // true once the screen's refresh has been measured
        this.last = 0;
        this.next = 0;              // the ideal time of the next frame drawn (ms, rAF clock)
        this.every = 1;             // refreshes per frame drawn, on average
        this.even = true;           // every frame is on screen for the same number of refreshes
        this.worst = 16.7;          // the longest an on-time frame is on screen, ms
        this.count = 0;
        this.cap = -1;
        // (round 29, the Mini edition) the cap is a floor as well as a ceiling: the most refreshes per frame that still
        // give at least the cap (30 on 60 Hz every 2nd refresh, 37.5 on 75 Hz every 2nd, 36 on 144 Hz every 4th,
        // 50 on 50 Hz every refresh), never fewer frames than asked for
        this.atLeast = false;
    }

    get refreshHz() { return 1000 / this.period; }

    measure() {
        let m = 1e9;
        for (let i = 0; i < this.filled; i++) if (this.ring[i] < m) m = this.ring[i];
        let sum = 0, n = 0;
        for (let i = 0; i < this.filled; i++) if (this.ring[i] < m * 1.07) { sum += this.ring[i]; n++; }
        let p = n ? sum / n : m;
        for (const hz of COMMON) if (Math.abs(1000 / hz - p) < p * 0.025) { p = 1000 / hz; break; }
        // (no screen refreshes under 48 times a second: an interval that long is a device that is
        // called every second refresh, not a slow screen, and is not taken for the screen's)
        if (p > 1000 / 48) return;
        this.period = p;
        this.measured = true;
    }

    // What a target of `cap` frames a second comes to on this screen:
    // { n: whole refreshes per frame (0: no whole number fits), rate: frames a second,
    //   even, worst: the longest an on-time frame stays on screen, ms }.
    plan(cap) {
        const period = this.period, hz = 1000 / period;
        if (!(cap > 0) || 1000 / cap <= period * 1.04) return { n: 1, rate: hz, even: true, worst: period };
        if (this.atLeast) { const n = Math.max(1, Math.floor(hz / cap * 1.02)); return { n, rate: hz / n, even: true, worst: n * period }; }
        const n = Math.max(1, Math.round(1000 / cap / period));
        if (Math.abs(hz / n - cap) <= cap * 0.25) return { n, rate: hz / n, even: true, worst: n * period };
        return { n: 0, rate: cap, even: false, worst: Math.ceil(1000 / cap / period) * period };
    }

    // The even rates this screen can show near 60, 45 and 30, the highest first:
    // [{ target, rate, n }]. On 60 Hz: 60 and 30. On 144 Hz: 72, 48 and 28.8.
    ladder() {
        const out = [];
        for (const target of TARGETS) {
            const p = this.plan(target);
            if (!p.even) continue;
            if (out.length && Math.abs(out[out.length - 1].rate - p.rate) < 0.5) continue;
            out.push({ target, rate: p.rate, n: p.n });
        }
        if (!out.length) out.push({ target: 60, rate: this.refreshHz, n: 1 });
        return out;
    }

    // now: this refresh's timestamp; cap: frames a second (0 or less: every refresh).
    tick(now, cap) {
        const d = now - this.last;
        this.last = now;
        if (d > 3 && d < 120) {
            this.ring[this.at] = d; this.at = (this.at + 1) % this.ring.length; this.filled = Math.min(this.ring.length, this.filled + 1);
            if (this.at % 15 === 0 && this.filled >= 15) this.measure();
        }
        const p = this.plan(cap);
        this.even = p.even; this.worst = p.worst;
        if (cap !== this.cap) { this.cap = cap; this.count = 0; this.next = now; }
        if (p.n === 1) { this.every = 1; this.next = now; return true; }
        if (p.n > 1) {
            // counted in refreshes (a clock would drift against the screen's own): the ones
            // gone by since the last call, which is more than one when the device was late
            // (a device that needs two refreshes a frame is called every second one: a
            // target of 30 on 60 Hz must then draw every time, not every other)
            this.every = p.n; this.next = now;
            this.count += d > 0 ? Math.max(1, Math.round(d / this.period)) : 1;
            if (this.count >= p.n) { this.count = 0; return true; }
            return false;
        }
        const interval = 1000 / cap;
        this.every = interval / this.period;
        if (now < this.next - this.period * 0.5) return false;
        // due: the schedule moves on by one interval; after a stall it starts again from now
        this.next = now - this.next > interval ? now + interval : this.next + interval;
        return true;
    }
}
