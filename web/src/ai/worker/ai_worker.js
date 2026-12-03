// Round 20 (AI): the AI's Web Worker. One worker does all the AI work that can be done away from the main thread, on
// numbers alone:
//   the traffic's decisions (brain.js): who is in front of whom, who may enter a junction, who should change lane
//   routes and the police's plan (planner.js): who chases, who cuts off, who boxes in, who searches where, and the ways
//   sight lines (sight.js): over a snapshot of the walls round the player
// It is made from the page's own script by link.js (a Blob URL: the single HTML file works from file://, and the desktop
// app's content policy allows blob: workers; nothing is evaluated from text). In the page itself this module only
// defines AiHost, which link.js runs on the main thread when there is no worker: the same code either way.
//
// Messages in (m.k) and their answers (typed arrays are handed over and handed back, never copied). The main thread
// sends them several at a time as { k: 'batch', m: [...] } and gets the answers back the same way:
//   init  { graph, tune }                       -> { k: 'ready' }
//   tune  { tune }
//   brain { buf, ids, out, n, dt, seq }          -> { k: 'brain', seq, n, buf, ids, out, ms }
//   plan  { inp, out, paths, n, seq }            -> { k: 'plan', seq, n, inp, out, paths, pn, ms }
//   cols  { c, n }                               -> { k: 'cols', c: the snapshot before this one (to be filled again) }
//   sight { q, out, slots, n, seq }              -> { k: 'sight', seq, n, q, out, slots, ms }
//   route { a, b, id } or { ax, az, bx, bz, id } -> { k: 'route', id, path }
import { Brain, OUT } from './brain.js';
import { Planner } from './planner.js';
import { Sight } from './sight.js';

export class AiHost {
    // reply(message, transferList)
    constructor(reply) { this.reply = reply; this.brain = null; this.planner = null; this.sight = new Sight(); this.cols = null; }

    handle(m) {
        const reply = this.reply;
        switch (m.k) {
            case 'init':
                this.brain = new Brain(m.graph);
                this.planner = new Planner(m.graph, m.tune && m.tune.police);
                if (m.tune && m.tune.traffic) Object.assign(this.brain.tune, m.tune.traffic);
                reply({ k: 'ready' });
                break;
            case 'tune':
                if (this.planner && m.tune.police) Object.assign(this.planner.tune, m.tune.police);
                if (this.brain && m.tune.traffic) Object.assign(this.brain.tune, m.tune.traffic);
                break;
            case 'brain': {
                let out = m.out;
                if (!out || out.length < m.n * OUT) out = new Float32Array(Math.max(64, m.n * 2) * OUT);
                this.brain.decide(m.buf, m.ids, m.n, out, m.dt);
                reply({ k: 'brain', seq: m.seq, n: m.n, buf: m.buf, ids: m.ids, out, ms: this.brain.stats.ms }, [m.buf.buffer, m.ids.buffer, out.buffer]);
                break;
            }
            case 'plan': {
                const pn = this.planner.plan(m.inp, m.n, m.out, m.paths);
                reply({ k: 'plan', seq: m.seq, n: m.n, inp: m.inp, out: m.out, paths: m.paths, pn, ms: this.planner.stats.ms }, [m.inp.buffer, m.out.buffer, m.paths.buffer]);
                break;
            }
            case 'cols': {
                const old = this.cols;
                this.cols = m.c;
                this.sight.set(m.c, m.n);
                reply({ k: 'cols', c: old }, old ? [old.buffer] : []);
                break;
            }
            case 'sight':
                this.sight.answer(m.q, m.n, m.out);
                reply({ k: 'sight', seq: m.seq, n: m.n, q: m.q, out: m.out, slots: m.slots, ms: this.sight.stats.ms }, [m.q.buffer, m.out.buffer, m.slots.buffer]);
                break;
            case 'route': {
                const a = m.ax !== undefined ? this.planner.nearestNode(m.ax, m.az) : m.a, b = m.bx !== undefined ? this.planner.nearestNode(m.bx, m.bz) : m.b;
                const len = this.planner.route(a, b);
                const path = this.planner.path.slice(0, len);
                reply({ k: 'route', id: m.id, path }, [path.buffer]);
                break;
            }
            default: break;
        }
    }
}

if (typeof self !== 'undefined' && self.__NH_AI_WORKER) {
    // (the answers of a batch go back together, as one message: link.js flush())
    let out = null, outT = null;
    const host = new AiHost((msg, transfer) => {
        if (out) { out.push(msg); if (transfer) for (let i = 0; i < transfer.length; i++) outT.push(transfer[i]); }
        else self.postMessage(msg, transfer || []);
    });
    self.onmessage = (e) => {
        const d = e.data;
        if (d.k !== 'batch') { try { host.handle(d); } catch (err) { self.postMessage({ k: 'error', from: d && d.k, error: String(err && err.stack || err) }); } return; }
        out = []; outT = [];
        for (let i = 0; i < d.m.length; i++) {
            try { host.handle(d.m[i]); } catch (err) { out.push({ k: 'error', from: d.m[i] && d.m[i].k, error: String(err && err.stack || err) }); }
        }
        const o = out, t = outT;
        out = null; outT = null;
        if (o.length) self.postMessage({ k: 'batch', m: o }, t);
    };
}
