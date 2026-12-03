// Round 20 (AI): the AI worker's plumbing, all of it. One Web Worker (ai_worker.js) for the traffic's decisions, routes,
// the police's plan and sight lines; this module makes it, talks to it and stands in for it.
//
//   const link = new AiLink(graph, tune);        makes the worker (when workers are allowed: core/threads.js)
//   link.on('plan', (m) => ...);                 an answer of that kind has come
//   link.onFail(() => ...);                      the worker is gone: buffers that were with it are lost
//   link.send({ k: 'plan', ... }, [buffers]);    to the worker; or, with no worker, done here at once (the answer's
//                                                handler runs before send returns)
//   link.threaded                                true when the worker is doing the work
//
// The worker is made from the page's own modules (window.__NH_MODS, written by web/build.mjs) joined into a Blob URL, as
// the car bodies' and the soft bodies' workers are: the single HTML file needs nothing else from file://, and the
// desktop app's content policy (worker-src blob:, no unsafe-eval) allows it. Typed arrays are transferred, not copied;
// SharedArrayBuffer is not used (a page from file:// is not cross-origin isolated).
//
// Without a worker (the Mini edition, a browser without them, window.__NH_NOWORKERS, or the worker failing) the same
// code (AiHost) runs on the main thread; the callers then ask less often (ai/tuning.js), so the main thread still does
// less than before.

import { AiHost } from './ai_worker.js';
import { workersAllowed } from '../../core/threads.js';

const ENTRY = 'ai/worker/ai_worker.js';

function workerSource() {
    const mods = typeof window !== 'undefined' ? window.__NH_MODS : null;
    if (!mods || !mods.f || !mods.f[ENTRY]) return null;
    const need = new Set();
    const visit = (id) => { if (need.has(id)) return; need.add(id); for (const d of mods.deps[id] || []) visit(d); };
    visit(ENTRY);
    if (need.has('three')) return null;          // (it must stay small: the worker's modules import nothing of the game)
    // (link.js itself is not needed there; threads.js is only this module's)
    let src = '"use strict";\nself.__NH_AI_WORKER = true;\nconst __m = Object.create(null);\n';
    for (const id of mods.order) if (need.has(id)) src += `__m[${JSON.stringify(id)}] = (${mods.f[id].toString()})();\n`;
    return src;
}

export class AiLink {
    constructor(graph, tune, { worker = true } = {}) {
        this.graph = graph; this.tune = tune;
        this.handlers = new Map(); this.fails = [];
        this.worker = null; this.ready = false; this.why = '';
        this.local = null;
        this.stats = { sent: 0, got: 0, bytes: 0 };
        if (worker && workersAllowed('ai')) {
            try {
                const src = workerSource();
                if (src) {
                    this.url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
                    const w = new Worker(this.url);
                    w.onmessage = (e) => this.got(e.data);
                    w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); this.fail('worker error: ' + (e && e.message)); };
                    w.postMessage({ k: 'init', graph, tune: tune ? { police: tune.police, traffic: tune.traffic } : null });
                    this.worker = w;
                }
            } catch (e) { this.fail(String(e)); }
        }
    }

    get threaded() { return !!(this.worker && this.ready); }

    on(kind, fn) { this.handlers.set(kind, fn); }
    onFail(fn) { this.fails.push(fn); }

    got(m) {
        if (m.k === 'ready') { this.ready = true; return; }
        if (m.k === 'error') { this.fail(`${m.from}: ${m.error}`); return; }
        this.stats.got++;
        const h = this.handlers.get(m.k);
        if (h) h(m);
    }

    host() {
        if (!this.local) {
            // (its 'ready' is not the worker's)
            this.local = new AiHost((msg) => { if (msg.k !== 'ready') this.got(msg); });
            this.local.handle({ k: 'init', graph: this.graph, tune: this.tune ? { police: this.tune.police, traffic: this.tune.traffic } : null });
        }
        return this.local;
    }

    send(msg, transfer) {
        this.stats.sent++;
        if (this.worker && this.ready) this.worker.postMessage(msg, transfer || []);
        else this.host().handle(msg);
    }

    fail(why) {
        if (this.worker) { try { this.worker.terminate(); } catch (e) { /* gone */ } }
        this.worker = null; this.ready = false; this.why = why;
        for (const f of this.fails) { try { f(why); } catch (e) { /* a caller's own trouble */ } }
    }

    dispose() { if (this.worker) this.worker.terminate(); this.worker = null; this.ready = false; }
}
