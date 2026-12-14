// What New Orleans' static builders (./landmarks.js) and its running pieces (./runtime.js) both need to know (round 30):
// the line of a street of the map, found by its name in the road plan. Plain arithmetic: node.js runs it too.
//
//   chainOf(plan, name, near, reach)   the street called `name` as one line of points { x, z, y } (game metres, y the
//                                      road's own height), its longest unbroken stretch; with `near` ({ x, z }) and
//                                      `reach` (metres), only the part within `reach` along the line of the point
//                                      nearest `near`. null when the plan has no such street.
//   along(line, s, out)                the point at distance s along a line (and the way it runs there): { x, z, y, dx, dz }

// (the lines the static builders found, by the hook's `line`, and the distances along each where its stops stand)
export const NOLA_SITES = { lines: {}, stops: {} };

export function chainOf(plan, name, near = null, reach = 0) {
    const E = plan.edges, N = plan.nodes, adj = new Map();
    for (let i = 0; i < E.length; i++) {
        const e = E[i]; if (e.name !== name) continue;
        for (const [p, q] of [[e.a, e.b], [e.b, e.a]]) { let l = adj.get(p); if (!l) adj.set(p, l = []); l.push({ to: q, e }); }
    }
    if (!adj.size) return null;
    // every stretch: walked from an end (a node with one edge of the street), or from anywhere on a loop
    const used = new Set(), stretches = [];
    const walk = (start) => {
        const ids = [start]; let cur = start, prev = -1;
        for (;;) {
            const nx = (adj.get(cur) || []).find((o) => o.to !== prev && !used.has(o.e));
            if (!nx) break;
            used.add(nx.e); prev = cur; cur = nx.to; ids.push(cur);
        }
        return ids;
    };
    const ends = [...adj.keys()].filter((k) => adj.get(k).length === 1);
    for (const k of ends) if (adj.get(k).some((o) => !used.has(o.e))) stretches.push(walk(k));
    for (const k of adj.keys()) if (adj.get(k).some((o) => !used.has(o.e))) stretches.push(walk(k));
    let best = null, bestL = -1;
    for (const ids of stretches) {
        let L = 0; for (let i = 1; i < ids.length; i++) L += Math.hypot(N[ids[i]].x - N[ids[i - 1]].x, N[ids[i]].z - N[ids[i - 1]].z);
        if (L > bestL) { bestL = L; best = ids; }
    }
    if (!best || best.length < 2) return null;
    let pts = best.map((id) => ({ x: N[id].x, z: N[id].z, y: N[id].y, id }));
    // (the edge between each two points, for the road's own height along it)
    for (let i = 1; i < pts.length; i++) { const o = adj.get(pts[i - 1].id).find((q) => q.to === pts[i].id); pts[i].e = o ? o.e : null; }
    if (near && reach > 0) {
        const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
        let k = 0, bd = Infinity; for (let i = 0; i < pts.length; i++) { const d = Math.hypot(pts[i].x - near.x, pts[i].z - near.z); if (d < bd) { bd = d; k = i; } }
        pts = pts.filter((_, i) => Math.abs(s[i] - s[k]) <= reach);
        if (pts.length > 1) pts[0].e = null;
    }
    return pts.length > 1 ? pts : null;
}

// the cumulative lengths of a line (kept on it as .s) and its whole length (.len)
export function measure(line) {
    if (line.s) return line;
    const s = new Float64Array(line.length);
    for (let i = 1; i < line.length; i++) s[i] = s[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z);
    line.s = s; line.len = s[line.length - 1];
    return line;
}
export function along(line, d, out) {
    measure(line);
    const S = line.s, n = line.length;
    d = Math.max(0, Math.min(line.len, d));
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= d) lo = m; else hi = m; }
    const a = line[lo], b = line[hi], L = S[hi] - S[lo] || 1, f = (d - S[lo]) / L;
    out.x = a.x + (b.x - a.x) * f; out.z = a.z + (b.z - a.z) * f; out.y = a.y + (b.y - a.y) * f;
    out.dx = (b.x - a.x) / L; out.dz = (b.z - a.z) / L;
    return out;
}
