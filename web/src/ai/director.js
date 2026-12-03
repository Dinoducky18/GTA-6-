// Round 20 (AI): what the traffic, the people, the police and the officers share. One system, first in the frame:
//
//   the worker     one Web Worker for all the AI's planning (ai/worker/link.js): the traffic's decisions, routes, the
//                  police's plan, sight lines. With no worker the same code runs here, asked less often.
//   the grids      a spatial hash of the people on the street and one of the traffic cars, rebuilt once a frame
//                  (ai/grid.js): "who is near this place" without looking at everybody
//   sight lines    asked in batches over a snapshot of the walls round the player (ai/worker/sight.js): a patrol car
//                  asks "can I see him, is there a wall ahead" and reads the answer of a frame or two ago
//   the plan       twice a second the patrol cars are told who chases, who cuts off, who boxes in, who searches where,
//                  with the way there (ai/worker/planner.js)
//
// Nothing is allocated in a frame: the lists and buffers are kept and filled again.

import { AiLink } from './worker/link.js';
import { BrainClient } from './worker/client.js';
import { graphOf } from './worker/brain.js';
import { PIN, PU, PO } from './worker/planner.js';
import { SC, SQ, packColliders } from './worker/sight.js';
import { Grid } from './grid.js';
import { AI, installTuning } from './tuning.js';
import { ROAD_BY_ID } from '../world/plan.js';
import { threads } from '../core/threads.js';

const SLOTS = 96;            // sight lines asked at once (a patrol car has four: the player, ahead, left, right)
const SNAP_R = 200;          // the walls within this of the player are in the snapshot
const SNAP_CAP = 12000;

// (a number that changes when any number of AI.police or AI.traffic does: nothing is made to work it out)
function tuneSum() {
    let s = 0, k = 1;
    for (const key in AI.police) { const v = AI.police[key]; if (typeof v === 'number') s += v * (k++ * 0.37 + 1); else if (v && v.length) for (let i = 0; i < v.length; i++) s += v[i] * (k++ * 0.37 + 1); }
    for (const key in AI.traffic) { const v = AI.traffic[key]; if (typeof v === 'number') s += v * (k++ * 0.37 + 1); }
    return s;
}

