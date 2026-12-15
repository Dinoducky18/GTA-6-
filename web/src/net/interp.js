// Round 30 (multiplayer): smoothing another player's movement. Round 31: made smoother and steadier on a bad line.
//
// Each player's game sends its state 10 to 15 times a second, stamped with its own clock (t, ms). Here a short list
// of those states is kept for each other player (or shared traffic car), and it is shown a little in the past (the
// playout delay), slid smoothly between the states either side of that moment. Round 31 adds:
//
//   jitter buffer     the delay is no longer fixed at 110 ms: it follows the line. It is about one update interval plus
//                     three times the measured jitter (how unevenly states arrive, as RFC 3550 measures it), more when
//                     states are being lost, between MIN_DELAY and MAX_DELAY. It grows quickly (a bad patch) and shrinks
//                     slowly (so the picture never jumps forward), and the show runs at most 5 % fast or 15 % slow while
//                     it changes, which nobody notices
//   curves            between two states the path is a curve through the states before and after (Catmull-Rom with the
//                     real time between them), not a straight line: a car in a bend follows the bend, not the chord
//   carrying on       when the next state is late, the player carries on the way they were going (dead reckoning, up to
//                     EXTRAPOLATE ms), then holds still
//   gentle correction when a late state then arrives and the carried-on guess was off, the difference is not shown as a
//                     jump: it is kept as an offset that fades away in about a tenth of a second (SMOOTH_MS). A jump of
//                     more than TELEPORT_M (a respawn, a taxi ride across town) is shown at once
//   teleports         a state with the 'moved' flag (FLAG_MOVED, 128) is never slid towards: it is shown as it is
//
// The two games' clocks are never compared directly: the offset between the sender's clock and ours is the
// smallest (arrival - t) seen, which follows the fastest path through the network, raised slowly if the delay grows.
// Nothing here allocates per frame: sample() writes into the object it is given.

export const DELAY = 110;              // ms behind the newest state to begin with (r30's fixed delay)
export const MIN_DELAY = 60, MAX_DELAY = 450;
export const EXTRAPOLATE = 350;        // ms carried on past the newest state
export const SMOOTH_MS = 120;          // a correction fades over about this long
export const TELEPORT_M = 12;          // a correction bigger than this is shown at once
export const FLAG_MOVED = 128;         // (state flags) placed somewhere new: do not slide
const KEEP = 24;

const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export function stateOf(m) {
    const s = { t: m[2], mode: m[3], x: 0, y: 0, z: 0, yaw: 0, qx: 0, qy: 0, qz: 0, qw: 1, speed: 0, vy: 0, steer: 0, flags: 0, damage: 0, driver: -1 };
    if (m[3] === 0) { s.x = m[4]; s.y = m[5]; s.z = m[6]; s.yaw = m[7]; s.speed = m[8]; s.vy = m[9]; s.flags = m[10]; }
    else if (m[3] === 1) { s.x = m[4]; s.y = m[5]; s.z = m[6]; s.qx = m[7]; s.qy = m[8]; s.qz = m[9]; s.qw = m[10]; s.speed = m[11]; s.steer = m[12]; s.flags = m[13]; s.damage = m[14]; const n = Math.hypot(s.qx, s.qy, s.qz, s.qw) || 1; s.qx /= n; s.qy /= n; s.qz /= n; s.qw /= n; s.yaw = Math.atan2(2 * (s.qw * s.qy + s.qx * s.qz), 1 - 2 * (s.qy * s.qy + s.qx * s.qx)); }
    else if (m[3] === 2) s.driver = m[4];
    // (round 31: shared traffic) ['s', id, t, 3, x, z, yaw, speed, flags]
    else if (m[3] === 3) { s.x = m[4]; s.z = m[5]; s.yaw = m[6]; s.speed = m[7]; s.flags = m[8]; }
    return s;
}

