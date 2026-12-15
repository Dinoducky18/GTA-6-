// Round 31 (multiplayer): how smooth and how right a friend's car looks on a bad line, before (round 30's fixed
// 110 ms delay, straight lines, a snap when late news arrives) and after (round 31's jitter buffer, curves, gentle
// corrections). A simulation, the same for both: a car driven round a course (straights at 20-28 m/s, bends, a stop
// and a start, a hairpin), its state sent 15 times a second, through a line with a latency, jitter and loss, and the
// host's game now and then stalling for a slow frame (the host passes everyone's states on); the receiving game draws
// 60 frames a second. Measured per frame:
//   off path     how far the drawn car is from the road the real car took (metres): the shape of the movement
//   behind       how far the drawn car is from where the real car is at that moment (the unavoidable delay included)
//   timing error how far the drawn car is from where the real car was at the moment being shown (guessing and timing)
//   snaps        frames where the drawn car moves 0.25 m more or less than the real car moved in that frame (a jump or a stall)
//
//   node web/test/r31smooth.test.mjs          (prints the table; exit 1 if after is not better than before)
import { Track } from '../src/net/interp.js';
import { Track as OldTrack } from './lib/r30interp.mjs';

let fails = 0;
const SNAP_M = 0.25;          // a frame that moves this much more (or less) than the real car did: a visible snap or stall
const check = (ok, what, extra = '') => { console.log(`[r31smooth] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };

// a seeded random
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// The course: speed (m/s) and turn rate (rad/s) by time, integrated at 1 ms
function course(T) {
    const pts = [];
    let x = 0, z = 0, yaw = 0, v = 0;
    const plan = (t) => {
        const u = t % 30;
        if (u < 4) return [Math.min(24, 4 + u * 6), 0];          // pull away, straight
        if (u < 7) return [20, 0.55];                            // a bend (radius ~36 m)
        if (u < 10) return [26, 0];                              // straight
        if (u < 12) return [Math.max(0, 26 - (u - 10) * 13), 0]; // brake to a stop
        if (u < 13) return [0, 0];                               // stopped
        if (u < 16) return [(u - 13) * 5, -0.4];                 // start, turning
        if (u < 18) return [8, 1.4];                             // a hairpin
        if (u < 24) return [22, Math.sin((u - 18) * 1.2) * 0.35];// a weaving road
        return [18, 0.2];
    };
    for (let t = 0; t <= T; t++) {
        const [vt, w] = plan(t / 1000);
        v += (vt - v) * 0.01;
        yaw += w * (v / 20) * 0.001;
        x += Math.sin(yaw) * v * 0.001; z += Math.cos(yaw) * v * 0.001;
        pts.push({ x, z, yaw, v });
    }
    return pts;
}

// One run: returns { offPath (mean, p95), behind (mean), snaps per minute, worst snap }
function run(TrackClass, opts, cond, seed) {
    const R = rng(seed), T = 60000, path = course(T + 2000);
    const tr = new TrackClass(opts);
    const sendHz = cond.hz || 15, every = 1000 / sendHz;
    // the packets: sent at the sender's frames (16.7 ms grid), through the host (stalls), the line (latency, jitter, loss)
    const q = [];
    let stallUntil = -1;
    for (let ts = 0; ts < T; ts += every) {
        const tf = Math.round(Math.ceil(ts / 16.67) * 16.67);
        const p = path[tf];
        if (R() < cond.loss) continue;
        // the host's slow frames: every ~4 s a frame of 150-350 ms holds the relay
        if (R() < every / 4000) stallUntil = tf + 150 + R() * 200;
        let at = tf + cond.lat + (R() * 2 - 1) * cond.jit;
        if (tf < stallUntil) at = Math.max(at, stallUntil + cond.lat);
        // ['s', id, t, 1, x, y, z, qx, qy, qz, qw, speed, steer, flags, damage]
        const h = p.yaw / 2;
        q.push({ at, m: ['s', 1, tf + 5000, 1, p.x, 0, p.z, 0, Math.sin(h), 0, Math.cos(h), p.v, 0, 0, 0] });
    }
    q.sort((a, b) => a.at - b.at);
    let qi = 0;
    const out = {};
    let prev = null, prevTrue = null, n = 0, alignSum = 0, offSum = 0, behindSum = 0, snaps = 0, worst = 0;
    const offs = [];
    for (let now = 1000; now < T; now += 1000 / 60) {
        while (qi < q.length && q[qi].at <= now) tr.push(q[qi++].m, now + 100000);
        if (!tr.sample(now + 100000, out)) continue;
        const real = path[Math.min(path.length - 1, Math.round(now))];
        // off the path: the nearest point of the real path in the 1.5 s before now
        let best = 1e9;
        for (let k = Math.max(0, Math.round(now) - 1500); k <= Math.round(now); k += 4) { const d = Math.hypot(path[k].x - out.x, path[k].z - out.z); if (d < best) best = d; }
        offs.push(best); offSum += best;
        // against the real car at the moment shown (the sender's time drawn now): timing and guessing errors
        const rt = now + 100000 - (tr.play !== undefined ? tr.play : tr.off + 110) - 5000;
        const at = path[Math.max(0, Math.min(path.length - 1, Math.round(rt)))];
        alignSum += Math.hypot(at.x - out.x, at.z - out.z);
        behindSum += Math.hypot(real.x - out.x, real.z - out.z);
        if (prev) {
            const step = Math.hypot(out.x - prev.x, out.z - prev.z), trueStep = Math.hypot(real.x - prevTrue.x, real.z - prevTrue.z);
            const extra = step - trueStep;
            if (Math.abs(extra) > SNAP_M) snaps++;
            if (extra > worst) worst = extra;
        }
        prev = { x: out.x, z: out.z }; prevTrue = { x: real.x, z: real.z };
        n++;
    }
    offs.sort((a, b) => a - b);
    return { align: alignSum / n, off: offSum / n, p95: offs[Math.floor(offs.length * 0.95)], behind: behindSum / n, snaps: snaps / (T / 60000), worst };
}

const CONDS = [
    { name: '100 ms, 1 % loss', lat: 100, jit: 20, loss: 0.01 },
    { name: '150 ms, 2 % loss', lat: 150, jit: 30, loss: 0.02 },
    { name: '200 ms, 3 % loss', lat: 200, jit: 40, loss: 0.03 },
    { name: '250 ms, 5 % loss', lat: 250, jit: 50, loss: 0.05 },
    { name: 'Mini (10 a second), 200 ms, 3 % loss', lat: 200, jit: 40, loss: 0.03, hz: 10 },
];
const rows = [];
for (const c of CONDS) {
    const avg = (f) => { const rs = [1, 2, 3].map((s) => f(s)); const o = {}; for (const k of Object.keys(rs[0])) o[k] = rs.reduce((a, r) => a + r[k], 0) / rs.length; return o; };
    const before = avg((s) => run(OldTrack, {}, c, s));
    const after = avg((s) => run(Track, {}, c, s));
    rows.push({ c, before, after });
}
console.log('\n| Line | Timing error, mean (before -> after) | Off the path, mean | Off the path, 95 % | Behind the real car now, mean | Snaps a minute | Worst jump in one frame |');
console.log('| --- | --- | --- | --- | --- | --- | --- |');
for (const { c, before: b, after: a } of rows) {
    console.log(`| ${c.name} (jitter +-${c.jit} ms) | ${b.align.toFixed(2)} -> ${a.align.toFixed(2)} m | ${b.off.toFixed(2)} -> ${a.off.toFixed(2)} m | ${b.p95.toFixed(2)} -> ${a.p95.toFixed(2)} m | ${b.behind.toFixed(1)} -> ${a.behind.toFixed(1)} m | ${b.snaps.toFixed(1)} -> ${a.snaps.toFixed(1)} | ${b.worst.toFixed(2)} -> ${a.worst.toFixed(2)} m |`);
}
console.log('');
for (const { c, before: b, after: a } of rows) {
    check(a.off <= b.off + 0.005 && a.align <= b.align + 0.005, `${c.name}: the drawn car keeps to the real road as well or better`, `${b.off.toFixed(2)} -> ${a.off.toFixed(2)} m`);
    check(a.snaps < b.snaps * 0.5 + 0.5, `${c.name}: at most half the snaps`, `${b.snaps.toFixed(1)} -> ${a.snaps.toFixed(1)} a minute`);
    check(a.worst < b.worst, `${c.name}: a smaller worst jump`, `${b.worst.toFixed(2)} -> ${a.worst.toFixed(2)} m`);
}

// ---- unit checks of the buffer itself
{
    const t = new Track(), o = {};
    for (let i = 0; i < 30; i++) t.push(['s', 1, i * 66, 0, i, 0, 0, 0, 15, 0, 1], 1000 + i * 66);
    t.sample(1000 + 29 * 66, o);
    check(Math.abs(t.iv - 66) < 3 && t.jitter < 2, 'a steady line: the interval found, no jitter', `interval ${t.iv.toFixed(1)} ms, jitter ${t.jitter.toFixed(1)} ms`);
    check(t.target() < 100, 'a steady line: a short delay', `${t.target().toFixed(0)} ms`);
    const u = new Track(), R = rng(9);
    for (let i = 0; i < 60; i++) u.push(['s', 1, i * 66, 0, i, 0, 0, 0, 15, 0, 1], 1000 + i * 66 + R() * 120);
    check(u.target() > t.target() + 60, 'an uneven line: a longer delay', `${u.target().toFixed(0)} ms, jitter ${u.jitter.toFixed(1)} ms`);
    // a teleport is shown at once, not slid
    const w = new Track({ delay: 100 });
    for (let i = 0; i < 10; i++) w.push(['s', 1, i * 66, 0, i, 0, 0, 0, 15, 0, 1], 1000 + i * 66);
    w.push(['s', 1, 10 * 66, 0, 500, 0, 0, 0, 0, 0, 1 | 128], 1000 + 10 * 66);
    w.push(['s', 1, 11 * 66, 0, 500.5, 0, 0, 0, 0, 0, 1], 1000 + 11 * 66);
    w.sample(1000 + 10 * 66 + 100 + 10, o);
    check(o.x === 500 || o.x > 499, 'a teleport (the moved flag) is shown where it lands, not slid to', `x ${o.x.toFixed(2)}`);
    // a straight path stays straight through the curve
    const c = new Track({ delay: 100 });
    for (let i = 0; i < 10; i++) c.push(['s', 1, i * 100, 0, i * 2, 0, 5, 0, 20, 0, 1], 1000 + i * 100);
    c.sample(1000 + 550 + 100, o, 100);
    check(Math.abs(o.z - 5) < 1e-9 && Math.abs(o.x - 11) < 0.01, 'a straight line stays straight (the curve adds no wobble)', `${o.x.toFixed(3)}, ${o.z}`);
}
console.log(fails ? `[r31smooth] FAILED (${fails})` : '[r31smooth] passed');
process.exit(fails ? 1 : 0);
