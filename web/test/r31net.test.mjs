// Round 31 (multiplayer): the network pieces on their own, in node (no browser).
//   delta     the host's updates as differences (net/delta.js): through a line that loses 5 % and swaps the order of
//             some, the joiner always ends up with exactly the host's numbers; how many bytes a second it saves
//   priority  far traffic cars are sent less often than near ones; at most the budget in one update
//   clock     the host's clock found to within a few milliseconds through an uneven line (net/clock.js)
//   lagcomp   a checkpoint claim checked against where the player was then, not now (net/lagcomp.js)
//   quality   the connection bars (net/quality.js)
//   checks    malformed updates are refused (net/protocol.js)
//
//   node web/test/r31net.test.mjs
import { DeltaOut, DeltaIn, quantize, dequantize, every } from '../src/net/delta.js';
import { Clock } from '../src/net/clock.js';
import { History, MAX_REWIND } from '../src/net/lagcomp.js';
import { quality } from '../src/net/quality.js';
import { checkFast, checkDelta, parse, PROTO } from '../src/net/protocol.js';

let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[r31net] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;

check(PROTO === 2, 'protocol version 2');

// ---------------------------------------------------------------- delta: a session of 6 players and 24 traffic cars
{
    const R = rng(7);
    const out = new DeltaOut(40), inn = new DeltaIn();
    const players = Array.from({ length: 6 }, (_, i) => ({ id: i, x: i * 30, z: 0, yaw: 0, v: 8 + i * 3, mode: i % 2 }));
    const cars = Array.from({ length: 24 }, (_, i) => ({ id: 300 + i, x: (i % 6) * 40 - 60, z: Math.floor(i / 6) * 50 - 50, yaw: i, v: 9 + (i % 4) }));
    const truth = new Map();         // seq -> Map(id -> q) the host's view after that update
    const q = [];                    // the line: { at, msg }
    let bytesDelta = 0, bytesFull = 0, msgs = 0, wrong = 0, decoded = 0, got = new Map();
    const at = { x: 0, z: 0 };
    for (let tick = 0; tick < 15 * 60; tick++) {
        const t = tick * 66;
        // everyone moves; player 5 stands still for a while (nothing to send)
        for (const p of players) { if (p.id === 5 && tick % 300 < 150) continue; p.yaw += 0.02 * (R() - 0.5); p.x += Math.sin(p.yaw) * p.v * 0.066; p.z += Math.cos(p.yaw) * p.v * 0.066; }
        for (const c of cars) { c.x += Math.sin(c.yaw) * c.v * 0.066; c.z += Math.cos(c.yaw) * c.v * 0.066; if (Math.abs(c.x) > 200 || Math.abs(c.z) > 200) c.yaw += Math.PI; }
        const rows = new Map(), interest = new Set();
        for (const p of players) {
            if (p.id === 0) continue;      // (the joiner itself)
            const m = p.mode === 0 ? ['s', p.id, t, 0, r2(p.x), r2(1.2), r2(p.z), r3(p.yaw), r2(p.v), 0, 1]
                : ['s', p.id, t, 1, r2(p.x), r2(0.5), r2(p.z), 0, r3(Math.sin(p.yaw / 2)), 0, r3(Math.cos(p.yaw / 2)), r2(p.v), 0, 1, 0];
            rows.set(p.id, { q: quantize(m), x: p.x, z: p.z, player: true }); interest.add(p.id);
        }
        for (const c of cars) {
            const m = ['s', c.id, t, 3, r2(c.x), r2(c.z), r3(c.yaw), r2(c.v), 0];
            rows.set(c.id, { q: quantize(m), look: ['saloon', 0xc8102e], x: c.x, z: c.z, player: false });
            if (Math.hypot(c.x - at.x, c.z - at.z) < 180) interest.add(c.id);
        }
        // round 30's way, for comparison: every state in full, 15 a second ('B' batch)
        bytesFull += JSON.stringify(['B', ...[...rows.entries()].filter(([id]) => interest.has(id)).map(([id, r]) => dequantize(id, r.q))]).length;
        const msg = out.encode(rows, at, interest);
        if (msg) {
            const txt = JSON.stringify(msg);
            bytesDelta += txt.length; msgs++;
            truth.set(msg[1], new Map([...out.views.get(msg[1])].map(([id, v]) => [id, v.q])));
            check.quiet = true;
            if (!checkDelta(JSON.parse(txt))) { wrong++; }
            if (R() > 0.05) q.push({ at: t + 120 + R() * 90, txt });          // 5 % lost, the rest 120-210 ms late (some swap places)
        }
        // the joiner reads what has arrived, and confirms
        q.sort((a, b) => a.at - b.at);
        while (q.length && q[0].at <= t) {
            const m = parse(q.shift().txt, true);
            if (!m) { wrong++; continue; }
            const r = inn.decode(m);
            if (!r) continue;
            decoded++;
            // the joiner's view of that update must be exactly the host's
            const mine = inn.views.get(m[1]), host = truth.get(m[1]);
            for (const [id, v] of host) { const a = mine.get(id); if (!a || a.q.join() !== v.join()) wrong++; }
            if (mine.size !== host.size) wrong++;
            for (const [id] of r.rows) got.set(id, (got.get(id) || 0) + 1);
            if (R() > 0.05) out.ack(inn.latest);       // (the confirmations are lost sometimes too)
        }
    }
    check(wrong === 0, 'the joiner always has exactly the host\'s numbers (5 % lost, some out of order)', `${decoded} updates decoded of ${msgs} sent, ${wrong} wrong`);
    const kbFull = bytesFull / 60 / 1024, kbDelta = bytesDelta / 60 / 1024;
    check(kbDelta < kbFull * 0.6, 'the updates are much smaller', `${kbFull.toFixed(1)} KB/s in full (round 30's way) -> ${kbDelta.toFixed(1)} KB/s as differences with priority, ${Math.round((1 - kbDelta / kbFull) * 100)} % less`);
    console.log(`[r31net] (per joiner, 5 players + the traffic within 180 m: round 30 would have sent ${kbFull.toFixed(1)} KB/s, round 31 sends ${kbDelta.toFixed(1)} KB/s)`);
    // priority: a near car is updated more often than a far one
    const near = cars.filter((c) => Math.hypot(c.x, c.z) < 60).map((c) => got.get(c.id) || 0), far = cars.filter((c) => Math.hypot(c.x, c.z) > 150 && Math.hypot(c.x, c.z) < 180).map((c) => got.get(c.id) || 0);
    console.log(`[r31net] updates received: near cars ${near.join(', ')}; far cars ${far.join(', ')}`);
    check(every(30, false) === 1 && every(200, false) === 3 && every(500, false) === 6 && every(500, true) === 4, 'priority by distance: every update near, every 3rd at 200 m, every 6th far; players at least every 4th');
    // budget
    const o2 = new DeltaOut(8), rows = new Map(), int = new Set();
    for (let i = 0; i < 30; i++) { rows.set(300 + i, { q: [1, 3, i * 100, 0, 0, 900, 0], x: i * 3, z: 0, player: false }); int.add(300 + i); }
    const m2 = o2.encode(rows, { x: 0, z: 0 }, int);
    check(m2.length - 5 === 8 && m2[5][0] === 300, 'at most the budget in one update, nearest first', `${m2.length - 5} entities`);
    // gone
    o2.ack(m2[1]); int.delete(300);
    const m3 = o2.encode(rows, { x: 0, z: 0 }, int);
    check(m3[3].includes(300), 'a car that left the area is listed once as gone');
}

