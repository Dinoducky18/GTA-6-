// The traffic's decisions, in a form a Web Worker can run (traffic_worker.js) or the main
// thread can run itself when there is no worker (client.js). No three.js, no window, no
// game objects: the road graph comes in once as plain numbers, the cars every frame as
// one Float32Array, and the answers go back as another.
//
// What is decided here, for every car, from a spatial hash of all of them:
//   - who is the car in front (the nearest car ahead in its corridor): the main thread
//     works out the gap from the two cars' positions of its own frame, so a decision a
//     frame old is still exact;
//   - whether it may enter the junction ahead. One at a time on a conflict, first come
//     first served (the time a car reached the line; ties by id), never into a junction
//     whose exit has no room for it (so nobody stops in the box and locks it), and a car
//     turning left at a signal waits for the cars coming the other way;
//   - gridlock: a car that has stood in a junction for over four seconds may pass through
//     the other cars in that junction (they are on rails: better a moment's overlap than
//     a junction locked for good);
//   - whether the opposite lane is clear far enough ahead to overtake a car that has
//     stopped.
// Collisions with what is not traffic (physics cars, the player, people) stay on the main
// thread, which has them.

// The cars in (stride IN): x, z, yaw, v, len, state (0 lane, 1 turn, 2 reverse), edge, dir,
// lane, toEnd (metres to the stop line), node (approached or being crossed; -1 none),
// arm (arriving arm at that node), next edge, next turn (0 straight, 1 right, -1 left, 2
// u-turn), wait (seconds stood still), s (metres along the edge), the speed the driver wants,
// lanes a way on its road, metres to the end of the edge, the lane it should be in for its
// next turn (-1: any).
export const IN = 20;
// The answers out (stride OUT): leader index (-1 none), may enter (0/1), ghost through the
// junction (0/1), opposite lane clear for overtaking (0/1), the lane to change to (-1: stay;
// round 20: round a slower car, or into the lane for the turn ahead, when that lane is clear).
export const OUT = 5;
const CELL = 24;

export class Brain {
    // graph: { nodes: [{ x, z, junction, signal, hx, hz, arms: [4] }], edges: [{ a, b, len, cls, ew }],
    // laneW: [by class] }
    constructor(graph) {
        this.nodes = graph.nodes;
        this.edges = graph.edges;
        this.laneW = graph.laneW;
        // (round 20, ai/tuning.js AI.traffic: when a lane change is advised)
        this.tune = Object.assign({ laneSlowBy: 3, laneClearAhead: 14, laneClearBehind: 9, laneNearJunction: 45 }, graph.tune || {});
        this.arrived = new Map();        // agent id -> time it first asked to enter
        this.arrivedAt = new Map();      // agent id -> the junction it asked at
        this.asked = new Set();
        this.time = 0;
        // spatial hash: cells in a flat open-addressed table of linked lists
        this.cellKey = new Int32Array(4096); this.cellHead = new Int32Array(4096); this.cellUsed = new Uint8Array(4096);
        this.next = new Int32Array(64);
        this.ids = new Float64Array(64);
        // per node, this frame: the cars crossing it and the cars asking (indices, linked)
        this.boxHead = new Map(); this.askHead = new Map();
        this.boxNext = new Int32Array(64); this.askNext = new Int32Array(64); this.room = new Uint8Array(64);
        this.grant = new Uint8Array(64); this.order = new Int32Array(64); this.G = new Int32Array(64); this.R = new Int32Array(64);
        this.stats = { n: 0, ms: 0 };
    }

    slot(key) {
        let h = (Math.imul(key, 0x9E3779B1) >>> 20) & 4095;
        while (this.cellUsed[h] && this.cellKey[h] !== key) h = (h + 1) & 4095;
        return h;
    }

