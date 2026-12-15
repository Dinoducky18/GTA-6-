// Round 31 (hd look): what may stand where on a street. The owner: "fix all of the graphic glitches like trees in the
// middle of the road". One rule, used by every path that puts a tree, a plant or a piece of street furniture down
// (world/lots.js for the chunks and the static content, world/nature.js, world/pbr/dressing.js, world/streetdetail.js),
// in every edition, and by the test that sweeps every city (web/test/r31_keepoff.test.mjs).
//
// A thing is a circle (x, z, r) at a height y. It is kept off:
//   roadway     kerb to kerb of every road at its height (a deck above it or a road in a cutting below does not count)
//   junction    a junction's square
//   walking     the walking lane of a pavement: the band people walk in, between the kerb strip (where street trees in
//               grated pits, lamps, hydrants, bins and meters stand) and the frontage strip against the buildings (a
//               bench, a cafe table, an A-board). On a pavement 3 m wide or more the kerb strip is 1.5 m and the
//               frontage strip 0.6 m (1.4 m or more of clear walking); on a narrower one 0.55 m and 0.25 m
//   pad         a drive, a car park, a forecourt (world/lots.js pad()): trees and plants only (a lamp or a bollard in a
//               car park is where it belongs)
//   rail        a rail line's bed (a city's rails, when it registers them)
// Nothing here makes a mesh or needs three.js: node.js runs it.

const RC = 64;
const rkey = (i, j) => (j + 4096) * 8192 + i + 4096;
export const KEEP = { ROAD: 1, JUNCTION: 2, WALK: 3, PAD: 4, RAIL: 5 };
export const KEEP_NAMES = ['', 'roadway', 'junction', 'walking lane', 'drive or car park', 'rail line'];
// a pavement's strips: [kerb strip, frontage strip] by its width
export const walkBand = (walk) => (walk >= 3 ? [1.5, walk - 1.0] : walk >= 1.5 ? [0.55, walk - 0.25] : [0.3, walk]);
// a little give, so that a trunk exactly on a strip's edge is not a glitch
const TOL = 0.08;

