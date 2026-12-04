// Car bodies grown ahead of need, off the main thread. Growing a full-detail body takes
// some tens of milliseconds: done in the frame in which a car first comes near, that is
// a stutter. So bodies are asked for (want) as soon as it is known that a model may be
// needed, grown in a Web Worker, and handed back as ready buffers; until one arrives the
// car is drawn at the next lower level of detail.
//
// The worker is made from this page's own script: the build (web/build.mjs) keeps every
// module as a function in window.__NH_MODS, and the text of the few modules the worker
// needs (three.js, the body generator) is joined into a Blob. Nothing is downloaded.
// Where there is no Worker (or it cannot be made), bodies are grown on the main thread a
// little at a time by tick(), as before.

import { CITY } from '../core/city.js';
import { buildBody, wholeBody, isBuilt, hasWhole, adoptBody, touchBody } from './carbody.js';
import { unpackModel } from './carpack.js';
import { buildKit, unpackKit } from './bodykit.js';
import './carworker.js';
import { carAoTable } from './carao.js';
import { workersAllowed, threads } from '../core/threads.js';

const ENTRY = 'vehicles/carworker.js';

function workerSource() {
    const mods = typeof window !== 'undefined' ? window.__NH_MODS : null;
    if (!mods || !mods.f || !mods.f[ENTRY]) return null;
    // the entry and everything it imports, in the order the page loaded them
    const need = new Set();
    const visit = (id) => { if (need.has(id)) return; need.add(id); for (const d of mods.deps[id] || []) visit(d); };
    visit(ENTRY);
    let src = '"use strict";\nself.__NH_CAR_WORKER = true;\nself.__NH_EDITION = ' + JSON.stringify((typeof window !== 'undefined' && window.__NH_EDITION) || 'full') + ';self.__NH_CITY = ' + JSON.stringify(CITY) + ';self.__NH_CITIES = ' + JSON.stringify([CITY]) + ';\nconst __m = Object.create(null);\n';      // (round 20: the worker grows bodies for this edition)
    for (const id of ['three', ...mods.order]) if (need.has(id)) src += `__m[${JSON.stringify(id)}] = (${mods.f[id].toString()})();\n`;
    return src;
}

class Prebuild {
    constructor() {
        this.queue = [];             // { id, lod, whole, key }
        this.pending = new Set();
        this.worker = null; this.busy = false; this.tried = false; this.ready = false;
        this.done = 0; this.failed = 0; this.workerMs = 0; this.syncBuilds = 0; this.syncMs = 0;
        this.waiters = [];
        this.useWorker = true;
        this.asks = 0; this.touched = new Map();
    }

