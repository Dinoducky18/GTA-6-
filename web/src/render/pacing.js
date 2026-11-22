// The frame-rate limit (Settings, Frame rate: 30, 45, 60 or no limit), and an even pace.
//
// The browser calls the game once per refresh of the screen (requestAnimationFrame). With a
// limit the game draws only on some refreshes, chosen against a schedule of ideal frame
// times 1000 / cap apart: a refresh draws when it is within half a refresh of the next
// ideal time, and the schedule moves on by exactly one interval (not to "now"), so the
// frames keep their phase. When the limit divides the screen's rate (30 or 60 on 60 Hz, 60
// on 120 Hz, 45 on 90 Hz) every interval is the same number of refreshes: perfectly even.
// When it does not, a whole number of refreshes within a quarter of the limit is taken
// (60 on 144 Hz: every 2nd refresh, 72 a second, evenly); failing that (45 on 60 Hz) the
// pattern is the closest the screen can show (2-1-1 refreshes: 30 or 60 is smoother there).
// After a stall (a long frame, a hidden tab) the schedule restarts from now instead of
// trying to catch up with a burst of frames.
//
// The screen's refresh interval is measured: the shortest interval of the last 90 calls.
// game.frame() asks tick() first and does nothing on a refresh it is not due.

export class Pacing {
    constructor() {
        this.ring = new Float32Array(90);
        this.at = 0; this.filled = 0;
        this.period = 16.7;         // one refresh of the screen, ms
        this.last = 0;
        this.next = 0;              // the ideal time of the next frame drawn (ms, rAF clock)
        this.every = 1;             // refreshes per frame drawn, on average
        this.count = 0;
    }

    get refreshHz() { return 1000 / this.period; }

    // now: this refresh's timestamp; cap: frames a second (0 or less: no limit).
    tick(now, cap) {
        const d = now - this.last;
        this.last = now;
        if (d > 3 && d < 120) {
            this.ring[this.at] = d; this.at = (this.at + 1) % this.ring.length; this.filled = Math.min(this.ring.length, this.filled + 1);
            if (this.at % 15 === 0 && this.filled >= 15) {
                let m = 1e9;
                for (let i = 0; i < this.filled; i++) if (this.ring[i] < m) m = this.ring[i];
                this.period = m;
            }
        }
        // no limit, or a limit at or above what the screen shows: every refresh
        if (!(cap > 0) || 1000 / cap <= this.period * 1.04) { this.every = 1; this.next = now; return true; }
        // a whole number of refreshes per frame when one comes within a quarter of the
        // limit (60 on 144 Hz: every 2nd refresh, 72 a second, evenly; 45 on 120 Hz: every
        // 3rd, 40 a second); otherwise the schedule below (45 on 60 Hz)
        const n = Math.max(1, Math.round(1000 / cap / this.period));
        if (Math.abs(1000 / (n * this.period) - cap) <= cap * 0.25) {
            // counted in refreshes (a clock would drift against the screen's own)
            this.every = n; this.next = now;
            if (++this.count >= n || d > this.period * (n + 0.5)) { this.count = 0; return true; }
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