export function makeKeepOff(plan, ROAD_BY_ID, padAll = false) {
    const E = plan.edges, N = plan.nodes;
    let rmap = null, nmap = null, seen = null, stamp = 0;
    const index = () => {
        rmap = new Map(); nmap = new Map(); seen = new Int32Array(E.length).fill(-1);
        for (let ei = 0; ei < E.length; ei++) {
            const e = E[ei], A = N[e.a], B = N[e.b], cls = ROAD_BY_ID[e.cls]; if (!cls || !A || !B) continue;
            const r = cls.width / 2 + cls.walk + 3;
            const i0 = Math.floor((Math.min(A.x, B.x) - r) / RC), i1 = Math.floor((Math.max(A.x, B.x) + r) / RC), j0 = Math.floor((Math.min(A.z, B.z) - r) / RC), j1 = Math.floor((Math.max(A.z, B.z) + r) / RC);
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = rkey(i, j); let a = rmap.get(k); if (!a) rmap.set(k, a = []); a.push(ei); }
        }
        for (const n of N) { if (!(n.edges && n.edges.length >= 3) || !(n.hx > 0)) continue; const k = rkey(Math.floor(n.x / RC), Math.floor(n.z / RC)); let a = nmap.get(k); if (!a) nmap.set(k, a = []); a.push(n); }
    };
    const ptSeg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
    const roadY = (e, x, z) => { const A = N[e.a], B = N[e.b], dx = B.x - A.x, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1))); return A.y + (B.y - A.y) * t; };
    // pads and rails by cells of 64 m: { x0, z0, x1, z1 } and { ax, az, bx, bz, hw }
    const padMap = new Map(), railMap = new Map();
    const putRect = (map, o, x0, z0, x1, z1) => { for (let j = Math.floor(z0 / RC); j <= Math.floor(z1 / RC); j++) for (let i = Math.floor(x0 / RC); i <= Math.floor(x1 / RC); i++) { const k = rkey(i, j); let a = map.get(k); if (!a) map.set(k, a = []); a.push(o); } };
    const dropRect = (map, o, x0, z0, x1, z1) => { for (let j = Math.floor(z0 / RC); j <= Math.floor(z1 / RC); j++) for (let i = Math.floor(x0 / RC); i <= Math.floor(x1 / RC); i++) { const a = map.get(rkey(i, j)); if (!a) continue; const q = a.indexOf(o); if (q >= 0) a.splice(q, 1); if (!a.length) map.delete(rkey(i, j)); } };
    const addPads = (list) => { for (const p of list || []) putRect(padMap, p, p.x0, p.z0, p.x1, p.z1); };
    const dropPads = (list) => { for (const p of list || []) dropRect(padMap, p, p.x0, p.z0, p.x1, p.z1); };
    const addRail = (ax, az, bx, bz, hw = 1.6) => { const o = { ax, az, bx, bz, hw }; putRect(railMap, o, Math.min(ax, bx) - hw, Math.min(az, bz) - hw, Math.max(ax, bx) + hw, Math.max(az, bz) + hw); return o; };

    // The worst conflict of a circle at (x, z, height y, radius r): 0 when clear, else a KEEP code. `what`: 'tree' (trees and
    // plants: every rule), 'prop' (street furniture: roadway, junction and walking lane), 'road' (only the roadway and the
    // junctions: what stands at the kerb on purpose). out (optional) gets { by, edge }: how far in, and the road.
    const test = (x, z, y, r = 0.3, what = 'tree', out = null) => {
        if (!rmap) index();
        let code = 0, by = 0, edge = null;
        stamp++;
        const R = 14 + r;
        for (let j = Math.floor((z - R) / RC); j <= Math.floor((z + R) / RC); j++) for (let i = Math.floor((x - R) / RC); i <= Math.floor((x + R) / RC); i++) {
            const a = rmap.get(rkey(i, j)); if (!a) continue;
            for (let k = 0; k < a.length; k++) {
                const ei = a[k]; if (seen[ei] === stamp) continue; seen[ei] = stamp;
                const e = E[ei];
                if (y !== undefined && y !== null && Math.abs(roadY(e, x, z) - y) > 3.5) continue;
                const A = N[e.a], B = N[e.b], cls = ROAD_BY_ID[e.cls], d = ptSeg(x, z, A.x, A.z, B.x, B.z), half = cls.width / 2;
                const pen = half - d + r;
                if (pen > TOL) { if (code !== KEEP.ROAD || pen > by) { code = KEEP.ROAD; by = pen; edge = e; } continue; }
                if (what === 'road' || code === KEEP.ROAD || !(cls.walk > 0) || e.fw || e.span || e.tube) continue;
                // (the walking lane: only along the road's own length, not round its ends where another pavement takes over)
                const dx = B.x - A.x, dz = B.z - A.z, L2 = dx * dx + dz * dz || 1, t = ((x - A.x) * dx + (z - A.z) * dz) / L2;
                if (t < 0 || t > 1) continue;
                // (and not round a junction's corner, where the crossing street's pavement turns into this one)
                const L = Math.sqrt(L2), s = t * L, endA = Math.max(A.hx || 0, A.hz || 0) + cls.walk + 0.5, endB = Math.max(B.hx || 0, B.hz || 0) + cls.walk + 0.5;
                if (s < endA || s > L - endB) continue;
                if (what === 'prop' && cls.walk < 3) continue;
                const o = d - half, [l0, l1] = walkBand(cls.walk);
                const ov = Math.min(o + r, l1) - Math.max(o - r, l0);
                if (ov > TOL && code < KEEP.JUNCTION) { if (code !== KEEP.WALK || ov > by) { code = KEEP.WALK; by = ov; edge = e; } }
            }
        }
        if (code !== KEEP.ROAD && nmap) {
            for (let j = Math.floor(z / RC) - 1; j <= Math.floor(z / RC) + 1; j++) for (let i = Math.floor(x / RC) - 1; i <= Math.floor(x / RC) + 1; i++) {
                const a = nmap.get(rkey(i, j)); if (!a) continue;
                for (const n of a) {
                    if (y !== undefined && y !== null && Math.abs(n.y - y) > 3.5) continue;
                    const p = Math.min(n.hx - Math.abs(x - n.x), n.hz - Math.abs(z - n.z)) + r;
                    if (p > TOL && (code === 0 || code === KEEP.WALK || p > by)) { code = KEEP.JUNCTION; by = p; edge = n.edges && n.edges.length ? E[n.edges[0]] : null; }
                }
            }
        }
        if (!code && what === 'tree') {
            const pa = padMap.get(rkey(Math.floor(x / RC), Math.floor(z / RC)));
            if (pa) for (const p of pa) { const q = Math.min(x - p.x0, p.x1 - x, z - p.z0, p.z1 - z) + r; if (q > TOL + 0.15 && (padAll || p.layer !== 'walk')) { code = KEEP.PAD; by = q; if (out) out.layer = p.layer; break; } }
        }
        if (!code && what !== 'road') {
            const ra = railMap.get(rkey(Math.floor(x / RC), Math.floor(z / RC)));
            if (ra) for (const q of ra) { const p = q.hw - ptSeg(x, z, q.ax, q.az, q.bx, q.bz) + r; if (p > TOL) { code = KEEP.RAIL; by = p; break; } }
        }
        if (out) { out.by = by; out.edge = edge; }
        return code;
    };
    return { test, addPads, dropPads, addRail, index: () => { if (!rmap) index(); } };
}

// The footprint radius of a tree's trunk (as its collider in world/lots.js) and of each kind of street furniture
// (world/lots.js PROP). null: not checked (on the road on purpose: cones, barriers, wire spans, highway signs; or open
// country only: wind turbines, windsocks; a bus shelter is part of the pavement).
export const treeR = (s = 1) => 0.3 * s + 0.05;
//                    lamp bench bin hydr bus  mail umbr life bol  cone barr tl   bill phone turb wsock rl  upole wire hsign asign plant news bike cafe prod ice  barb pit  meter
export const PROP_R = [0.15, 0.35, 0.28, 0.15, null, 0.25, 0.5, null, 0.1, null, null, null, null, 0.45, null, null, 0.15, 0.15, null, null, 0.3, 0.4, 0.25, 0.3, 0.7, 0.45, 0.35, 0.12, null, 0.1];
// what goes against the pavement's kerb (allowed in the kerb strip only) and what stands in the frontage strip: all of them
// are kept out of the walking lane; plants (planters, produce, a tree pit) also out of drives and car parks
export const PROP_PLANT = new Set([21, 25]);