    // ids: the agents' ids (for the order of arrival), n cars in `inp`; writes `out`.
    decide(inp, ids, n, out, dt) {
        const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
        this.time += dt;
        if (this.next.length < n) { const m = Math.max(n, this.next.length * 2); this.next = new Int32Array(m); this.boxNext = new Int32Array(m); this.askNext = new Int32Array(m); this.room = new Uint8Array(m); this.grant = new Uint8Array(m); this.order = new Int32Array(m); this.G = new Int32Array(m); this.R = new Int32Array(m); }
        // 1. the hash
        this.cellUsed.fill(0);
        for (let i = 0; i < n; i++) {
            const o = i * IN;
            const key = (Math.floor(inp[o] / CELL) * 8192 + Math.floor(inp[o + 1] / CELL)) | 0;
            const h = this.slot(key);
            if (!this.cellUsed[h]) { this.cellUsed[h] = 1; this.cellKey[h] = key; this.cellHead[h] = -1; }
            this.next[i] = this.cellHead[h]; this.cellHead[h] = i;
        }
        // 2. junctions: who is in them, who asks to enter
        const box = this.boxHead, ask = this.askHead;
        box.clear(); ask.clear();
        for (let i = 0; i < n; i++) {
            const o = i * IN, node = inp[o + 10];
            if (node < 0) continue;
            const st = inp[o + 5];
            if (st === 1) { const h = box.get(node); this.boxNext[i] = h === undefined ? -1 : h; box.set(node, i); }
            else if (st === 0 && inp[o + 9] < 12) {
                const h = ask.get(node); this.askNext[i] = h === undefined ? -1 : h; ask.set(node, i);
                const id = ids[i];
                // (the time it reached the line of this junction: a new junction, a new time)
                if (this.arrivedAt.get(id) !== node) { this.arrived.set(id, this.time); this.arrivedAt.set(id, node); }
            }
        }
        // (room on the way out, once the junctions' lists are complete)
        for (const [node, h] of ask) for (let i = h; i >= 0; i = this.askNext[i]) this.room[i] = this.roomFor(inp, i, node) ? 1 : 0;
        // (forget the arrival of cars that no longer ask)
        if (this.arrived.size > n * 2 + 32) {
            const live = this.asked; live.clear();
            for (const [, h] of ask) for (let i = h; i >= 0; i = this.askNext[i]) live.add(ids[i]);
            for (const id of this.arrived.keys()) if (!live.has(id)) { this.arrived.delete(id); this.arrivedAt.delete(id); }
        }
        // 3. who goes: junction by junction, in the order of arrival
        this.grant.fill(0, 0, n);
        for (const [node, h] of ask) this.schedule(inp, ids, node, h);
        for (let i = 0; i < n; i++) {
            const o = i * IN, r = i * OUT;
            const lead = out[r] = this.leader(inp, i, n);
            out[r + 1] = 0; out[r + 2] = 0; out[r + 3] = 0;
            out[r + 4] = inp[o + 5] === 0 && inp[o + 17] > 1 ? this.laneAdvice(inp, i, lead) : -1;
            const st = inp[o + 5], node = inp[o + 10];
            if (st === 0 && node >= 0 && inp[o + 9] < 12) out[r + 1] = this.grant[i];
            else if (st === 1 && inp[o + 14] > 4) out[r + 2] = 1;
            if (st === 0 && inp[o + 14] > 2 && inp[o + 3] < 0.5) out[r + 3] = this.oppositeClear(inp, i, n) ? 1 : 0;
        }
        this.stats.n = n;
        if (t0) this.stats.ms = performance.now() - t0;
    }