export class AiDirector {
    constructor(game) {
        this.game = game;
        this.perfName = 'ai director';
        this.tune = installTuning(game);
        const graph = graphOf(game.world.plan, ROAD_BY_ID);
        this.link = new AiLink(graph, AI);
        this.brain = new BrainClient(this.link, game.net);
        this.frame = 0;
        // ---- the grids
        this.pedGrid = new Grid(8, 1024); this.pedRef = []; this.pedX = new Float32Array(512); this.pedZ = new Float32Array(512);
        this.carGrid = new Grid(16, 512); this.carRef = []; this.carX = new Float32Array(256); this.carZ = new Float32Array(256);
        this.near = new Int32Array(256);       // (the answers of a question; whoever asks reads them at once)
        // ---- sight lines
        const S = this.sight = {
            q: new Float32Array(SLOTS * SQ), want: new Uint8Array(SLOTS), used: new Uint8Array(SLOTS), val: new Float32Array(SLOTS).fill(1), at: new Int32Array(SLOTS).fill(-1e6),
            busy: false, free: [], seq: 0, asked: -1e6, nWant: 0, firstWant: 0, rayMs: 0.012,
            snapBusy: false, snapFree: [new Float32Array(SNAP_CAP * SC), new Float32Array(SNAP_CAP * SC)], snapAt: -1e9, snapX: 1e9, snapZ: 1e9, snapOk: false, cx: 0, cz: 0, cols: 0,
            stats: { rays: 0, local: 0, snaps: 0, ms: 0, snapMs: 0 },
        };
        for (let k = 0; k < 2; k++) S.free.push({ q: new Float32Array(SLOTS * SQ), out: new Float32Array(SLOTS), slots: new Int32Array(SLOTS) });
        this.link.on('sight', (m) => {
            S.busy = false; S.free.push({ q: m.q, out: m.out, slots: m.slots });
            S.stats.ms = m.ms || 0;
            for (let i = 0; i < m.n; i++) { const s = m.slots[i]; if (S.used[s]) { S.val[s] = m.out[i]; S.at[s] = this.frame; } }
        });
        this.link.on('cols', (m) => { S.snapBusy = false; S.snapOk = true; if (m.c && S.snapFree.length < 2) S.snapFree.push(m.c); });
        // ---- the police's plan
        const Pn = this.plan = { busy: false, free: [], units: [[], []], seq: 0, t: 0, onPlan: null, stats: { plans: 0, ms: 0 } };
        for (let k = 0; k < 2; k++) Pn.free.push({ inp: new Float32Array(PIN + 24 * PU), out: new Float32Array(24 * PO), paths: new Int32Array(2048) });
        this.link.on('plan', (m) => {
            Pn.busy = false; Pn.free.push({ inp: m.inp, out: m.out, paths: m.paths });
            Pn.stats.plans++; Pn.stats.ms = m.ms || 0;
            if (Pn.onPlan) Pn.onPlan(Pn.units[m.seq & 1], m.n, m.out, m.paths, m.pn);
        });
        // ---- single routes (a patrol car the plan does not cover)
        this.routes = new Map(); this.routeSeq = 0;
        this.link.on('route', (m) => {
            const h = this.routes.get(m.id);
            this.routes.delete(m.id);
            if (!h || !h.path) return;
            const n = Math.min(m.path.length, h.path.length);
            for (let k = 0; k < n; k++) h.path[k] = m.path[k];
            h.pathLen = n; h.wp = n > 1 ? 1 : 0;
        });
        this.link.onFail(() => {
            this.routes.clear();
            S.busy = false; S.snapBusy = false; S.snapOk = false; Pn.busy = false;
            while (S.free.length < 2) S.free.push({ q: new Float32Array(SLOTS * SQ), out: new Float32Array(SLOTS), slots: new Int32Array(SLOTS) });
            while (S.snapFree.length < 2) S.snapFree.push(new Float32Array(SNAP_CAP * SC));
            while (Pn.free.length < 2) Pn.free.push({ inp: new Float32Array(PIN + 24 * PU), out: new Float32Array(24 * PO), paths: new Int32Array(2048) });
        });
        threads.add('ai planning', () => ({ mode: this.link.threaded && this.brain.useWorker ? 'worker' : 'main', worker: this.link.threaded ? 'ready' : 'none', ms: Pn.stats.ms + S.stats.ms, plans: Pn.stats.plans, rays: S.stats.rays, snapshots: S.stats.snaps, walls: S.cols }));
        // (the numbers the worker plans by follow ai/tuning.js: sent again when they have been changed)
        this.tuneSent = tuneSum(); this.tuneT = 0;
    }

    // ------------------------------------------------------------------ the frame
    update(dt, game) {
        this.frame++;
        // the people on the street
        const peds = game.peds;
        if (peds) {
            const list = peds.list, n = list.length, ref = this.pedRef;
            if (this.pedX.length < n) { this.pedX = new Float32Array(n * 2); this.pedZ = new Float32Array(n * 2); }
            const X = this.pedX, Z = this.pedZ, G = this.pedGrid;
            G.begin(n); ref.length = n;
            for (let i = 0; i < n; i++) { const p = list[i]; ref[i] = p; X[i] = p.x; Z[i] = p.z; G.add(i, p.x, p.z); }
        }
        // the traffic
        const tr = game.traffic;
        if (tr) {
            const list = tr.agents, n = list.length, ref = this.carRef;
            if (this.carX.length < n) { this.carX = new Float32Array(n * 2); this.carZ = new Float32Array(n * 2); }
            const X = this.carX, Z = this.carZ, G = this.carGrid;
            G.begin(n); ref.length = n;
            for (let i = 0; i < n; i++) { const a = list[i]; ref[i] = a; X[i] = a.x; Z[i] = a.z; G.add(i, a.x, a.z); }
        }
        // (someone is asking for sight lines: a chase is on, and the worker is being talked to anyway)
        this.brain.chase = this.frame - this.sight.asked < 240;
        this.flushSight(game);
        // everything asked of the worker (the cars, the plan, sight lines) goes as one message: when the cars are in it
        // (about fifteen times a second), or when something else has waited a few frames
        const L = this.link;
        if (L.waiting) { if (!this.waitFrom) this.waitFrom = this.frame; if (this.brain.busy || this.frame - this.waitFrom >= AI.tiers.flushFrames) { L.flush(); this.waitFrom = 0; } } else this.waitFrom = 0;
        // (a changed number of ai/tuning.js reaches the worker within a second)
        this.tuneT -= dt;
        if (this.tuneT <= 0) {
            this.tuneT = 1;
            const s = tuneSum();
            if (s !== this.tuneSent) { this.tuneSent = s; this.link.send({ k: 'tune', tune: { police: AI.police, traffic: AI.traffic } }); }
        }
    }