export class Track {
    constructor(o = {}) {
        this.list = [];
        this.off = null;          // our clock minus theirs (ms), by the fastest arrival
        this.lastArrival = 0;
        // (round 31) the jitter buffer
        this.delay = o.delay || DELAY;
        this.legacy = !!o.legacy; // (measuring: round 30's way exactly: a fixed delay, straight lines, no gentle corrections)
        this.fixed = !!o.fixed || this.legacy;
        this.iv = 0;              // the sender's interval between states (ms), smoothed
        this.jitter = 0;          // RFC 3550 interarrival jitter (ms)
        this.gaps = 0;            // states missing (smoothed share: 0..1)
        this.lastShow = 0;        // our time at the last sample()
        this.play = undefined;    // our time minus the sender's time being shown (ms): the clock offset plus the delay
        // (round 31) the correction offset, and what was shown last
        this.ex = 0; this.ey = 0; this.ez = 0; this.eyaw = 0;
        this.vx = 0; this.vy = 0; this.vz = 0; this.gvx = 0; this.gvy = 0; this.gvz = 0; this.prt = 0;
        this.px = 0; this.py = 0; this.pz = 0; this.pyaw = 0; this.pmode = -1; this.wasExtra = false; this.newest = -Infinity; this.shown = false;
        this.floor = 0;           // (round 31, the watchdogs) a smallest delay set while updates are thin or jumpy
        this.stats = { states: 0, late: 0, corrections: 0, teleports: 0, maxCorr: 0 };
    }

    // A state as it arrives (now: our performance.now()). Old or repeated states are dropped.
    push(m, now) {
        const s = m.length !== undefined ? stateOf(m) : m, L = this.list;
        if (L.length && s.t <= L[L.length - 1].t) { this.stats.late++; return false; }
        const off = now - s.t;
        if (this.off === null || off < this.off) this.off = off; else this.off += (off - this.off) * 0.02;
        if (L.length) {
            const prev = L[L.length - 1], dt = s.t - prev.t;
            // the sender's interval: the typical gap, not stretched by a lost state
            if (dt > 0) {
                if (!this.iv) this.iv = dt;
                const missed = this.iv > 0 ? Math.max(0, Math.round(dt / this.iv) - 1) : 0;
                if (missed === 0) this.iv += (dt - this.iv) * 0.1;
                this.gaps += ((missed > 0 ? Math.min(1, missed / (missed + 1)) : 0) - this.gaps) * 0.05;
                // RFC 3550: how much the arrival gap differs from the sending gap
                const D = (now - this.lastArrival) - dt;
                this.jitter += (Math.abs(D) - this.jitter) / 16;
            }
        }
        s.arr = now;
        L.push(s);
        if (L.length > KEEP) L.shift();
        this.lastArrival = now;
        this.stats.states++;
        return true;
    }

    // The delay the line needs now (ms)
    target() {
        const iv = this.iv || 66;
        return Math.max(MIN_DELAY, this.floor || 0, Math.min(MAX_DELAY, iv * 1.15 + 3 * this.jitter + 12 + (this.gaps > 0.02 ? iv * Math.min(2, this.gaps * 25) : 0)));
    }

