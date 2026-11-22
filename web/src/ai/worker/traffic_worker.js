// The traffic's decisions in a Web Worker (brain.js). Made from the page's own script by
// client.js, as the car bodies' worker is (vehicles/carprebuild.js). In the page itself
// this module does nothing; in the worker (self.__NH_TRAFFIC_WORKER set) it answers.
//   { graph }                          once: the road graph as plain numbers
//   { buf, ids, out, n, dt, seq }      each frame: the cars (brain.js IN); the three buffers
//                                      come back, with the answers in out (brain.js OUT)
import { Brain, OUT } from './brain.js';

if (typeof self !== 'undefined' && self.__NH_TRAFFIC_WORKER) {
    let brain = null;
    self.onmessage = (e) => {
        const m = e.data;
        if (m.graph) { brain = new Brain(m.graph); self.postMessage({ ready: true }); return; }
        if (!brain) return;
        let out = m.out;
        if (!out || out.length < m.n * OUT) out = new Float32Array(Math.max(64, m.n * 2) * OUT);
        try {
            brain.decide(m.buf, m.ids, m.n, out, m.dt);
            self.postMessage({ seq: m.seq, n: m.n, buf: m.buf, ids: m.ids, out, ms: brain.stats.ms }, [m.buf.buffer, m.ids.buffer, out.buffer]);
        } catch (err) {
            self.postMessage({ error: String(err && err.stack || err), seq: m.seq, n: 0, buf: m.buf, ids: m.ids, out }, [m.buf.buffer, m.ids.buffer, out.buffer]);
        }
    };
}