    // the people within r of (x, z): their indices into this.pedRef, in this.near; returns how many (the caller checks
    // the distance, and that the person is still about: p.gone)
    pedsNear(x, z, r) { return this.pedGrid.near(x, z, r, this.near); }
    carsNear(x, z, r) { return this.carGrid.near(x, z, r, this.near); }
    // is a traffic car within r of (x, z)? (but: one not to count)
    carWithin(x, z, r, but = null) {
        const k = this.carGrid.near(x, z, r, this.near), ref = this.carRef, r2 = r * r;
        for (let i = 0; i < k; i++) { const a = ref[this.near[i]]; if (a === but || a.tick < 0) continue; const dx = a.x - x, dz = a.z - z; if (dx * dx + dz * dz < r2) return true; }
        return false;
    }

    // ------------------------------------------------------------------ sight lines
    sightSlot() { const S = this.sight; for (let i = 0; i < SLOTS; i++) if (!S.used[i]) { S.used[i] = 1; S.val[i] = 1; S.want[i] = 0; S.at[i] = -1e6; return i; } return -1; }
    sightFree(slot) { const S = this.sight; if (slot >= 0) { if (S.want[slot]) { S.want[slot] = 0; if (S.nWant > 0) S.nWant--; } S.used[slot] = 0; } }
    // Ask (again) how far the line from a to b gets before a wall at least minH high (0..1; 1: clear). The answer of the
    // last time this slot was asked is returned now; this question's answer is there in a frame or two.
    sightAsk(slot, ax, ay, az, bx, by, bz, minH) {
        const S = this.sight;
        if (slot < 0) return this.game.world.colliders.raycast(ax, ay, az, bx, by, bz, minH);
        const o = slot * SQ, q = S.q;
        q[o] = ax; q[o + 1] = ay; q[o + 2] = az; q[o + 3] = bx; q[o + 4] = by; q[o + 5] = bz; q[o + 6] = minH;
        if (!S.want[slot]) { if (!S.nWant++) S.firstWant = this.frame; S.want[slot] = 1; }
        S.asked = this.frame;
        return S.val[slot];
    }
    sightVal(slot) { return slot < 0 ? 1 : this.sight.val[slot]; }
    // (frames since the slot's answer came; a big number when it never has)
    sightAge(slot) { return slot < 0 ? 0 : this.frame - this.sight.at[slot]; }

    flushSight(game) {
        const S = this.sight;
        if (this.frame - S.asked > 240) { S.snapOk = false; return; }       // nobody is asking: no snapshot is kept up
        // (in the worker when the traffic's decisions are going there: ai/worker/client.js decides whether that pays)
        // (and not for the one message that is sent now and then to learn what a message costs)
        const cols = game.world.colliders, threaded = this.link.threaded && this.brain.useWorker && this.brain.run >= 2;
        const P = game.playerPos();
        if (!threaded) S.snapOk = false;
        if (threaded) {
            // the snapshot of the walls: every two and a half seconds, or when the player has gone 45 m
            const now = game.realTime;
            if (!S.snapBusy && S.snapFree.length && (now - S.snapAt > 2.5 || (P.x - S.snapX) ** 2 + (P.z - S.snapZ) ** 2 > 2025 || !S.snapOk)) {
                const t0 = performance.now();
                const c = S.snapFree.pop();
                const n = packColliders(cols.query(P.x, P.z, SNAP_R), c);
                S.snapAt = now; S.snapX = P.x; S.snapZ = P.z; S.cols = n; S.snapBusy = true; S.stats.snaps++;
                // (what the answers of the next frames are measured against is the new middle: lines within SNAP_R - 8 of it)
                S.cx = P.x; S.cz = P.z;
                this.link.send({ k: 'cols', c, n }, [c.buffer]);
                S.stats.snapMs = performance.now() - t0;
            }
        }
        // the questions: with whatever else is going to the worker this frame, or on their own when they have waited a frame
        if (!S.nWant) return;
        const batch = this.brain.busy || this.frame - S.firstWant >= AI.tiers.flushFrames;
        let set = null, n = 0, left = 0, nLocal = 0;
        const tq = performance.now();
        const lim = (SNAP_R - 8) * (SNAP_R - 8);
        for (let s = 0; s < SLOTS; s++) {
            if (!S.want[s]) continue;
            const o = s * SQ, q = S.q;
            const inside = threaded && S.snapOk && (q[o] - S.cx) ** 2 + (q[o + 2] - S.cz) ** 2 < lim && (q[o + 3] - S.cx) ** 2 + (q[o + 5] - S.cz) ** 2 < lim;
            if (!inside) {
                // no worker, or a line outside the snapshot: looked at here
                S.want[s] = 0;
                S.val[s] = cols.raycast(q[o], q[o + 1], q[o + 2], q[o + 3], q[o + 4], q[o + 5], q[o + 6]);
                S.at[s] = this.frame; S.stats.local++; nLocal++;
                continue;
            }
            if (S.busy || !batch) { left++; continue; }            // (the last batch is not back, or nothing else is going: this one waits a frame)
            if (!set) { set = S.free.pop(); if (!set) { left++; continue; } }
            const t = n * SQ;
            for (let k = 0; k < SQ; k++) set.q[t + k] = q[o + k];
            set.slots[n++] = s; S.want[s] = 0;
        }
        if (set) {
            if (n) { S.busy = true; S.stats.rays += n; this.link.send({ k: 'sight', q: set.q, out: set.out, slots: set.slots, n, seq: ++S.seq }, [set.q.buffer, set.out.buffer, set.slots.buffer]); }
            else S.free.push(set);
        }
        S.nWant = left;
        if (left && n) S.firstWant = this.frame;
        // (what a chase's sight lines cost when looked at here: the worker is used when that is more than a message)
        if (nLocal && !threaded) { const per = (performance.now() - tq) / nLocal; S.rayMs += (per - S.rayMs) * 0.05; this.brain.chaseMs = S.rayMs * 6 + 0.03; }
    }

