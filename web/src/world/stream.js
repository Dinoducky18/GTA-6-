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
// The way the camera looks counts too (round 9, world/visibility.js viewWedge): the
// chunks in front of the camera are built first; a chunk behind it, beyond the nearest
// ring (NEAR_RING: always fully built, for physics, collisions and the traffic and
// people round the player), is not raised to full detail while it stays behind (one
// already at full detail keeps it to the usual radius); and in front, on High and
// Ultra, full detail reaches one chunk further (fullFront), kept for HOLD_MS after the
// chunk was last in view (a glance back and forth does not build it again). Behind the camera nothing is
// unloaded that the camera could turn back to: a turn takes a fifth of a second, a
// chunk takes many frames to build, so "unrendered behind the player" means not drawn
// (render/instcull.js leaves out whatever is outside the view) and not upgraded, never
// "gone". The time spent a frame (BUDGET_MS) is the same as before.
//
// stats (window.__NH_stream): the time each update took, the longest, how many chunks
// are at each level.

import { inWedge } from './visibility.js';
import { MINI } from '../core/edition.js';
const byPri = (a, b) => (a.pri < b.pri ? -1 : a.pri > b.pri ? 1 : 0);

// (r15 polish) Loading ahead of travel (Full and Light): the camera's speed and direction, smoothed, give a lead point
// LEAD_S seconds ahead (at most LEAD_MAX metres); chunks near it are built first and to full detail as if the camera were
// there already, so a fast drive meets chunks that are ready instead of chunks being built in front of it.
const LEAD_S = 2.5, LEAD_MAX = 260;

const NONE = 0, STAGE1 = 1, BUILT = 2, PLANTED = 3, SIL = 4, FULL = 5;
const BUDGET_MS = 2.5;
export const FULL_CHUNKS = 2;
export const SIL_CHUNKS = 6;
const GROUND_REACH = 3.2;        // chunks (640 m): within this of the camera or of the lead point a chunk's roads are attached before anything else
const NEAR_RING = 1.6;          // chunks (200 m) round the camera kept fully built whatever the way it looks
const HOLD_MS = 6000;           // a chunk out of view this long beyond the usual full radius goes down to the silhouette
const TURN_COS = Math.cos(0.26); // the camera turned this much (15 degrees) since the last scan: scanned again

export class Stream {
    constructor(city) {
        this.city = city;
        this.C0 = city.C;
        this.S = this.C0.CHUNK;
        this.chunks = new Map();
        this.want = [];
        this.drop = [];
        this.lastX = 1e9; this.lastZ = 1e9; this.lastF = -1; this.lastS = -1;
        this.view = null; this.lastFx = 0; this.lastFz = 0; this.lastAll = true; this.lastT = 0; this.fullFront = 0; this.lastFF = -1;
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
            r = { ci, cj, key, state: NONE, ch: null, land: this.C0.chunkHasLand(ci, cj), cx: (ci + 0.5) * this.S, cz: (cj + 0.5) * this.S, d: 0, level: 0, pri: 0, seen: 0 };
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

    // Round 20 (ground not drawn): one piece of work towards the roads of the chunks round the camera and ahead of
    // it being on screen: the chunk's cells are built, then its roads and paved ground attached, before its
    // buildings, trees and props, and before anything of a chunk further away. False: every chunk within reach
    // has its ground. (this.gwant: the wanted chunks within GROUND_REACH of the camera or of the lead point, nearest first.)
    groundWork() {
        const list = this.gwant;
        while (this.gcursor < list.length) {
            const r = list[this.gcursor];
            if (r.level < 1 || (r.ch && r.ch.groundDone) || r.state >= SIL) { this.gcursor++; continue; }
            if (r.state < BUILT) { this.kind = 'ground first: cells'; this.build(r); return true; }
            this.kind = 'ground first: roads';
            this.city.attachGround(r.ch);
            // (the land's own chunk record is on screen from here on as far as its ground goes: lower() frees it)
            if (r.ch.groundDone) this.gcursor++;
            return true;
        }
        return false;
    }

    // Round 20 (ground not drawn): the roads of the chunks right round (x, z), now, whatever the budget: for the frames
    // after the player has been put down somewhere else (fast travel, a respawn, a loaded game) while the camera, which
    // the streaming follows, has not arrived yet. The road under the car was missing for up to 20 frames there.
    // Cheap once it is done (nine chunks looked at). Returns the pieces of work done.
    ensureGround(x, z) {
        const S = this.S, ci = Math.floor(x / S), cj = Math.floor(z / S);
        // (and kept, though far from the camera, until the game says the camera has had time to arrive: scan())
        this.keepX = x; this.keepZ = z; this.keepOn = true;
        let n = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
            const r = this.chunk(ci + di, cj + dj);
            if (!r.land || r.state >= SIL || (r.ch && r.ch.groundDone)) continue;
            if (Math.hypot(r.cx - x, r.cz - z) > S * 1.25) continue;
            while (!this.build(r)) n++;
            while (!this.city.attachGround(r.ch)) n++;
            n++;
        }
        if (n) this.note('ground first: after a jump', 0);
        return n;
    }

