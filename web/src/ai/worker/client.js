// The main thread's side of the traffic's decisions (brain.js): the cars are packed into a
// Float32Array and posted to the AI worker (ai_worker.js, through link.js); its answers come
// back a frame later and are put on the cars:
//   a.leader     the traffic car in front (or null): the gap is worked out from both cars'
//                positions in the frame that uses it, so it is exact whatever the delay
//   a.mayEnter   true when it may drive into the junction ahead (undefined: not yet asked)
//   a.ghost      locked in a junction for a while: passes through the others in it
//   a.oppClear   the opposite lane is clear far enough ahead to overtake
//   a.laneTo     (round 20) the lane to change to, or -1
// Nothing is allocated in a frame: two sets of buffers go to and fro (transferred).
// Without a worker (or before it is ready, or when it fails) the same code runs here,
// on the same packed state.
//
// Round 20: the cars are sent about fifteen times a second (ten without a worker), not every
// frame: who is in front changes slowly, and the gap to that car is always this frame's.

import { IN, OUT } from './brain.js';
import { threads } from '../../core/threads.js';
import { AI } from '../tuning.js';

export class BrainClient {
    constructor(link, net) {
        this.net = net;
        this.link = link;
        this.busy = false;
        this.free = [];              // buffer sets not in the worker: { buf, ids, out }
        this.fill();
        this.snaps = [[], []];        // the agents of each posted set, by index
        this.seq = 0; this.frame = 0; this.dtAcc = 0; this.chase = false;
        this.useWorker = false; this.run = 0; this.sinceWorker = 0; this.localEma = 0.02; this.chaseMs = 0.08;      // (chaseMs: what a chase's sight lines and plan cost a batch when done here, ms: an estimate kept by ai/director.js)
        this.stats = { posted: 0, answered: 0, workerMs: 0, localMs: 0, mode: 'main', lag: 0 };
        // (PERF r12: the shared switch and the threads report, core/threads.js)
        threads.add('traffic decisions', () => ({ mode: this.stats.mode, ms: this.stats.mode === 'worker' ? this.stats.workerMs : this.stats.localMs, messageMs: +link.postMs.toFixed(3) }));
        link.on('brain', (m) => this.onMessage(m));
        link.onFail(() => { this.busy = false; this.fill(); });
    }

    fill() { while (this.free.length < 2) this.free.push({ buf: new Float32Array(256 * IN), ids: new Float64Array(256), out: new Float32Array(256 * OUT) }); }

    onMessage(m) {
        this.busy = false;
        this.free.push({ buf: m.buf, ids: m.ids, out: m.out });
        this.stats.answered++; this.stats.lag = this.seq - m.seq;
        if (this.stats.mode === 'worker') this.stats.workerMs = m.ms || 0; else { this.stats.localMs = m.ms || 0; this.localEma += ((m.ms || 0) - this.localEma) * 0.1; }
        // (in the worker the same work takes about as long: the estimate follows it, so that a growing street is noticed)
        if (this.stats.mode === 'worker' && m.ms > this.localEma) this.localEma += (m.ms - this.localEma) * 0.1;
        this.apply(this.snaps[m.seq & 1], m.out, m.n);
    }

    apply(snap, out, n) {
        for (let k = 0; k < n; k++) {
            const a = snap[k];
            if (!a || a.tick < 0) continue;
            const r = k * OUT, li = out[r];
            a.leader = li >= 0 ? snap[li] || null : null;
            a.mayEnter = out[r + 1] > 0.5;
            a.ghost = out[r + 2] > 0.5;
            a.oppClear = out[r + 3] > 0.5;
            a.laneTo = out[r + 4];
        }
    }