    // the nearest car ahead in the corridor of car i (index, or -1)
    leader(inp, i, n) {
        const o = i * IN;
        const ax = inp[o], az = inp[o + 1], yaw = inp[o + 2], v = inp[o + 3], len = inp[o + 4], st = inp[o + 5];
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const range = 8 + v * 2.2;
        const wide = 1.7 + (st === 1 ? 0.6 : 0);
        const gx = Math.floor(ax / CELL), gz = Math.floor(az / CELL);
        let best = 1e9, who = -1;
        const ghost = st === 1 && inp[o + 14] > 4, myNode = inp[o + 10];
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
            const key = ((gx + di) * 8192 + (gz + dj)) | 0;
            const h = this.slot(key);
            if (!this.cellUsed[h]) continue;
            for (let j = this.cellHead[h]; j >= 0; j = this.next[j]) {
                if (j === i) continue;
                const p = j * IN;
                const bx = inp[p], bz = inp[p + 1];
                const dx = bx - ax, dz = bz - az;
                const ahead = dx * fx + dz * fz;
                const blen = inp[p + 4];
                if (ahead < 0.5 || ahead > range + blen) continue;
                // cars coming the other way count only when right in front
                const hd = Math.cos(inp[p + 2] - yaw);
                if (hd < -0.3 && dx * dx + dz * dz > 49) continue;
                if (Math.abs(-dx * fz + dz * fx) > wide) continue;
                // a car locked in a junction passes through the others in it
                if (ghost && inp[p + 5] === 1 && inp[p + 10] === myNode) continue;
                const gap = ahead - (len + blen) / 2;
                if (gap < best) { best = gap; who = j; }
            }
        }
        return who;
    }

    // Round 20: should car i change lane (a road of two lanes a way)? Into the lane for its next turn when the junction
    // is near; otherwise round the car in front when that one is going well under what this driver wants. Only when
    // the other lane is clear beside it, a little ahead and behind (more behind for a car coming up fast). Returns the
    // lane, or -1.
    laneAdvice(inp, i, lead) {
        const o = i * IN, T = this.tune;
        const lane = inp[o + 8], other = lane > 0.5 ? 0 : 1, distEnd = inp[o + 18], want = inp[o + 19], v = inp[o + 3];
        if (distEnd < 14) return -1;
        let go = false;
        if (want >= 0 && want !== lane && distEnd < 90) go = true;
        else if (lead >= 0 && (want < 0 || distEnd > T.laneNearJunction + 45)) {
            const p = lead * IN;
            if (inp[p + 5] === 0 && inp[p + 6] === inp[o + 6] && inp[p + 7] === inp[o + 7] && inp[p + 8] === lane) {
                const gap = inp[p + 15] - inp[o + 15] - (inp[p + 4] + inp[o + 4]) / 2;
                if (gap < 10 + v * 1.6 && inp[p + 3] < inp[o + 16] - T.laneSlowBy && distEnd > T.laneNearJunction) go = true;
            }
        }
        if (!go) return -1;
        const edge = inp[o + 6], dir = inp[o + 7], s = inp[o + 15];
        const gx = Math.floor(inp[o] / CELL), gz = Math.floor(inp[o + 1] / CELL);
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
            const h = this.slot(((gx + di) * 8192 + (gz + dj)) | 0);
            if (!this.cellUsed[h]) continue;
            for (let j = this.cellHead[h]; j >= 0; j = this.next[j]) {
                if (j === i) continue;
                const p = j * IN;
                if (inp[p + 6] !== edge || inp[p + 7] !== dir || inp[p + 5] !== 0) continue;
                // (a car in the other lane; or one in this lane already moving across)
                if (inp[p + 8] !== other) continue;
                const ds = inp[p + 15] - s, half = (inp[p + 4] + inp[o + 4]) / 2;
                if (ds > -(T.laneClearBehind + half + Math.max(0, inp[p + 3] - v) * 1.5) && ds < T.laneClearAhead + half + Math.max(0, v - inp[p + 3]) * 1.2) return -1;
            }
        }
        return other;
    }

    // do the paths of two cars through a junction cross? (arm they come from, their turn)
    static compatible(armA, turnA, exitA, armB, turnB, exitB) {
        if (turnA === 2 || turnB === 2) return false;
        if (armA === armB) return true;      // one behind the other: the leader keeps them apart
        if ((armA + 2) % 4 === armB) return turnA !== -1 && turnB !== -1;        // from opposite arms: fine unless one turns left across
        // from arms side by side: only two right turns, or a right turn into a different exit
        if (turnA === 1 && turnB === 1) return true;
        if (exitA === exitB) return false;
        if (turnA === 1 || turnB === 1) {
            const r = turnA === 1 ? exitA : exitB, other = turnA === 1 ? exitB : exitA;
            return r !== other;
        }
        return false;
    }

    // room on the way out of the junction for car i: the last car on its exit lane is past
    // the space it needs (and that of the cars in the junction going the same way), or
    // moving at a fair speed. A car that drove in without room would stop in the box and
    // lock the junction for everybody.
    roomFor(inp, i, node) {
        const N = this.nodes[node];
        const o = i * IN;
        const exit = inp[o + 12], len = inp[o + 4];
        if (N && exit >= 0) {
            const E = this.edges[exit];
            const ndir = E.a === node ? 1 : -1;
            const start = N.junction ? (E.ew ? N.hx : N.hz) + 0.6 : 0;
            let need = start + len + 3;
            const bh = this.boxHead.get(node);
            if (bh !== undefined) for (let j = bh; j >= 0; j = this.boxNext[j]) if (inp[j * IN + 12] === exit) need += inp[j * IN + 4] + 2.5;
            const gx = Math.floor(inp[o] / CELL), gz = Math.floor(inp[o + 1] / CELL);
            for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) {
                const h = this.slot(((gx + di) * 8192 + (gz + dj)) | 0);
                if (!this.cellUsed[h]) continue;
                for (let j = this.cellHead[h]; j >= 0; j = this.next[j]) {
                    if (j === i) continue;
                    const p = j * IN;
                    if (inp[p + 5] !== 0 || inp[p + 6] !== exit || inp[p + 7] !== ndir) continue;
                    if (inp[p + 15] - inp[p + 4] / 2 < need && inp[p + 3] < 6) return false;
                }
            }
        }
        return true;
    }

    compat(inp, i, j) {
        const o = i * IN, p = j * IN;
        return Brain.compatible(inp[o + 11], inp[o + 13], inp[o + 12], inp[p + 11], inp[p + 13], inp[p + 12]);
    }

    // The cars asking to enter junction `node` (a list from h), in the order they reached
    // the line (ties by id): each goes if its way crosses none of the cars in the junction
    // nor of those let in before it this frame (so cars whose ways do not cross go
    // together), and none of the cars that have waited over four seconds before it (so
    // nobody waits for ever). A car whose exit has no room goes nowhere and holds nobody
    // up. At a signal the lights choose the arm; a left turn waits for the cars coming the
    // other way (after six seconds only for those that are moving).
    schedule(inp, ids, node, h) {
        const N = this.nodes[node];
        const order = this.order, G = this.G, R = this.R;
        let k = 0;
        for (let i = h; i >= 0; i = this.askNext[i]) {
            // (insertion by arrival, then id: the lists are short)
            const ti = this.arrived.get(ids[i]) ?? this.time;
            let m = k++;
            while (m > 0) {
                const j = order[m - 1], tj = this.arrived.get(ids[j]) ?? this.time;
                if (tj < ti || (tj === ti && ids[j] < ids[i])) break;
                order[m] = j; m--;
            }
            order[m] = i;
        }
        const signal = !!(N && N.signal);
        const bh = this.boxHead.get(node);
        let ng = 0, nr = 0;
        for (let q = 0; q < k; q++) {
            const i = order[q], o = i * IN;
            if (!this.room[i]) continue;
            let conflict = false;
            if (bh !== undefined) for (let j = bh; j >= 0 && !conflict; j = this.boxNext[j]) if (!this.compat(inp, i, j)) conflict = true;
            for (let g = 0; g < ng && !conflict; g++) if (!this.compat(inp, i, G[g])) conflict = true;
            const waited = this.time - (this.arrived.get(ids[i]) ?? this.time);
            if (conflict) { if (!signal && waited > 4) R[nr++] = i; continue; }
            if (!signal) { for (let r = 0; r < nr && !conflict; r++) if (!this.compat(inp, i, R[r])) conflict = true; }
            else if (inp[o + 13] === -1) {
                const arm = inp[o + 11];
                for (let q2 = 0; q2 < k && !conflict; q2++) {
                    const j = order[q2], p = j * IN;
                    if (j !== i && (arm + 2) % 4 === inp[p + 11] && inp[p + 13] !== -1 && (inp[o + 14] < 6 || inp[p + 3] > 0.5)) conflict = true;
                }
            }
            if (conflict) continue;
            this.grant[i] = 1;
            G[ng++] = i;
        }
    }

    // the opposite lane, 45 m ahead of car i: no car in it, whichever way it goes
    oppositeClear(inp, i, n) {
        const o = i * IN;
        const yaw = inp[o + 2], fx = Math.sin(yaw), fz = Math.cos(yaw);
        const rx = -fz, rz = fx;
        const E = this.edges[inp[o + 6]];
        const w = E ? this.laneW[E.cls] || 3.5 : 3.5;
        const shift = -w * (inp[o + 8] * 2 + 1);       // the centre of the opposite lane, from this car's lane
        const ax = inp[o], az = inp[o + 1];
        for (let j = 0; j < n; j++) {
            if (j === i) continue;
            const p = j * IN;
            const dx = inp[p] - ax, dz = inp[p + 1] - az;
            const ahead = dx * fx + dz * fz;
            if (ahead < -8 || ahead > 50) continue;
            const lat = dx * rx + dz * rz;
            if (Math.abs(lat - shift) < 2.2) return false;
        }
        return true;
    }
}

// The road graph as plain numbers, for the worker (from world/plan.js and ROAD_BY_ID).
export function graphOf(plan, roadById) {
    const nodes = plan.nodes.map((n) => ({ x: n.x, z: n.z, junction: !!n.junction, signal: !!n.signal, hx: n.hx || 0, hz: n.hz || 0, arms: n.arms ? Array.from(n.arms) : [-1, -1, -1, -1] }));
    const edges = plan.edges.map((e) => ({ a: e.a, b: e.b, len: e.len, cls: e.cls, ew: !!e.ew, oneway: e.oneway || 0 }));
    const laneW = [];
    for (const k in roadById) laneW[+k] = roadById[k].laneW;
    return { nodes, edges, laneW };
}