    // Take a chunk down to a level: 1 leaves the silhouette, 0 takes everything off the
    // screen but keeps what was built (for the trees of the chunks next to it), -1 frees
    // everything.
    lower(r, level) {
        if (r.state === FULL) { this.city.detachFull(r.ch); r.state = SIL; this.stats.full--; }
        else if (r.state === SIL && r.ch.fullStep) { this.city.detachFull(r.ch); }      // (was on its way up)
        if (level >= 1) return;
        if (r.state === SIL) { this.city.detachSil(r.ch); this.stats.sil--; r.state = PLANTED; }
        else if (r.ch && (r.ch.silStep || r.ch.groundRanges)) this.city.detachSil(r.ch);
        if (level >= 0) return;
        r.ch = null; r.state = NONE;
    }

    // What is wanted round (cx, cz): full within `full` metres, the silhouette within
    // `sil`, built one chunk further out (for the trees of the chunks inside).
    scan(cx, cz, full, sil) {
        const S = this.S, view = this.view, now = performance.now();
        const front = Math.max(full, this.fullFront || full), near = Math.min(full, S * NEAR_RING);
        const lx = cx + (this.leadX || 0), lz = cz + (this.leadZ || 0), lead = !!(this.leadX || this.leadZ);
        const outer = Math.max(sil, front) + S * 1.5;
        const i0 = Math.floor((cx - outer) / S), i1 = Math.floor((cx + outer) / S);
        const j0 = Math.floor((cz - outer) / S), j1 = Math.floor((cz + outer) / S);
        const want = this.want;
        want.length = 0;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const r = this.chunk(i, j);
            if (!r.land) continue;
            r.d = Math.hypot(r.cx - cx, r.cz - cz);
            if (r.d > outer) continue;
            const seen = !view || inWedge(view, r.cx, r.cz, S * 0.75);
            if (seen) r.seen = now;
            // (r15 polish: ahead of travel, a chunk counts as near as it is to the lead point)
            // (only full detail and the order: the silhouette's reach is as before, its shared buffers are sized for it)
            const d = lead ? Math.min(r.d, Math.hypot(r.cx - lx, r.cz - lz) + S * 0.5) : r.d, ds = r.d;
            // the nearest ring as before; in front further on High and Ultra; behind, no new full detail
            r.level = d < near ? (d < full ? 2 : ds < sil ? 1 : 0)
                : seen ? (d < front ? 2 : ds < sil ? 1 : 0)
                : (d < full && r.state === FULL ? 2 : ds < sil ? 1 : 0);
            // what is in front first, then the rest (the nearest ring before all)
            r.pri = d < near ? d * 0.5 : seen ? d : d * 2 + S * 2;
            want.push(r);
        }
        want.sort(byPri);      // (round 23: an answer of -1, 0 or 1, not a fraction: no number object for each comparison)
        this.cursor = 0;
        // (round 20) the chunks whose ground comes first: near the camera or the lead point, in the same order
        const gw = this.gwant || (this.gwant = []);
        gw.length = 0;
        for (let i = 0; i < want.length; i++) { const r = want[i]; if (r.level >= 1 && Math.min(r.d, lead ? Math.hypot(r.cx - lx, r.cz - lz) : 1e9) < GROUND_REACH * S) gw.push(r); }
        this.gcursor = 0;
        // step down what has fallen behind (with some slack, so that a chunk on the edge
        // is not built and dropped by turns)
        this.drop.length = 0;
        for (const r of this.chunks.values()) {
            const d0 = Math.hypot(r.cx - cx, r.cz - cz);
            // (r15 polish: what was built for the lead point is kept while the lead point is near it)
            const d = lead ? Math.min(d0, Math.hypot(r.cx - lx, r.cz - lz) + S * 0.5) : d0;
            // (the record of a chunk with nothing built, far away, is forgotten: the map
            // of records would otherwise grow with every chunk ever passed)
            if (r.state === NONE) { if (d0 > outer + S * 4) this.chunks.delete(r.key); continue; }
            // (round 20: the ground built round the player after a jump stays while the camera is on its way: ensureGround)
            if (this.keepOn && Math.abs(r.cx - this.keepX) < S * 1.8 && Math.abs(r.cz - this.keepZ) < S * 1.8) continue;
            if (d0 > sil + S * 2.6) this.drop.push(r, -1);
            // (what is on screen goes sooner: the roads' shared buffer is sized for it)
            else if ((r.state >= SIL || (r.ch && (r.ch.silStep || r.ch.groundRanges))) && d0 > sil + S * 1.2) this.drop.push(r, 0);
            // (full detail is kept to the front radius while in view or lately seen, then to the usual one, with the same slack as before)
            else if (r.state === FULL && d > (now - r.seen < HOLD_MS ? front : full) + S * 0.8) this.drop.push(r, 1);
        }
    }

    // full, sil: the two radii in metres. budget: milliseconds this call may take.
    // view: the camera's wedge on the ground (world/visibility.js viewWedge), or null (all
    // round: the title screen, tools); fullFront: how far full detail reaches in front.
    update(cx, cz, full, sil, budget = this.budget, view = null, fullFront = full) {
        const t0 = performance.now();
        const moved = Math.hypot(cx - this.lastX, cz - this.lastZ);
        const jumped = moved > 500;
        // (r15 polish) the camera's velocity, smoothed over about a second, for the lead point (none in Mini, after a jump, or slow)
        if (!MINI) {
            const dt = this.velT ? (t0 - this.velT) / 1000 : 0;
            if (dt > 0 && dt < 0.5 && this.velX !== undefined) {
                const k = Math.min(1, dt * 1.5), vx = (cx - this.velX) / dt, vz = (cz - this.velZ) / dt;
                if (Math.abs(vx) + Math.abs(vz) < 400) { this.vx = (this.vx || 0) + (vx - (this.vx || 0)) * k; this.vz = (this.vz || 0) + (vz - (this.vz || 0)) * k; }
            } else if (dt >= 0.5) { this.vx = 0; this.vz = 0; }
            this.velX = cx; this.velZ = cz; this.velT = t0;
            const sp = Math.hypot(this.vx || 0, this.vz || 0);
            const L = sp > 8 ? Math.min(LEAD_MAX, sp * LEAD_S) : 0;
            this.leadX = L ? this.vx / sp * L : 0; this.leadZ = L ? this.vz / sp * L : 0;
        }
        this.view = view; this.fullFront = fullFront;
        // (scanned again when the camera has turned, and every second: what has been out of view long enough goes down)
        const turned = view ? (view.all !== this.lastAll || (!view.all && view.fx * this.lastFx + view.fz * this.lastFz < TURN_COS)) : !this.lastAll;
        if (moved > 25 || full !== this.lastF || sil !== this.lastS || fullFront !== this.lastFF || turned || t0 - this.lastT > 1000) {
            this.lastX = cx; this.lastZ = cz; this.lastF = full; this.lastS = sil; this.lastFF = fullFront; this.lastT = t0;
            this.lastAll = !view || view.all; if (view && !view.all) { this.lastFx = view.fx; this.lastFz = view.fz; }
            this.scan(cx, cz, full, sil);
        }
        const want = this.want, st = this.stats, drop = this.drop;
        // after a jump: everything close by, now
        const near = jumped ? Math.min(full, 300) : -1;
        // (round 31: the frame budget, core/spread.js, said this frame is heavy: the building work waits for the next one)
        if (!(budget > 0) && !jumped) { st.last = 0; st.waited = (st.waited || 0) + 1; st.known = this.chunks.size; return; }
        let steps = 0;
        for (;;) {
            if (drop.length) {
                const lv = drop.pop(), r = drop.pop(), a = performance.now();
                this.lower(r, lv); steps++;
                this.note(lv > 0 ? 'release: full detail' : lv === 0 ? 'release: off screen' : 'release: all', performance.now() - a);
            }
            else if (this.gwant && this.gcursor < this.gwant.length && (() => { const a = performance.now(); if (!this.groundWork()) return false; steps++; this.note(this.kind, performance.now() - a); return true; })()) { /* a piece of ground first */ }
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

    // Round 20 (the window hidden for a while, game.releaseMemory): everything beyond the nearest ring round (cx, cz) is
    // freed, as if the camera had gone far away; the next update() builds what is wanted again, within its budget.
    // Returns the number of chunks let go.
    release(cx, cz) {
        const keep = this.S * (NEAR_RING + 0.75);
        let n = 0;
        for (const r of this.chunks.values()) {
            if (r.state === NONE || Math.hypot(r.cx - cx, r.cz - cz) < keep) continue;
            this.lower(r, -1); n++;
        }
        this.drop.length = 0; this.want.length = 0; this.cursor = 0; if (this.gwant) this.gwant.length = 0; this.gcursor = 0;
        this.lastT = 0;         // scanned again at the next update
        return n;
    }

    // Is everything wanted there (nothing left to do round the camera)?
    get idle() { return this.cursor >= this.want.length && !this.drop.length && !(this.gwant && this.gcursor < this.gwant.length); }
}
