// The land is built as the player comes near and released behind them.
//
// It is divided into chunks of 200 m square, keyed by a spatial hash of their place.
// Round the chunk the camera is in:
//   within 2 chunks        full detail: colliders, every prop, signs, near trees, the
//                          scattered clutter, parked cars
//   3 to 6 chunks away     the silhouette level: buildings as plain instanced boxes with
//                          their roofs, tanks and stacks, far trees, the road mesh, lamp glows
//   beyond                 nothing of the chunk: the far ring stands in (world/farring.js)
// (both radii shrink with a short draw distance). Each frame update() spends a few
// milliseconds, never more, on the chunks that are not at their level yet, nearest first:
// building what stands there a few cells at a time (lots.js), then its trees once the
// chunks round it are built, then attaching it piece by piece (city.js). A chunk that has
// fallen behind is detached, its geometry disposed of and its content dropped; it is built
// again, the same, if the player comes back. Only when the camera has jumped (the start
// of a game, a respawn) is the land right round it built at once.
//
// stats (window.__NH_stream): the time each update took, the longest, how many chunks
// are at each level.

const NONE = 0, STAGE1 = 1, BUILT = 2, PLANTED = 3, SIL = 4, FULL = 5;
const BUDGET_MS = 2.5;
export const FULL_CHUNKS = 2;
export const SIL_CHUNKS = 6;

export class Stream {
    constructor(city) {
        this.city = city;
        this.C0 = city.C;
        this.S = this.C0.CHUNK;
        this.chunks = new Map();
        this.want = [];
        this.drop = [];
        this.lastX = 1e9; this.lastZ = 1e9; this.lastF = -1; this.lastS = -1;
        this.cursor = 0;
        this.budget = BUDGET_MS;        // milliseconds a frame
        this.stats = { last: 0, max: 0, sum: 0, n: 0, steps: 0, full: 0, sil: 0, known: 0, longestStep: 0, longestKind: '', over: 0, kinds: {} };
        this.kind = '';
        if (typeof window !== 'undefined') window.__NH_stream = this.stats;
    }

    chunk(ci, cj) {
        const key = (cj + 512) * 1024 + ci + 512;
        let r = this.chunks.get(key);
        if (!r) {
            r = { ci, cj, key, state: NONE, ch: null, land: this.C0.chunkHasLand(ci, cj), cx: (ci + 0.5) * this.S, cz: (cj + 0.5) * this.S, d: 0, level: 0 };
            this.chunks.set(key, r);
        }
        return r;
    }

    // Stage 1 of a chunk, one piece; true when it is built.
    build(r) {
        if (r.state === NONE) { r.ch = this.C0.newChunk(r.ci, r.cj); r.state = STAGE1; }
        if (r.state === STAGE1 && this.C0.stepChunk(r.ch)) r.state = BUILT;
        return r.state >= BUILT;
    }

