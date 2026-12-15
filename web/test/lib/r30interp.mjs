// A copy of round 30's net/interp.js, kept only so web/test/r31smooth.test.mjs can measure before and after.
// Round 30 (multiplayer): smoothing another player's movement.
//
// Each player's game sends its state 10 to 15 times a second, stamped with its own clock (t, ms). Here a short list
// of those states is kept for each other player, and the player is shown a little in the past (DELAY ms), slid
// smoothly between the two states either side of that moment (interpolation). When the next state is late, the
// player is carried on the way they were going for up to EXTRAPOLATE ms (prediction), then held still.
//
// The two games' clocks are never compared directly: the offset between the sender's clock and ours is the
// smallest (arrival - t) seen, which follows the fastest path through the network, raised slowly if the delay grows.
// Nothing here allocates per frame: sample() writes into the object it is given.

export const DELAY = 110;              // ms behind the newest state (a little more than one update at 10 per second)
export const EXTRAPOLATE = 350;        // ms carried on past the newest state
const KEEP = 24;

const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

function stateOf(m) {
    const s = { t: m[2], mode: m[3], x: 0, y: 0, z: 0, yaw: 0, qx: 0, qy: 0, qz: 0, qw: 1, speed: 0, vy: 0, steer: 0, flags: 0, damage: 0, driver: -1 };
    if (m[3] === 0) { s.x = m[4]; s.y = m[5]; s.z = m[6]; s.yaw = m[7]; s.speed = m[8]; s.vy = m[9]; s.flags = m[10]; }
    else if (m[3] === 1) { s.x = m[4]; s.y = m[5]; s.z = m[6]; s.qx = m[7]; s.qy = m[8]; s.qz = m[9]; s.qw = m[10]; s.speed = m[11]; s.steer = m[12]; s.flags = m[13]; s.damage = m[14]; const n = Math.hypot(s.qx, s.qy, s.qz, s.qw) || 1; s.qx /= n; s.qy /= n; s.qz /= n; s.qw /= n; s.yaw = Math.atan2(2 * (s.qw * s.qy + s.qx * s.qz), 1 - 2 * (s.qy * s.qy + s.qx * s.qx)); }
    else if (m[3] === 2) s.driver = m[4];
    return s;
}

export class Track {
    constructor() {
        this.list = [];
        this.off = null;          // our clock minus theirs (ms), by the fastest arrival
        this.lastArrival = 0;
    }

    // A state as it arrives (now: our performance.now()). Old or repeated states are dropped.
    push(m, now) {
        const s = stateOf(m), L = this.list;
        if (L.length && s.t <= L[L.length - 1].t) return false;
        const off = now - s.t;
        if (this.off === null || off < this.off) this.off = off; else this.off += (off - this.off) * 0.02;
        L.push(s);
        if (L.length > KEEP) L.shift();
        this.lastArrival = now;
        return true;
    }

    // Where the player is to be drawn at our time `now`: fills `out` (the shape of stateOf, plus stale: ms since the
    // newest state arrived, and moving: the speed from the states themselves). Returns false when nothing has come yet.
    sample(now, out, delay = DELAY) {
        const L = this.list;
        if (!L.length) return false;
        const rt = now - this.off - delay;
        let a = L[0], b = null;
        for (let i = L.length - 1; i >= 0; i--) if (L[i].t <= rt) { a = L[i]; b = L[i + 1] || null; break; }
        out.stale = now - this.lastArrival;
        if (rt < L[0].t) { copy(out, L[0]); out.extra = 0; return true; }
        if (b && a.mode === b.mode && a.mode !== 2) {
            const k = (rt - a.t) / Math.max(1, b.t - a.t);
            blend(out, a, b, k);
            out.extra = 0;
            return true;
        }
        if (b) { copy(out, rt - a.t < b.t - rt ? a : b); out.extra = 0; return true; }
        // past the newest state: carry on along the last movement, for a while
        const last = L[L.length - 1], prev = L.length > 1 ? L[L.length - 2] : null;
        copy(out, last);
        const ahead = Math.min(EXTRAPOLATE, rt - last.t);
        out.extra = ahead;
        if (prev && prev.mode === last.mode && last.mode !== 2 && ahead > 0) {
            const dt = Math.max(1, last.t - prev.t);
            if (dt < 400) {
                const k = ahead / dt;
                out.x = last.x + (last.x - prev.x) * k; out.y = last.y + (last.y - prev.y) * k; out.z = last.z + (last.z - prev.z) * k;
                if (last.mode === 0) out.yaw = last.yaw + wrap(last.yaw - prev.yaw) * Math.min(k, 1);
            }
        }
        return true;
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