    // Where the player is to be drawn at our time `now`: fills `out` (the shape of stateOf, plus stale: ms since the
    // newest state arrived, and extra: ms carried on past the newest state). Returns false when nothing has come yet.
    sample(now, out, delay) {
        const L = this.list;
        if (!L.length) return false;
        const step = this.lastShow ? Math.min(250, Math.max(0, now - this.lastShow)) : 0;
        this.lastShow = now;
        let rt;
        if (delay !== undefined) rt = now - this.off - delay;
        else if (this.fixed) rt = now - this.off - this.delay;
        else {
            // The playout offset (our time minus the sender's time shown) moves towards the clock offset plus the delay
            // the line needs: quickly when it must grow (shown time runs at 0.85), slowly when it may shrink (1.05). A
            // change of the clock offset itself goes through the same gentle path, so the picture never stalls or jumps.
            const want = this.off + this.target();
            if (this.play === undefined || Math.abs(want - this.play) > 1500) this.play = want;
            else { const d = want - this.play; this.play += d > 0 ? Math.min(d, step * 0.15) : Math.max(d, -step * 0.05); }
            this.delay = this.play - this.off;
            rt = now - this.play;
        }
        out.stale = now - this.lastArrival;
        out.extra = 0;
        const newestT = L[L.length - 1].t, fresh = newestT !== this.newest;
        this.newest = newestT;
        if (rt < L[0].t) copy(out, L[0]);
        else {
            let i = L.length - 1;
            while (i > 0 && L[i].t > rt) i--;
            const a = L[i], b = L[i + 1] || null;
            if (b && a.mode === b.mode && a.mode !== 2 && !(b.flags & FLAG_MOVED)) {
                const k = (rt - a.t) / Math.max(1, b.t - a.t);
                blend(out, a, b, k);
                { const T = Math.max(1, b.t - a.t); this.vx = (b.x - a.x) / T; this.vy = (b.y - a.y) / T; this.vz = (b.z - a.z) / T; }
                // the curve through the states before and after (positions only; the turn stays a straight blend)
                const p = L[i - 1], q = L[i + 2];
                if (!this.legacy) curve(out, p && p.mode === a.mode && !(a.flags & FLAG_MOVED) ? p : null, a, b, q && q.mode === b.mode && !(q.flags & FLAG_MOVED) ? q : null, k);
            } else if (b) copy(out, rt - a.t < b.t - rt || (b.flags & FLAG_MOVED && rt < b.t) ? a : b);
            else {
                // past the newest state: carry on along the last movement, for a while
                const last = a, prev = i > 0 ? L[i - 1] : null;
                copy(out, last);
                this.vx = this.vy = this.vz = 0;
                const ahead = Math.min(EXTRAPOLATE, rt - last.t);
                out.extra = ahead;
                if (prev && prev.mode === last.mode && last.mode !== 2 && ahead > 0 && !(last.flags & FLAG_MOVED)) {
                    const dt = Math.max(1, last.t - prev.t);
                    if (dt < 400) {
                        const k = ahead / dt;
                        this.vx = (last.x - prev.x) / dt; this.vy = (last.y - prev.y) / dt; this.vz = (last.z - prev.z) / dt;
                        if (ahead >= EXTRAPOLATE) this.vx = this.vy = this.vz = 0;
                        out.x = last.x + (last.x - prev.x) * k; out.y = last.y + (last.y - prev.y) * k; out.z = last.z + (last.z - prev.z) * k;
                        if (last.mode === 0 || last.mode === 3) out.yaw = last.yaw + wrap(last.yaw - prev.yaw) * Math.min(k, 1);
                    }
                }
            }
        }
        this.correct(out, fresh, step, rt);
        return true;
    }

