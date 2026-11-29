// The main thread's side of the traffic's decisions (brain.js): once a frame the cars are
// packed into a Float32Array and posted to the worker (traffic_worker.js); its answers
// come back a frame later and are put on the cars:
//   a.leader     the traffic car in front (or null): the gap is worked out from both cars'
//                positions in the frame that uses it, so it is exact whatever the delay
//   a.mayEnter   true when it may drive into the junction ahead (undefined: not yet asked)
//   a.ghost      locked in a junction for a while: passes through the others in it
//   a.oppClear   the opposite lane is clear far enough ahead to overtake
// Nothing is allocated in a frame: two sets of buffers go to and fro (transferred).
// Without a worker (or before it is ready, or when it fails) the same code runs here,
// on the same packed state.

import { Brain, IN, OUT, graphOf } from './brain.js';
import './traffic_worker.js';
import { workersAllowed, threads } from '../../core/threads.js';

const ENTRY = 'ai/worker/traffic_worker.js';

function workerSource() {
    const mods = typeof window !== 'undefined' ? window.__NH_MODS : null;
    if (!mods || !mods.f || !mods.f[ENTRY]) return null;
    const need = new Set();
    const visit = (id) => { if (need.has(id)) return; need.add(id); for (const d of mods.deps[id] || []) visit(d); };
    visit(ENTRY);
    if (need.has('three')) return null;          // (it must stay small: brain.js imports nothing)
    let src = '"use strict";\nself.__NH_TRAFFIC_WORKER = true;\nconst __m = Object.create(null);\n';
    for (const id of mods.order) if (need.has(id)) src += `__m[${JSON.stringify(id)}] = (${mods.f[id].toString()})();\n`;
    return src;
}

export class BrainClient {
    constructor(plan, roadById, net, { worker = true } = {}) {
        this.net = net;
        this.graph = graphOf(plan, roadById);
        this.local = null;
        this.worker = null; this.ready = false; this.busy = false;
        this.free = [];              // buffer sets not in the worker: { buf, ids, out }
        for (let k = 0; k < 2; k++) this.free.push({ buf: new Float32Array(256 * IN), ids: new Float64Array(256), out: new Float32Array(256 * OUT) });
        this.snaps = [[], []];        // the agents of each posted set, by index
        this.seq = 0;
        this.stats = { posted: 0, answered: 0, workerMs: 0, localMs: 0, mode: 'main', lag: 0 };
        // (PERF r12: the shared switch and the threads report, core/threads.js)
        threads.add('traffic decisions', () => ({ mode: this.worker && this.ready ? 'worker' : 'main', ms: this.worker && this.ready ? this.stats.workerMs : this.stats.localMs }));
        if (worker && workersAllowed()) {
            try {
                const src = workerSource();
                if (src) {
                    this.url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
                    const w = new Worker(this.url);
                    w.onmessage = (e) => this.onMessage(e.data);
                    w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); this.fail('worker error: ' + (e && e.message)); };
                    w.postMessage({ graph: this.graph });
                    this.worker = w;
                }
            } catch (e) { this.fail(String(e)); }
        }
    }

    fail(why) {
        if (this.worker) { try { this.worker.terminate(); } catch (e) { /* gone */ } }
        this.worker = null; this.ready = false; this.busy = false; this.why = why;
        while (this.free.length < 2) this.free.push({ buf: new Float32Array(256 * IN), ids: new Float64Array(256), out: new Float32Array(256 * OUT) });
    }

    onMessage(m) {
        if (m.ready) { this.ready = true; this.stats.mode = 'worker'; return; }
        this.busy = false;
        const set = { buf: m.buf, ids: m.ids, out: m.out };
        this.free.push(set);
        if (m.error) { this.fail(m.error); return; }
        this.stats.answered++; this.stats.workerMs = m.ms || 0; this.stats.lag = this.seq - m.seq;
        this.apply(this.snaps[m.seq & 1], m.out, m.n);
    }

    apply(snap, out, n) {
        for (let k = 0; k < n; k++) {
            const a = snap[k];
            if (!a || a.gone) continue;
            const r = k * OUT, li = out[r];
            a.leader = li >= 0 ? snap[li] || null : null;
            a.mayEnter = out[r + 1] > 0.5;
            a.ghost = out[r + 2] > 0.5;
            a.oppClear = out[r + 3] > 0.5;
        }
    }

    // Once a frame, after the cars have moved.
    submit(agents, dt) {
        const useWorker = this.worker && this.ready;
        if (useWorker && this.busy) return;          // the last answer is not back: the cars keep the answers they have
        const set = this.free.pop();
        if (!set) return;
        const n = agents.length;
        if (set.ids.length < n) { set.buf = new Float32Array(n * 2 * IN); set.ids = new Float64Array(n * 2); set.out = new Float32Array(n * 2 * OUT); }
        const buf = set.buf, ids = set.ids, net = this.net;
        const seq = ++this.seq, snap = this.snaps[seq & 1];
        snap.length = n;
        for (let k = 0; k < n; k++) {
            const a = agents[k], o = k * IN;
            snap[k] = a;
            ids[k] = a.id;
            buf[o] = a.x; buf[o + 1] = a.z; buf[o + 2] = a.yaw; buf[o + 3] = a.v; buf[o + 4] = a.len;
            let node = -1, arm = -1, next = -1, turn = 0, toEnd = 1e4;
            if (a.state === 'turn' && a.turn) {
                buf[o + 5] = 1;
                node = a.turn.node.id; arm = a.turn.arm ?? -1; next = a.turn.nx.edge.id; turn = a.turn.nx.turn;
            } else {
                buf[o + 5] = a.state === 'reverse' ? 2 : 0;
                const E = net.nodes[a.dir > 0 ? a.edge.b : a.edge.a];
                if (E.junction && a.next) {
                    node = E.id; arm = net.armOf(E, a.edge.id); next = a.next.edge.id; turn = a.next.turn;
                    // (at a signal only a car with green asks to go: one held at red asking
                    // would be let in by the worker, which does not see the lights, and hold
                    // up the cars that have green)
                    if (!E.signal || net.light(E, arm) === 2) toEnd = (a.s1 ?? a.edge.len) - a.s;
                }
            }
            buf[o + 6] = a.edge.id; buf[o + 7] = a.dir; buf[o + 8] = a.lane; buf[o + 9] = toEnd;
            buf[o + 10] = node; buf[o + 11] = arm; buf[o + 12] = next; buf[o + 13] = turn; buf[o + 14] = a.stopped || 0; buf[o + 15] = a.s;
        }
        this.stats.posted++;
        if (useWorker) {
            this.busy = true;
            this.worker.postMessage({ buf, ids, out: set.out, n, dt, seq }, [buf.buffer, ids.buffer, set.out.buffer]);
        } else {
            if (!this.local) this.local = new Brain(this.graph);
            this.local.decide(buf, ids, n, set.out, dt);
            this.stats.localMs = this.local.stats.ms;
            this.apply(snap, set.out, n);
            this.free.push(set);
        }
    }

    dispose() { if (this.worker) this.worker.terminate(); this.worker = null; }
}
