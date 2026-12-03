// The game's background threads (Web Workers) in one place: whether workers may be used,
// and a report of who is working where (game.threads.report(), the performance report and
// web/test/perf_threads.mjs read it).
//
// Every worker of the game is made from the page's own script (a Blob URL), so the single
// HTML file works from file:// with nothing else. Each has a fallback that runs the same
// code on the main thread: when the browser has no workers, when making one fails, when it
// reports an error, and when window.__NH_NOWORKERS is set (a test switch: the game must
// behave the same either way).
//
//   import { workersAllowed, threads } from '../core/threads.js';
//   if (workersAllowed()) ... new Worker(url) ...
//   threads.add('traffic', () => ({ mode: 'worker', ms: 0.1 }));

export function workersAllowed(kind = '') {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return false;
    if (typeof window !== 'undefined' && window.__NH_NOWORKERS) return false;
    // (the Mini edition runs everything on the main thread: each worker is a second copy of the code it needs, in memory;
    // round 15: except the car bodies - grown on the main thread, one is a frame of 100-200 ms on a Celeron laptop)
    // (round 20: and the soft bodies, the player's car's physics: 165 kB of text in a thread of its own, and the main
    // thread of the weakest computers is the one that has nothing to spare)
    if (typeof window !== 'undefined' && window.__NH_EDITION === 'mini' && kind !== 'car' && kind !== 'soft') return false;
    return true;
}

// name -> () => { mode: 'worker' | 'main', ...numbers }
const entries = new Map();

export const threads = {
    add(name, info) { entries.set(name, info); },
    remove(name) { entries.delete(name); },
    report() {
        const out = {};
        for (const [name, info] of entries) {
            try { out[name] = info(); } catch (e) { out[name] = { mode: '?' }; }
        }
        return out;
    },
    text() {
        const r = this.report();
        return Object.keys(r).map((k) => `${k}: ${r[k].mode}${r[k].ms !== undefined ? ` ${(+r[k].ms).toFixed(2)} ms` : ''}`).join(', ');
    },
};