    // The way by road from (ax, az) to (bx, bz), found in the worker: written into holder.path (an Int32Array of
    // junction ids), holder.pathLen and holder.wp when it comes.
    routeTo(holder, ax, az, bx, bz) {
        const id = ++this.routeSeq;
        if (this.routes.size > 64) this.routes.clear();
        this.routes.set(id, holder);
        this.link.send({ k: 'route', id, ax, az, bx, bz });
    }

    // ------------------------------------------------------------------ the police's plan
    // units: the patrol cars ({ car, id, hold, empty, block, sees, pursue, tnode, needWay }); fn(units, n, out, paths, pn)
    // is called with the plan (PO numbers a car, ai/worker/planner.js) when it comes: at once without a worker.
    askPlan(police, P, pv, fn) {
        const Pn = this.plan;
        if (Pn.busy) return false;
        const set = Pn.free.pop();
        if (!set) return false;
        const units = police.units, n = Math.min(units.length, 24);
        const seq = ++Pn.seq, snap = Pn.units[seq & 1];
        snap.length = n;
        const inp = set.inp;
        inp[0] = P.x; inp[1] = P.z; inp[2] = pv.x; inp[3] = pv.z; inp[4] = police.wanted; inp[5] = police.seen ? 1 : 0;
        inp[6] = police.lastSeen.x; inp[7] = police.lastSeen.z; inp[8] = police.lostFor ?? police.seenTimer; inp[9] = n; inp[10] = this.game.realTime;
        inp[11] = police.lastVel ? police.lastVel.x : 0; inp[12] = police.lastVel ? police.lastVel.z : 0; inp[13] = police.gunCrime ? 1 : 0;
        // (no worker: at most two new ways a plan, so that a plan is never a long frame)
        const threaded = this.link.threaded && this.brain.useWorker && this.brain.run >= 2;
        inp[14] = threaded ? 0 : 2; inp[15] = 0;
        for (let i = 0; i < n; i++) {
            const u = units[i], o = PIN + i * PU, c = u.car.group.position;
            snap[i] = u;
            inp[o] = c.x; inp[o + 1] = c.z; inp[o + 2] = u.car.yaw || 0; inp[o + 3] = u.car.speed || 0;
            inp[o + 4] = (!u.hold && !u.empty && !u.block && u.pursue !== false ? 1 : 0) | (u.sees ? 2 : 0) | (u.needWay ? 4 : 0);
            inp[o + 5] = u.tnode ?? -1; inp[o + 6] = u.id || 0; inp[o + 7] = 0;
        }
        Pn.onPlan = fn;
        if (threaded) { Pn.busy = true; this.link.send({ k: 'plan', inp, out: set.out, paths: set.paths, n, seq }, [inp.buffer, set.out.buffer, set.paths.buffer]); }
        else this.link.sendLocal({ k: 'plan', inp, out: set.out, paths: set.paths, n, seq });
        return true;
    }
}
