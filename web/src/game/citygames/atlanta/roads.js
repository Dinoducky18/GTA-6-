// Atlanta's activities: ways along the road graph (game.net: the junctions and the streets between them).
//
// The game's own router (ai/roadnet.js route()) is made for a few blocks; a race round the county is many
// kilometres over a graph of some 28,000 junctions, so this is the same search with a heap, by time and not
// by length (the fast roads are taken where there are any), and with the one-way streets kept to.
// Called when an activity starts, never from a frame.

const PACE = [24, 21, 15, 26, 34, 16, 18];      // a quick driver's speed on each class of road (world/plan.js ROAD), m/s
const FASTEST = 34;

// The junctions from a to b, quickest first: [node id, ...] or null.
export function quickest(net, a, b) {
    if (a === b) return [a];
    const N = net.nodes, E = net.edges, n = N.length;
    const cost = new Float64Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), shut = new Uint8Array(n);
    const heap = [], key = [];                  // a binary heap of nodes by cost + what is left at the least
    const push = (id, k) => {
        let i = heap.length; heap.push(id); key.push(k);
        while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= k) break; heap[i] = heap[p]; key[i] = key[p]; i = p; }
        heap[i] = id; key[i] = k;
    };
    const pop = () => {
        const top = heap[0], id = heap.pop(), k = key.pop(), m = heap.length;
        if (m) {
            let i = 0;
            for (;;) { let c = i * 2 + 1; if (c >= m) break; if (c + 1 < m && key[c + 1] < key[c]) c++; if (key[c] >= k) break; heap[i] = heap[c]; key[i] = key[c]; i = c; }
            heap[i] = id; key[i] = k;
        }
        return top;
    };
    const bx = N[b].x, bz = N[b].z;
    cost[a] = 0; push(a, 0);
    while (heap.length) {
        const cur = pop();
        if (shut[cur]) continue;
        if (cur === b) { const path = [b]; let c = b; while (came[c] >= 0) { c = came[c]; path.push(c); } return path.reverse(); }
        shut[cur] = 1;
        const es = N[cur].edges;
        for (let k = 0; k < es.length; k++) {
            const e = E[es[k]];
            if (e.oneway && (e.oneway > 0) !== (e.a === cur)) continue;
            const nb = e.a === cur ? e.b : e.a;
            if (shut[nb]) continue;
            const c = cost[cur] + e.len / (PACE[e.cls] || 15);
            if (c < cost[nb]) { cost[nb] = c; came[nb] = cur; push(nb, c + Math.hypot(N[nb].x - bx, N[nb].z - bz) / FASTEST); }
        }
    }
    return null;
}

// A way through a list of junctions, as gates: [{ x, z }, ...] every `gap` metres or so and at the end, with
// .len (metres) and .par (seconds for a quick driver). null when a leg cannot be driven.
export function gatesThrough(net, stops, gap = 150) {
    const N = net.nodes, ids = [];
    for (let i = 1; i < stops.length; i++) {
        const leg = quickest(net, stops[i - 1], stops[i]);
        if (!leg) return null;
        for (const id of leg) if (ids[ids.length - 1] !== id) ids.push(id);
    }
    const out = [];
    let acc = 0, len = 0, par = 0;
    for (let k = 1; k < ids.length; k++) {
        const p = N[ids[k - 1]], q = N[ids[k]], d = Math.hypot(q.x - p.x, q.z - p.z);
        let cls = 1;
        for (const ei of p.edges) { const e = net.edges[ei]; if (e.a === q.id || e.b === q.id) { cls = e.cls; break; } }
        acc += d; len += d; par += d / (PACE[cls] || 15);
        if (acc >= gap || k === ids.length - 1) { out.push({ x: q.x, z: q.z }); acc = 0; }
    }
    out.len = len; out.par = par;
    return out.length ? out : null;
}

// A junction some way from another, chosen by a key: for a route of about that length that changes with the key.
export function junctionAway(net, from, lo, hi, rnd, ok) {
    const N = net.nodes, f = N[from], cands = [];
    for (let i = 0; i < N.length; i++) {
        const n = N[i];
        if (!n || n.dead || !n.edges || n.edges.length < 2) continue;
        const d = Math.hypot(n.x - f.x, n.z - f.z);
        if (d >= lo && d <= hi && (!ok || ok(n))) cands.push(n.id);
    }
    return cands.length ? cands[Math.floor(rnd * cands.length) % cands.length] : -1;
}