// ---------------------------------------------------------------- clock
{
    const R = rng(3), c = new Clock();
    const hostAhead = 123456.7;            // the host's clock is this far ahead of ours
    let worst = 0;
    for (let i = 0; i < 40; i++) {
        const now = 1000 + i * 500;
        const seq = c.ping(now);
        const up = 60 + R() * 70, down = 60 + R() * 70;          // an uneven line: 60-130 ms each way
        if (R() < 0.05) continue;                                // (a lost ping)
        c.pong(seq, now + up + hostAhead, now + up + down);
        if (i > 8) worst = Math.max(worst, Math.abs(c.hostNow(now + up + down) - (now + up + down + hostAhead)));
    }
    check(worst < 25, 'the host\'s clock to within 25 ms through a 60-130 ms uneven line', `worst ${worst.toFixed(1)} ms, round trip ${c.rtt.toFixed(0)} ms, jitter ${c.jitter.toFixed(0)} ms`);
    const c2 = new Clock();
    for (let i = 0; i < 30; i++) { const s = c2.ping(i * 500); if (i % 10 !== 0) c2.pong(s, i * 500 + 40, i * 500 + 80); }
    c2.ping(30 * 500 + 3000);
    check(Math.abs(c2.loss - 0.1) < 0.05, 'pings that never came back are counted as lost', `${(c2.loss * 100).toFixed(0)} %`);
}

// ---------------------------------------------------------------- lag compensation
{
    const h = new History();
    for (let t = 0; t <= 2000; t += 66) h.add(1, 10000 + t, t * 0.025, 0, 0);       // 25 m/s along x
    // a claim: "I passed the gate at x = 30 at host time 11200"; the host checks at 11800, when the car is at x = 45
    const ok = h.check(1, 11200, 30, 0, 9, 11800);
    const now = h.check(1, 11800, 30, 0, 9, 11800);
    check(ok.ok && !now.ok, 'the claim is checked where the player was then (accepted), not where they are now (would be refused)', `then ${ok.d.toFixed(1)} m from the gate, now ${now.d.toFixed(1)} m`);
    check(!h.check(1, 11800 - MAX_REWIND - 100, 30, 0, 9, 11800).ok, `a claim from more than ${MAX_REWIND} ms back is refused`);
    check(!h.check(1, 11200, 80, 0, 9, 11800).ok, 'a claim for a gate the player was never near is refused');
}

// ---------------------------------------------------------------- quality
{
    check(quality({ rtt: 40, jitter: 5, loss: 0 }).bars === 4 && quality({ rtt: 200, jitter: 20, loss: 0.02 }).bars === 3
        && quality({ rtt: 400, jitter: 20, loss: 0.02 }).bars === 2 && quality({ rtt: 100, loss: 0.2 }).bars === 1 && /lost/.test(quality({ stale: 4000 }).text), 'connection bars: 4 great, 3 good, 2 fair, 1 poor, and "lost"');
}

// ---------------------------------------------------------------- checks
{
    const bad = [
        ['D', 1, -1, [], 0, [3, -1, 100, 9, 1]],                  // mode 9
        ['D', 1, -1, [], 0, [3, -1, 100, 1, 1.5]],                // not whole
        ['D', 1, -1, [], { 300: ['<b>', 1e9] }, [300, -1, 1, 3, 0, 0, 0, 0, 0]],   // a colour off the scale
        ['D', 1, -1, 'x', 0],
        ['P', 1, 2, -5, 0, 0],
        ['Q', 1, 2],
        ['Z'],
    ];
    check(bad.every((m) => !checkFast(m)), 'malformed fast messages are refused', `${bad.length} of ${bad.length}`);
    check(parse(JSON.stringify(['A', 12]), true) && !parse(JSON.stringify(['A', -2]), true), 'an acknowledgement is checked');
}
console.log(fails ? `[r31net] FAILED (${fails})` : '[r31net] passed');
process.exit(fails ? 1 : 0);
