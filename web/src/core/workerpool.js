// Round 20 (drive): the plumbing every background thread of the game needs, in one small module.
//
// The game is one HTML file opened from file:// (and from app:// in the desktop app, whose
// Content-Security-Policy allows `worker-src blob:` and nothing evaluated), so a worker cannot
// be loaded from a file of its own: it is made from text, through a Blob URL. Two shapes:
//
//   spawn(name, source, opts)      one long-lived worker with a conversation of its own (the
//                                  soft bodies: physics/softbody_worker.js). Returns a handle
//                                  { worker, post(message, transfer), close(), alive }, or null
//                                  when workers may not be used here (core/threads.js) or making
//                                  one failed: the caller then runs the same code on the main thread.
//
//   new WorkerPool(opts)           several workers that answer jobs: pool.run(payload, transfer)
//                                  returns a Promise of the answer. The worker's side is
//                                  `self.onmessage = (e) => { ...; self.postMessage({ id: e.data.id, result }, transfer) }`
//                                  (poolWorkerSource() wraps a plain function into that). With no
//                                  worker, or after one fails, opts.fallback(payload) answers on the
//                                  main thread: the game behaves the same either way.
//
// Messages carry typed arrays as transferables (no copy, nothing left to collect); nothing here
// needs a SharedArrayBuffer, which a page opened from file:// does not have.
// Every worker made here is in the threads report (game.threads.report(), core/threads.js).

import { workersAllowed, threads } from './threads.js';

const urls = new Map();          // source text -> Blob URL (one URL per text, however many workers)

function urlOf(source) {
    let u = urls.get(source);
    if (!u) { u = URL.createObjectURL(new Blob([source], { type: 'text/javascript' })); urls.set(source, u); }
    return u;
}

// One worker from source text. opts: { kind (core/threads.js workersAllowed), onMessage(data), onError(text), make(source) (tests) }
export function spawn(name, source, opts = {}) {
    let worker = null;
    try {
        if (opts.make) worker = opts.make(source);
        else if (workersAllowed(opts.kind || name)) worker = new Worker(urlOf(source), { name: 'sbs-' + name });
    } catch (e) { worker = null; }
    if (!worker) return null;
    const h = {
        name, worker, alive: true, sent: 0, received: 0,
        post(message, transfer) { if (!h.alive) return false; h.sent++; if (transfer && transfer.length) worker.postMessage(message, transfer); else worker.postMessage(message); return true; },
        close() { if (!h.alive) return; h.alive = false; try { worker.terminate(); } catch (e) { /* gone already */ } threads.remove(name); },
    };
    worker.onmessage = (e) => { h.received++; if (opts.onMessage) opts.onMessage(e.data); };
    worker.onerror = (e) => { const text = e && e.message ? e.message : 'worker error'; if (e && e.preventDefault) e.preventDefault(); if (opts.onError) opts.onError(text); };
    if (!opts.quiet) threads.add(name, () => ({ mode: h.alive ? 'worker' : 'main', sent: h.sent, received: h.received }));
    return h;
}

// The text of a pool worker from a function (job) => result | { result, transfer }: the function's own source, so
// it must not use anything outside itself.
export function poolWorkerSource(fn, prelude = '') {
    return `"use strict";\n${prelude}\nconst job = (${fn.toString()});\nself.onmessage = function (e) {\n    const m = e.data;\n    try {\n        const r = job(m.payload);\n        if (r && r.transfer) self.postMessage({ id: m.id, result: r.result }, r.transfer); else self.postMessage({ id: m.id, result: r });\n    } catch (err) { self.postMessage({ id: m.id, error: String(err && err.stack || err) }); }\n};`;
}

export class WorkerPool {
    // opts: { name, source (text) | job (a self-contained function), size (default: 2, at most the processor's threads - 1),
    //         fallback(payload) -> result (the same work on the main thread), kind, make(source) (tests) }
    constructor(opts) {
        this.name = opts.name || 'pool';
        this.fallback = opts.fallback || null;
        this.workers = [];
        this.jobs = new Map();        // id -> { resolve, reject, payload, w }
        this.nextId = 1;
        this.done = 0; this.onMain = 0; this.failed = 0;
        const source = opts.source || poolWorkerSource(opts.job, opts.prelude || '');
        const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
        const size = Math.max(1, Math.min(opts.size || 2, cores - 1));
        for (let i = 0; i < size; i++) {
            const w = spawn(`${this.name} ${i + 1}`, source, {
                kind: opts.kind || this.name, make: opts.make, quiet: true,
                onMessage: (m) => this._answer(w, m),
                onError: (text) => this._lost(w, text),
            });
            if (!w) break;
            w.busy = 0;
            this.workers.push(w);
        }
        threads.add(this.name, () => ({ mode: this.workers.length ? 'worker' : 'main', workers: this.workers.length, done: this.done, onMain: this.onMain, failed: this.failed }));
    }

    get mode() { return this.workers.length ? 'worker' : 'main'; }

    // The answer to a job, as a Promise. transfer: the payload's buffers to hand over (they are gone from this side).
    run(payload, transfer) {
        return new Promise((resolve, reject) => {
            let w = null;
            for (const c of this.workers) if (c.alive && (!w || c.busy < w.busy)) w = c;
            if (!w) { this._main(payload, resolve, reject); return; }
            const id = this.nextId++;
            // (a payload whose buffers were handed over cannot be done again on the main thread if the worker is lost)
            this.jobs.set(id, { resolve, reject, payload: transfer && transfer.length ? null : payload, w });
            w.busy++;
            w.post({ id, payload }, transfer);
        });
    }

    _main(payload, resolve, reject) {
        if (!this.fallback) { reject(new Error(`${this.name}: no worker and no fallback`)); return; }
        try { this.onMain++; resolve(this.fallback(payload)); } catch (e) { reject(e); }
    }

    _answer(w, m) {
        const j = this.jobs.get(m.id);
        if (!j) return;
        this.jobs.delete(m.id);
        w.busy--;
        if (m.error !== undefined) {
            this.failed++;
            if (j.payload !== null && this.fallback) this._main(j.payload, j.resolve, j.reject); else j.reject(new Error(m.error));
        } else { this.done++; j.resolve(m.result); }
    }

    // A worker that reported an error is not used again; what it was working on is done on the main thread.
    _lost(w, text) {
        w.close();
        this.workers = this.workers.filter((c) => c !== w);
        for (const [id, j] of this.jobs) {
            if (j.w !== w) continue;
            this.jobs.delete(id);
            this.failed++;
            if (j.payload !== null && this.fallback) this._main(j.payload, j.resolve, j.reject); else j.reject(new Error(text));
        }
    }

    close() { for (const w of this.workers) w.close(); this.workers = []; threads.remove(this.name); }
}