    // One piece of work towards the level chunk r is wanted at. False: nothing to do.
    work(r) {
        const want = r.level === 2 ? FULL : r.level === 1 ? SIL : BUILT;
        if (r.state >= want) return false;
        this.kind = r.state < BUILT ? 'cells' : r.state === BUILT ? 'plant' : r.state === PLANTED ? this.city.stepKind(r.ch, false) : this.city.stepKind(r.ch, true);
        if (r.state < BUILT) { this.build(r); return true; }
        if (r.state === BUILT) {
            // the chunks round it first: trees look at what they built
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                if (!di && !dj) continue;
                const n = this.chunk(r.ci + di, r.cj + dj);
                if (n.land && n.state < BUILT) { this.kind = 'cells'; this.build(n); return true; }
            }
            this.C0.plantChunk(r.ch);
            r.state = PLANTED;
            return true;
        }
        if (r.state === PLANTED) { if (this.city.attachSil(r.ch)) { r.state = SIL; this.stats.sil++; } return true; }
        if (this.city.attachFull(r.ch)) { r.state = FULL; this.stats.full++; }
        return true;
    }

    // Take a chunk down to a level: 1 leaves the silhouette, 0 takes everything off the
    // screen but keeps what was built (for the trees of the chunks next to it), -1 frees
    // everything.
    lower(r, level) {
        if (r.state === FULL) { this.city.detachFull(r.ch); r.state = SIL; this.stats.full--; }
        else if (r.state === SIL && r.ch.fullStep) { this.city.detachFull(r.ch); }      // (was on its way up)
        if (level >= 1) return;
        if (r.state === SIL) { this.city.detachSil(r.ch); this.stats.sil--; r.state = PLANTED; }
        else if (r.ch && r.ch.silStep) this.city.detachSil(r.ch);
        if (level >= 0) return;
        r.ch = null; r.state = NONE;
    }

    // What is wanted round (cx, cz): full within `full` metres, the silhouette within
    // `sil`, built one chunk further out (for the trees of the chunks inside).
    scan(cx, cz, full, sil) {
        const S = this.S;
        const outer = sil + S * 1.5;
        const i0 = Math.floor((cx - outer) / S), i1 = Math.floor((cx + outer) / S);
        const j0 = Math.floor((cz - outer) / S), j1 = Math.floor((cz + outer) / S);
        const want = this.want;
        want.length = 0;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const r = this.chunk(i, j);
            if (!r.land) continue;
            r.d = Math.hypot(r.cx - cx, r.cz - cz);
            if (r.d > outer) continue;
            r.level = r.d < full ? 2 : r.d < sil ? 1 : 0;
            want.push(r);
        }
        want.sort((a, b) => a.d - b.d);
        this.cursor = 0;
        // step down what has fallen behind (with some slack, so that a chunk on the edge
        // is not built and dropped by turns)
        this.drop.length = 0;
        for (const r of this.chunks.values()) {
            const d = Math.hypot(r.cx - cx, r.cz - cz);
            // (the record of a chunk with nothing built, far away, is forgotten: the map
            // of records would otherwise grow with every chunk ever passed)
            if (r.state === NONE) { if (d > outer + S * 4) this.chunks.delete(r.key); continue; }
            if (d > sil + S * 2.6) this.drop.push(r, -1);
            // (what is on screen goes sooner: the roads' shared buffer is sized for it)
            else if ((r.state >= SIL || (r.ch && r.ch.silStep)) && d > sil + S * 1.2) this.drop.push(r, 0);
            else if (r.state === FULL && d > full + S * 0.8) this.drop.push(r, 1);
        }
    }

    // full, sil: the two radii in metres. budget: milliseconds this call may take.
    update(cx, cz, full, sil, budget = this.budget) {
        const t0 = performance.now();
        const moved = Math.hypot(cx - this.lastX, cz - this.lastZ);
        const jumped = moved > 500;
        if (moved > 25 || full !== this.lastF || sil !== this.lastS) { this.lastX = cx; this.lastZ = cz; this.lastF = full; this.lastS = sil; this.scan(cx, cz, full, sil); }
        const want = this.want, st = this.stats, drop = this.drop;
        // after a jump: everything close by, now
        const near = jumped ? Math.min(full, 300) : -1;
        let steps = 0;
        for (;;) {
            if (drop.length) {
                const lv = drop.pop(), r = drop.pop(), a = performance.now();
                this.lower(r, lv); steps++;
                this.note(lv > 0 ? 'release: full detail' : lv === 0 ? 'release: off screen' : 'release: all', performance.now() - a);
            }
            else {
                if (this.cursor >= want.length) break;
                const r = want[this.cursor];
                const a = performance.now();
                if (!this.work(r)) { this.cursor++; continue; }
                const d = performance.now() - a;
                steps++;
                if (near >= 0 && r.d < near) continue;        // (no budget for what must be there now)
                this.note(this.kind, d);
                if (d > st.longestStep) { st.longestStep = d; st.longestKind = `state ${r.state}, step ${r.ch ? `${r.ch.k}/${r.ch.silStep || 0}/${r.ch.fullStep || 0}` : ''}`; }
            }
            if (performance.now() - t0 >= budget) break;
        }
        const ms = performance.now() - t0;
        st.last = ms; st.steps += steps;
        if (!jumped && budget < 1e6) { st.sum += ms; st.n++; if (ms > st.max) st.max = ms; if (ms > budget + 2) st.over++; }
        st.known = this.chunks.size;
    }

    // The time of one step, by kind (stats.kinds[kind] = [steps, total ms, longest ms]).
    note(kind, ms) {
        const k = this.stats.kinds[kind] || (this.stats.kinds[kind] = [0, 0, 0]);
        k[0]++; k[1] += ms; if (ms > k[2]) k[2] = ms;
    }

    // Is everything wanted there (nothing left to do round the camera)?
    get idle() { return this.cursor >= this.want.length && !this.drop.length; }
}