    start() {
        if (this.tried) return;
        this.tried = true;
        if (!this.useWorker || !workersAllowed('car')) return;      // (PERF r12: core/threads.js)
        try {
            const src = workerSource();
            if (!src) return;
            this.url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
            const w = new Worker(this.url);
            w.onmessage = (e) => this.onMessage(e.data);
            const ao = carAoTable();
            if (ao) w.postMessage({ aoTable: ao });      // the baked shading, before any body is asked for
            w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); this.fail('worker error: ' + (e && e.message)); };
            this.worker = w;
        } catch (e) { this.fail(String(e)); }
    }
    fail(why) {
        // back to growing them on the main thread
        if (this.worker) { try { this.worker.terminate(); } catch (e) { /* gone already */ } }
        this.worker = null; this.busy = false; this.ready = false; this.why = why;
        if (this.inFlight) { this.queue.unshift(this.inFlight); this.inFlight = null; }
    }
    onMessage(msg) {
        if (msg.ready) { this.ready = true; this.pump(); return; }
        const job = this.inFlight;
        this.inFlight = null; this.busy = false;
        if (job) this.pending.delete(job.key);
        if (job && job.kit) { job.cb(msg.ok ? unpackKit(msg.data) : buildKit(job.id, job.kit, job.panels)); this.pump(); this.wake(); return; }
        if (msg.ok) {
            const { model, whole } = unpackModel(msg.data);
            adoptBody(msg.id, msg.lod, model, whole);
            this.done++; this.workerMs += msg.ms;
        } else { this.failed++; this.lastError = msg.error; }
        this.pump();
        this.wake();
    }
    wake() { if (!this.queue.length && !this.busy) { for (const r of this.waiters) r(); this.waiters = []; } }

    // Ask for a body. lod 0 full (with `whole`: also its one-mesh form for instancing), 1 mid, 2 far.
    // urgent puts it at the head of the queue. Returns true if it is there already.
    want(id, lod, { whole = false, urgent = false } = {}) {
        if (whole ? hasWhole(id, lod) && isBuilt(id, lod) : isBuilt(id, lod)) {
            // (asked for again: still wanted. Marked as used every few hundred asks, not every one:
            // the traffic asks for every car near, every frame)
            if (lod === 0) { const n = ++this.asks; if (!(n - (this.touched.get(id) || -1e9) < 240)) { this.touched.set(id, n); touchBody(id); } }
            return true;
        }
        const key = id + ':' + lod;
        if (this.pending.has(key)) {
            if (urgent) { const i = this.queue.findIndex((j) => j.key === key); if (i > 0) this.queue.unshift(this.queue.splice(i, 1)[0]); }
            return false;
        }
        this.pending.add(key);
        const job = { id, lod, whole: whole || lod === 0, key };
        if (urgent) this.queue.unshift(job); else this.queue.push(job);
        this.start();
        this.pump();
        return false;
    }
    // A body kit (bodykit.js) for a model: cb({ panel: geometry }) when it is grown (in the
    // worker; without one, on the main thread at the next tick).
    wantKit(id, kit, panels, cb) {
        this.queue.unshift({ id, lod: -1, kit, panels, cb, key: 'kit:' + Math.random() });
        this.start();
        this.pump();
    }
    pump() {
        if (!this.worker || !this.ready || this.busy || !this.queue.length) return;
        const job = this.queue.shift();
        if (job.kit) { this.busy = true; this.inFlight = job; this.worker.postMessage({ id: job.id, kit: job.kit, panels: job.panels }); return; }
        if (isBuilt(job.id, job.lod) && (!job.whole || hasWhole(job.id, job.lod))) { this.pending.delete(job.key); this.pump(); return; }
        this.busy = true; this.inFlight = job;
        this.worker.postMessage({ id: job.id, lod: job.lod, whole: job.whole });
    }
    // Without a worker: grow what is asked for on the main thread, at most `ms` of it a call (the small ones
    // first; a full body only when `full` allows it, since one takes longer than a frame).
    tick(ms = 4, full = true) {
        if (this.worker || !this.queue.length) { if (!this.worker) this.wake(); return; }
        const t0 = performance.now();
        while (this.queue.length && performance.now() - t0 < ms) {
            let i = this.queue.findIndex((j) => j.lod > 0 || j.kit);
            if (i < 0) { if (!full) break; i = 0; }
            const job = this.queue.splice(i, 1)[0];
            this.pending.delete(job.key);
            if (job.kit) { job.cb(buildKit(job.id, job.kit, job.panels)); continue; }
            const t1 = performance.now();
            buildBody(job.id, job.lod);
            if (job.whole) wholeBody(job.id, job.lod);
            this.syncBuilds++; this.syncMs += performance.now() - t1;
            if (job.lod === 0) break;
        }
        this.wake();
    }
    // resolves when everything asked for so far has arrived
    idle() {
        if (!this.queue.length && !this.busy) return Promise.resolve();
        return new Promise((resolve) => this.waiters.push(resolve));
    }
    // resolves when no far body is still waiting to be grown
    idleFar() {
        const left = () => this.queue.some((j) => j.lod === 2) || (this.inFlight && this.inFlight.lod === 2);
        if (!left()) return Promise.resolve();
        return new Promise((resolve) => { const t = setInterval(() => { if (!this.worker) this.tick(8, false); if (!left()) { clearInterval(t); resolve(); } }, 30); });
    }
    get waiting() { return this.queue.length + (this.busy ? 1 : 0); }
}

export const prebuild = new Prebuild();

// Round 20 (drive): a car that is about to become a physics car (a traffic car the player is closing on, a parked
// car about to be hit). Its full body is asked for in the worker now, at the head of the queue, so that waking it
// finds the body there: with it a physics car is made in 3 to 12 ms, without it the body was grown in the frame of
// the contact, 98 to 174 ms measured. what: a kind ('saloon'), or anything with a .kind (a traffic agent, a parked
// car, a Car). Returns true when the body is ready. Cheap to call every frame for the same car; the 26 most
// recently asked-for bodies are kept (vehicles/carbody.js KEEP_FULL). Also on the game: game.prewake(what).
const PREWAKE = { whole: false, urgent: true };
export function prewake(what) {
    const kind = typeof what === 'string' ? what : what && what.kind;
    if (!kind) return false;
    return prebuild.want(kind === 'police' ? 'police' : kind, 0, PREWAKE);
}
threads.add('car bodies', () => ({ mode: prebuild.worker && prebuild.ready ? 'worker' : 'main', built: prebuild.done, onMain: prebuild.syncBuilds, mainMs: Math.round(prebuild.syncMs) }));
