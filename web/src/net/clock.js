// Round 31 (multiplayer): one clock for the whole session, and how good the line to the host is.
//
// A joiner's game asks the host's game the time twice a second on the fast channel (['P', seq, ourTime, ...]); the host
// answers at once with its own time (['Q', seq, ourTime, hostTime]). With the round trip (rtt) measured, the host's
// clock is the answer plus half the round trip. The answers with the shortest round trips are the most exact (the
// least queueing on the way), so the offset is taken from the quickest of the last few (as NTP does) and eased in, so
// it never jumps. Used for: the time of day (the same on every screen), the race countdown (GO at the same moment),
// and the host's checks of a race (lag compensation, net/lagcomp.js).
//
// It also counts the pings that never came back (the loss on the fast channel, both ways) and how much the round trip
// varies (jitter), for the connection-quality bars (net/quality.js).

const KEEP = 8;              // the last answers looked at for the quickest
const WINDOW = 30;           // pings counted for the loss
const LOST_MS = 2500;        // a ping not answered by then is lost

export class Clock {
    constructor() {
        this.seq = 0;
        this.sent = new Map();       // seq -> our time sent
        this.samples = [];           // { rtt, off }
        this.offset = 0;             // host time minus ours (ms)
        this.rtt = 0;                // smoothed round trip (ms)
        this.jitter = 0;             // how much the round trip varies (ms)
        this.ok = false;             // an answer has come
        this.win = [];               // 1 answered, 0 lost (the last WINDOW)
        this.lastRtt = 0;
    }

    // A ping to send now: its number
    ping(now) {
        for (const [k, t] of this.sent) if (now - t > LOST_MS) { this.sent.delete(k); this.mark(0); }
        this.seq = (this.seq + 1) % 65536;
        this.sent.set(this.seq, now);
        return this.seq;
    }
    mark(v) { this.win.push(v); if (this.win.length > WINDOW) this.win.shift(); }

    // An answer: true when it was one of ours
    pong(seq, hostT, now) {
        const t0 = this.sent.get(seq);
        if (t0 === undefined) return false;
        this.sent.delete(seq);
        this.mark(1);
        const rtt = Math.max(0, now - t0), off = hostT + rtt / 2 - now;
        this.samples.push({ rtt, off });
        if (this.samples.length > KEEP) this.samples.shift();
        let best = this.samples[0];
        for (const s of this.samples) if (s.rtt < best.rtt) best = s;
        if (!this.ok) { this.offset = best.off; this.rtt = rtt; this.ok = true; }
        else {
            // eased in; a large difference (the host's clock jumped: a new host) at once
            const d = best.off - this.offset;
            this.offset += Math.abs(d) > 2000 ? d : d * 0.25;
            this.rtt += (rtt - this.rtt) * 0.2;
        }
        if (this.lastRtt) this.jitter += (Math.abs(rtt - this.lastRtt) - this.jitter) / 8;
        this.lastRtt = rtt;
        return true;
    }

    // The host's clock at our time `now`
    hostNow(now) { return now + this.offset; }
    // The share of pings lost lately (0..1)
    get loss() { if (this.win.length < 4) return 0; let n = 0; for (const v of this.win) if (!v) n++; return n / this.win.length; }
}