    // Once a frame, after the cars have moved.
    submit(agents, dt) {
        this.dtAcc += dt;
        const TR = AI.tiers, link = this.link;
        // (round 20) in the worker when that pays: enough cars, or a chase whose sight lines go there anyway (chase);
        // otherwise here. A message costs the main thread a fixed price: they are spaced to keep within a budget
        // ... and it must be worth the message: what this work costs when done here (measured whenever it is) against
        // what a message costs (measured whenever one is sent; one is sent every few seconds to keep that known)
        this.sinceWorker += dt;
        const worth = this.localEma + (this.chase ? this.chaseMs : 0) > link.postMs * TR.workerGain || this.sinceWorker > TR.probeSecs;
        const threaded = this.useWorker = link.threaded && (agents.length >= TR.workerMinCars || this.chase) && worth;
        if (this.dtAcc < (threaded ? Math.min(TR.brainSecsMax, Math.max(TR.brainSecs, link.postMs * 0.001 / TR.postBudget)) : TR.brainSecsMain)) return;
        if (threaded && this.busy) return;          // the last answer is not back: the cars keep the answers they have
        const set = this.free.pop();
        if (!set) return;
        const n = agents.length;
        if (set.ids.length < n) { set.buf = new Float32Array(n * 2 * IN); set.ids = new Float64Array(n * 2); set.out = new Float32Array(n * 2 * OUT); }
        const buf = set.buf, ids = set.ids, net = this.net;
        this.run = threaded ? this.run + 1 : 0;          // (batches in a row that went to the worker)
        const seq = ++this.seq, snap = this.snaps[seq & 1];
        snap.length = n;
        for (let k = 0; k < n; k++) {
            const a = agents[k], o = k * IN;
            snap[k] = a;
            ids[k] = a.id;
            buf[o] = a.x; buf[o + 1] = a.z; buf[o + 2] = a.yaw; buf[o + 3] = a.v; buf[o + 4] = a.len;
            let node = -1, arm = -1, next = -1, turn = 0, toEnd = 1e4, want = -1;
            const distEnd = (a.s1 ?? a.edge.len) - a.s;
            if (a.state === 'turn' && a.turn) {
                buf[o + 5] = 1;
                node = a.turn.node.id; arm = a.turn.arm ?? -1; next = a.turn.nx.edge.id; turn = a.turn.nx.turn;
            } else {
                buf[o + 5] = a.state === 'reverse' ? 2 : 0;
                const E = a.E || net.nodes[a.dir > 0 ? a.edge.b : a.edge.a];
                if (E.junction && a.next) {
                    node = E.id; arm = a.arm !== undefined ? a.arm : net.armOf(E, a.edge.id); next = a.next.edge.id; turn = a.next.turn;
                    // (at a signal only a car with green asks to go: one held at red asking
                    // would be let in by the worker, which does not see the lights, and hold
                    // up the cars that have green)
                    if (!E.signal || net.light(E, arm) === 2) toEnd = distEnd;
                    // (round 20: the lane for the turn: the middle of the road to turn left, the kerb to turn right)
                    want = turn === -1 ? 0 : turn === 1 ? 1 : -1;
                }
            }
            buf[o + 6] = a.edge.id; buf[o + 7] = a.dir; buf[o + 8] = a.lane; buf[o + 9] = toEnd;
            buf[o + 10] = node; buf[o + 11] = arm; buf[o + 12] = next; buf[o + 13] = turn; buf[o + 14] = a.stopped || 0; buf[o + 15] = a.s;
            buf[o + 16] = a.vmax; buf[o + 17] = a.lanes || 1; buf[o + 18] = distEnd; buf[o + 19] = want;
        }
        this.stats.posted++;
        this.stats.mode = threaded ? 'worker' : 'main';
        const sdt = this.dtAcc; this.dtAcc = 0;
        if (threaded) { this.busy = true; this.sinceWorker = 0; link.send({ k: 'brain', buf, ids, out: set.out, n, dt: sdt, seq }, [buf.buffer, ids.buffer, set.out.buffer]); }
        else link.sendLocal({ k: 'brain', buf, ids, out: set.out, n, dt: sdt, seq });
    }
}