    // (round 31) the gentle correction: when news arrives after a stretch of carrying on, the jump between the guess and
    // the truth becomes an offset that fades, instead of a snap
    correct(out, fresh, step, rt) {
        if (this.fixed) return;
        const teleport = out.flags & FLAG_MOVED;
        if (this.shown && this.pmode === out.mode && out.mode !== 2 && !teleport) {
            if (fresh && this.wasExtra) {
                // where the guess would have gone this frame (what was shown, moved on at the guessed speed), against the news
                const drt = rt - this.prt;
                const dx = this.px + this.gvx * drt - out.x, dy = this.py + this.gvy * drt - out.y, dz = this.pz + this.gvz * drt - out.z, d = Math.hypot(dx, dz);
                if (d < TELEPORT_M) {
                    this.ex = dx; this.ey = dy; this.ez = dz; this.eyaw = wrap(this.pyaw - out.yaw);
                    this.stats.corrections++; if (d > this.stats.maxCorr) this.stats.maxCorr = d;
                } else { this.ex = this.ey = this.ez = this.eyaw = 0; this.stats.teleports++; }
            }
        } else { this.ex = this.ey = this.ez = this.eyaw = 0; }
        if (this.ex || this.ez || this.ey || this.eyaw) {
            const k = Math.exp(-step / SMOOTH_MS);
            this.ex *= k; this.ey *= k; this.ez *= k; this.eyaw *= k;
            if (Math.abs(this.ex) + Math.abs(this.ey) + Math.abs(this.ez) < 0.002) this.ex = this.ey = this.ez = 0;
            out.x += this.ex; out.y += this.ey; out.z += this.ez;
            if (out.mode === 0 || out.mode === 3) out.yaw = wrap(out.yaw + this.eyaw);
        }
        // (a car's turn as a quaternion: the yaw part of the correction is left to the curve; position is what shows)
        this.px = out.x; this.py = out.y; this.pz = out.z; this.pyaw = out.yaw; this.pmode = out.mode;
        this.wasExtra = out.extra > 0; this.shown = true;
        this.prt = rt; this.gvx = this.vx; this.gvy = this.vy; this.gvz = this.vz;
    }
}

function copy(o, s) {
    o.t = s.t; o.mode = s.mode; o.x = s.x; o.y = s.y; o.z = s.z; o.yaw = s.yaw; o.qx = s.qx; o.qy = s.qy; o.qz = s.qz; o.qw = s.qw;
    o.speed = s.speed; o.vy = s.vy; o.steer = s.steer; o.flags = s.flags; o.damage = s.damage; o.driver = s.driver;
}
function blend(o, a, b, k) {
    copy(o, k < 0.5 ? a : b);      // (the flags and the mode from the nearer one)
    o.x = a.x + (b.x - a.x) * k; o.y = a.y + (b.y - a.y) * k; o.z = a.z + (b.z - a.z) * k;
    o.yaw = a.yaw + wrap(b.yaw - a.yaw) * k;
    o.speed = a.speed + (b.speed - a.speed) * k; o.steer = a.steer + (b.steer - a.steer) * k; o.vy = a.vy + (b.vy - a.vy) * k;
    if (a.mode === 1) {
        // the shorter way round between the two turns (normalised linear blend: close enough at 10+ states a second)
        const d = a.qx * b.qx + a.qy * b.qy + a.qz * b.qz + a.qw * b.qw, sg = d < 0 ? -1 : 1;
        let x = a.qx + (b.qx * sg - a.qx) * k, y = a.qy + (b.qy * sg - a.qy) * k, z = a.qz + (b.qz * sg - a.qz) * k, w = a.qw + (b.qw * sg - a.qw) * k;
        const n = Math.hypot(x, y, z, w) || 1;
        o.qx = x / n; o.qy = y / n; o.qz = z / n; o.qw = w / n;
    }
}
// Cubic Hermite between a and b, with the tangents of the neighbours (Catmull-Rom with uneven times). Without a
// neighbour the tangent is the straight line a-b, so two states alone give the straight blend.
function curve(o, p, a, b, q, k) {
    const T = Math.max(1, b.t - a.t);
    const h00 = 2 * k * k * k - 3 * k * k + 1, h10 = k * k * k - 2 * k * k + k, h01 = -2 * k * k * k + 3 * k * k, h11 = k * k * k - k * k;
    for (const c of AX) {
        const sab = (b[c] - a[c]) / T;
        const ma = p ? (b[c] - p[c]) / Math.max(1, b.t - p.t) : sab;
        const mb = q ? (q[c] - a[c]) / Math.max(1, q.t - a.t) : sab;
        o[c] = h00 * a[c] + h10 * T * ma + h01 * b[c] + h11 * T * mb;
    }
}
const AX = ['x', 'y', 'z'];
