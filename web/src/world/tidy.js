// Round 22, the clean-up ("things float and go in the road ... there are random buildings in the road"): the rules that
// keep what is built on a real street map out of the streets and out of each other. The game's streets are a simplified
// copy of the map's (divided roads are one road, a junction has four arms, every road has one of seven widths) and its
// buildings are boxes round the map's footprints, so a building at its true place can reach into a roadway or into its
// neighbour, and the furniture of one street can land in the roadway of the street that crosses it at a slant.
//
// All of it works when a chunk of land is built (world/lots.js, world/miami/build.js), never per frame:
//   fit(i)          a building of the map: its box trimmed back from the roadway and the pavement, and from a larger
//                   neighbour it stands in; left out when a landmark stands there, when it lies wholly inside a taller or
//                   equal neighbour, or when too little would be left
//   cellBad(...)    a lot of the belt round a city: true when what was just built on it reaches into a real street that
//                   crosses the belt, into a building of the map or a landmark, or is buried in a hillside
//   clean(ch)       a finished chunk: trees, street furniture, parked cars, hedges, fences and posts that ended up in a
//                   roadway, on a junction or inside a building are taken out
//   clearOf(x, z)   is this spot clear of every roadway (traffic-light posts are moved along their kerb until it is)
// Miami: only the real-map quarter is touched (things inside the quarter); the invented land is exactly as it was.
// Nothing here makes a mesh or needs three.js: node.js runs it (web/test/city_sweep.test.mjs is its test).

const RC = 64;
const rkey = (i, j) => (j + 4096) * 8192 + i + 4096;

export function makeTidy(plan, ROAD_BY_ID, opts = {}) {
    const E = plan.edges, N = plan.nodes;
    const H = (x, z) => plan.heightAt(x, z);
    const M = plan.miami || null;
    // where the rules apply: everywhere in a city; in Miami inside the real-map quarter only
    const inScope = opts.inScope || (() => true);

    // ------------------------------------------------------------ the roads by cells of 64 m (made once, when first asked)
    let rmap = null, nmap = null, seen = null, stamp = 0;
    const index = () => {
        rmap = new Map(); nmap = new Map(); seen = new Int32Array(E.length).fill(-1);
        for (let ei = 0; ei < E.length; ei++) {
            const e = E[ei], A = N[e.a], B = N[e.b], cls = ROAD_BY_ID[e.cls], r = cls.width / 2 + cls.walk + 3;
            const i0 = Math.floor((Math.min(A.x, B.x) - r) / RC), i1 = Math.floor((Math.max(A.x, B.x) + r) / RC), j0 = Math.floor((Math.min(A.z, B.z) - r) / RC), j1 = Math.floor((Math.max(A.z, B.z) + r) / RC);
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = rkey(i, j); let a = rmap.get(k); if (!a) rmap.set(k, a = []); a.push(ei); }
        }
        for (const n of N) { if (!(n.edges.length >= 3) || !(n.hx > 0)) continue; const k = rkey(Math.floor(n.x / RC), Math.floor(n.z / RC)); let a = nmap.get(k); if (!a) nmap.set(k, a = []); a.push(n); }
    };
    const edgesNear = (x0, z0, x1, z1, fn) => {
        if (!rmap) index();
        stamp++;
        for (let j = Math.floor(z0 / RC); j <= Math.floor(z1 / RC); j++) for (let i = Math.floor(x0 / RC); i <= Math.floor(x1 / RC); i++) {
            const a = rmap.get(rkey(i, j)); if (!a) continue;
            for (let k = 0; k < a.length; k++) { const ei = a[k]; if (seen[ei] === stamp) continue; seen[ei] = stamp; fn(E[ei]); }
        }
    };
    const nodesNear = (x0, z0, x1, z1, fn) => {
        if (!rmap) index();
        for (let j = Math.floor(z0 / RC) - 1; j <= Math.floor(z1 / RC) + 1; j++) for (let i = Math.floor(x0 / RC) - 1; i <= Math.floor(x1 / RC) + 1; i++) { const a = nmap.get(rkey(i, j)); if (a) for (let k = 0; k < a.length; k++) fn(a[k]); }
    };
    const roadY = (e, x, z) => { const A = N[e.a], B = N[e.b], dx = B.x - A.x, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1))); return A.y + (B.y - A.y) * t; };
    const ptSeg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
    // A point against the roads at its own height (a deck above it or a road in a cutting below does not count):
    // pen: metres inside the nearest roadway (negative: outside); lane: metres inside a driving lane; junction: on a junction's square
    const P = { pen: 0, lane: 0, junction: false };
    const point = (x, z, y) => {
        let pen = -1e9, lane = -1e9, junction = false;
        edgesNear(x - 14, z - 14, x + 14, z + 14, (e) => {
            if (Math.abs(roadY(e, x, z) - y) > 3.5) return;
            const A = N[e.a], B = N[e.b], cls = ROAD_BY_ID[e.cls], d = ptSeg(x, z, A.x, A.z, B.x, B.z);
            if (cls.width / 2 - d > pen) pen = cls.width / 2 - d;
            if (cls.lanes * cls.laneW - d > lane) lane = cls.lanes * cls.laneW - d;
        });
        nodesNear(x, z, x, z, (n) => { if (Math.abs(n.y - y) > 3.5) return; const p = Math.min(n.hx - Math.abs(x - n.x), n.hz - Math.abs(z - n.z)); if (p > 0) { junction = true; if (p > pen) pen = p; } });
        P.pen = pen; P.lane = lane; P.junction = junction;
        return P;
    };
    const clearOf = (x, z, m = 0.3) => point(x, z, H(x, z)).pen < -m;

    // ------------------------------------------------------------ turned rectangles
    // { x, z, hx, hz, c, s }: the middle, the half sizes, the turn (a point of the box's own frame (lx, lz) is at x + lx c - lz s, z + lx s + lz c)
    const rect = (x, z, w, d, a) => ({ x, z, hx: w / 2, hz: d / 2, c: Math.cos(a), s: Math.sin(a) });
    const ext = (R) => Math.abs(R.c) * R.hx + Math.abs(R.s) * R.hz;
    const ezt = (R) => Math.abs(R.s) * R.hx + Math.abs(R.c) * R.hz;
    const inRect = (R, x, z) => { const lx = (x - R.x) * R.c + (z - R.z) * R.s, lz = -(x - R.x) * R.s + (z - R.z) * R.c; return Math.min(R.hx - Math.abs(lx), R.hz - Math.abs(lz)); };
    const SG = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    // the distance from a road's centre line to a rectangle (0 when it crosses it)
    const segRect = (ax, az, bx, bz, R) => {
        const a0 = (ax - R.x) * R.c + (az - R.z) * R.s, a1 = -(ax - R.x) * R.s + (az - R.z) * R.c, b0 = (bx - R.x) * R.c + (bz - R.z) * R.s, b1 = -(bx - R.x) * R.s + (bz - R.z) * R.c;
        const dx = b0 - a0, dz = b1 - a1;
        let t0 = 0, t1 = 1, ok = true;
        for (let k = 0; k < 4 && ok; k++) {
            const p = k === 0 ? -dx : k === 1 ? dx : k === 2 ? -dz : dz, q = k === 0 ? a0 + R.hx : k === 1 ? R.hx - a0 : k === 2 ? a1 + R.hz : R.hz - a1;
            if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) { if (r > t1) ok = false; else if (r > t0) t0 = r; } else if (r < t0) ok = false; else if (r < t1) t1 = r; }
        }
        if (ok && t0 <= t1) return 0;
        let d = Math.min(Math.hypot(Math.max(0, Math.abs(a0) - R.hx), Math.max(0, Math.abs(a1) - R.hz)), Math.hypot(Math.max(0, Math.abs(b0) - R.hx), Math.max(0, Math.abs(b1) - R.hz)));
        for (let k = 0; k < 4; k++) d = Math.min(d, ptSeg(SG[k][0] * R.hx, SG[k][1] * R.hz, a0, a1, b0, b1));
        return d;
    };
    // how deep two rectangles stand in each other (0 or less: apart)
    const overlap = (A, B) => {
        let m = 1e9;
        for (let k = 0; k < 4; k++) {
            const R = k < 2 ? A : B, ux = k % 2 === 0 ? R.c : -R.s, uz = k % 2 === 0 ? R.s : R.c;
            const ca = A.x * ux + A.z * uz, ra = Math.abs(A.hx * (A.c * ux + A.s * uz)) + Math.abs(A.hz * (-A.s * ux + A.c * uz));
            const cb = B.x * ux + B.z * uz, rb = Math.abs(B.hx * (B.c * ux + B.s * uz)) + Math.abs(B.hz * (-B.s * ux + B.c * uz));
            m = Math.min(m, Math.min(ca + ra, cb + rb) - Math.max(ca - ra, cb - rb));
            if (m <= 0) return m;
        }
        return m;
    };
    const corner = (R, k, out) => { out[0] = R.x + SG[k][0] * R.hx * R.c - SG[k][1] * R.hz * R.s; out[1] = R.z + SG[k][0] * R.hx * R.s + SG[k][1] * R.hz * R.c; return out; };
    const within = (inner, outer) => { const p = [0, 0]; for (let k = 0; k < 4; k++) { corner(inner, k, p); if (inRect(outer, p[0], p[1]) < -0.05) return false; } return true; };
    // A rectangle against the roads between two heights: what it has to keep clear of. `keep`: metres of pavement to leave free.
    // Returns the list of { e } (a road: its centre line and the distance to keep) and { n } (a junction's square) it is too near to.
    const roadsAt = (R, y0, y1, keep, out) => {
        out.length = 0;
        const ex = ext(R) + 24, ez = ezt(R) + 24;
        edgesNear(R.x - ex, R.z - ez, R.x + ex, R.z + ez, (e) => {
            const ry = roadY(e, R.x, R.z);
            if (ry > y1 + 1.5 || ry < y0 - 6) return;
            const A = N[e.a], B = N[e.b], cls = ROAD_BY_ID[e.cls], need = cls.width / 2 + (cls.walk > 0 ? Math.min(cls.walk, keep) : 0.3);
            if (segRect(A.x, A.z, B.x, B.z, R) < need - 0.02) out.push({ ax: A.x, az: A.z, bx: B.x, bz: B.z, need });
        });
        nodesNear(R.x - ex, R.z - ez, R.x + ex, R.z + ez, (n) => {
            if (n.y > y1 + 1.5 || n.y < y0 - 6) return;
            const S = { x: n.x, z: n.z, hx: n.hx, hz: n.hz, c: 1, s: 0 };
            if (overlap(R, S) > 0.3) out.push({ S });
        });
        return out;
    };
    const badRoad = (R, o) => (o.S ? overlap(R, o.S) > 0.3 : segRect(o.ax, o.az, o.bx, o.bz, R) < o.need - 0.02);
    // Trim one side of a rectangle until bad(R) is false: the side that loses least. Returns the new rectangle, or null when none will do.
    const MINSIDE = 3;
    const trim = (R, bad) => {
        let best = null, bestLoss = 1e9;
        for (let side = 0; side < 4; side++) {
            const alongX = side < 2, sg = side % 2 === 0 ? 1 : -1, dim = (alongX ? R.hx : R.hz) * 2;
            if (dim <= MINSIDE) continue;
            const cut = (t) => { const h = (dim - t) / 2, sh = -sg * t / 2; return alongX ? { x: R.x + sh * R.c, z: R.z + sh * R.s, hx: h, hz: R.hz, c: R.c, s: R.s } : { x: R.x - sh * R.s, z: R.z + sh * R.c, hx: R.hx, hz: h, c: R.c, s: R.s }; };
            let hi = dim - MINSIDE;
            if (bad(cut(hi))) continue;
            let lo = 0;
            for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; if (bad(cut(mid))) lo = mid; else hi = mid; }
            const loss = hi / dim;
            if (loss < bestLoss) { bestLoss = loss; best = cut(hi + 0.02); }
        }
        return best;
    };

    // ------------------------------------------------------------ the map's buildings
    const B = M ? M.data.bld : null;
    let bgrid = null, grp = null, st = null, fx = null, fz = null, fw = null, fd = null;
    const BG = 48;
    const lm = [];      // landmark footprints: { R, y0, y1 }
    const mapRect = (i) => rect(M.x0 + B.x[i], M.z0 + B.z[i], B.w[i], B.d[i], B.rot[i]);
    const bindex = () => {
        bgrid = new Map(); grp = new Int32Array(B.n); st = new Uint8Array(B.n);
        fx = new Float32Array(B.n); fz = new Float32Array(B.n); fw = new Float32Array(B.n); fd = new Float32Array(B.n);
        let g = -1;
        for (let i = 0; i < B.n; i++) {
            if (B.kind[i] & 16) g = i; grp[i] = g < 0 ? i : g;
            const R = mapRect(i), ex = ext(R), ez = ezt(R);
            for (let j = Math.floor((R.z - ez) / BG); j <= Math.floor((R.z + ez) / BG); j++) for (let ii = Math.floor((R.x - ex) / BG); ii <= Math.floor((R.x + ex) / BG); ii++) { const k = rkey(ii, j); let a = bgrid.get(k); if (!a) bgrid.set(k, a = []); a.push(i); }
        }
    };
    const mapNear = (x0, z0, x1, z1, fn) => {
        if (!B) return;
        if (!bgrid) bindex();
        for (let j = Math.floor(z0 / BG); j <= Math.floor(z1 / BG); j++) for (let i = Math.floor(x0 / BG); i <= Math.floor(x1 / BG); i++) { const a = bgrid.get(rkey(i, j)); if (a) for (let k = 0; k < a.length; k++) fn(a[k]); }
    };
    const tmpRoads = [];
    // The box of building i as it is built: { x, z, w, d } (world), or null when it is left out. The same answer every time.
    const F = { x: 0, z: 0, w: 0, d: 0 };
    const fit = (i) => {
        if (!bgrid) bindex();
        if (st[i] === 0) {
            let R = mapRect(i);
            const area0 = B.w[i] * B.d[i];
            // (its foot is at its lowest corner: the ground under a tower's middle can be metres above the street beside it)
            let g = H(R.x, R.z); { const p = [0, 0]; for (let c = 0; c < 4; c++) { corner(R, c, p); g = Math.min(g, H(p[0], p[1])); } }
            const top = g + B.h[i];
            let state = 1;
            if (!inScope(R.x, R.z)) { st[i] = 1; fx[i] = R.x; fz[i] = R.z; fw[i] = B.w[i]; fd[i] = B.d[i]; }
            else {
                // a landmark stands here
                for (let k = 0; k < lm.length && state !== 3; k++) { const L = lm[k]; if (Math.abs(L.R.x - R.x) < 400 && Math.abs(L.R.z - R.z) < 400 && L.y0 < top && overlap(R, L.R) > 1) state = 3; }
                // a larger neighbour of another building of the map (as the map has it, not as it was trimmed: the answer never depends on the order)
                if (state !== 3) {
                    const ex = ext(R), ez = ezt(R), near = [];
                    mapNear(R.x - ex, R.z - ez, R.x + ex, R.z + ez, (j) => { if (j !== i && grp[j] !== grp[i] && near.indexOf(j) < 0) near.push(j); });
                    for (let q = 0; q < near.length && state !== 3; q++) {
                        const j = near[q], aj = B.w[j] * B.d[j];
                        if (aj < area0 || (aj === area0 && j > i)) continue;
                        const Rj = mapRect(j);
                        if (overlap(R, Rj) <= 1) continue;
                        // (a tower on its base stays as it is: the smaller one is the taller and its middle is in the larger; a lower part hidden in a bigger building goes)
                        if (B.h[i] > B.h[j] + 2 && inRect(Rj, R.x, R.z) > 0) continue;
                        if (within(R, Rj)) { state = 3; break; }
                        const T = trim(R, (X) => overlap(X, Rj) > 0.2);
                        if (!T) { state = 3; break; }
                        R = T; state = 2;
                    }
                }
                // the roadways and their pavements
                if (state !== 3) {
                    for (let pass = 0; pass < 4; pass++) {
                        const L = roadsAt(R, g, top, 1.4, tmpRoads);
                        if (!L.length) break;
                        const o = L[0];
                        const T = trim(R, (X) => badRoad(X, o));
                        if (!T) { state = 3; break; }
                        R = T; state = 2;
                    }
                    if (state !== 3 && roadsAt(R, g, top, 1.15, tmpRoads).length) state = 3;
                }
                if (state === 2 && (R.hx * R.hz * 4 < area0 * 0.3 || R.hx * 2 < MINSIDE || R.hz * 2 < MINSIDE)) state = 3;
                st[i] = state; fx[i] = R.x; fz[i] = R.z; fw[i] = R.hx * 2; fd[i] = R.hz * 2;
            }
        }
        if (st[i] === 3) return null;
        F.x = fx[i]; F.z = fz[i]; F.w = fw[i]; F.d = fd[i];
        return F;
    };
    // is a spot inside a building of the map as it is built (by more than m metres), below its roof
    const inMapBuilding = (x, z, y, m = 0.5) => {
        let hit = false;
        mapNear(x, z, x, z, (i) => { if (hit) return; const f = fit(i); if (!f) return; if (inRect(rect(f.x, f.z, f.w, f.d, B.rot[i]), x, z) > m) hit = true; });
        return hit;
    };
    const mapOverlap = (R, y1, m = 1) => {
        let hit = false;
        const ex = ext(R), ez = ezt(R);
        mapNear(R.x - ex, R.z - ez, R.x + ex, R.z + ez, (i) => { if (hit) return; const f = fit(i); if (!f) return; if (overlap(R, rect(f.x, f.z, f.w, f.d, B.rot[i])) > m) hit = true; });
        return hit;
    };
    // the landmarks' own buildings and big standing pieces (world/lots.js tells, once they are built and before any chunk is)
    const setLandmarks = (boxes, plains) => {
        for (const b of boxes) lm.push({ R: rect(b.x, b.z, b.w, b.d, -(b.rot || 0)), y0: b.y0, y1: b.y0 + b.h });
        for (const p of plains) lm.push({ R: rect(p.x, p.z, p.w, p.d, -(p.rot || 0)), y0: p.y, y1: p.y + p.h });
    };
    // A landmark that is a building, just built: how far to move it (and everything built with it) so that none of its
    // boxes stands in a roadway or on a pavement: [dx, dz], or null when it is clear where it is.
    const landmarkShift = (boxes) => {
        let sx = 0, sz = 0;
        for (let it = 0; it < 8; it++) {
            let moved = false;
            for (const b of boxes) {
                const R = rect(b.x + sx, b.z + sz, b.w, b.d, -(b.rot || 0)), g = b.y0 + (b.bury || 0);
                if (b.y0 > H(b.x, b.z) + 4) continue;      // (an upper stage: its lower stage decides)
                const L = roadsAt(R, g, b.y0 + b.h, 1.2, tmpRoads);
                if (!L.length) continue;
                const o = L[0];
                // across the road (either way), or out of the junction's square along x or z: the shortest move that clears it
                const dirs = o.S ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : (() => { const dx = o.bx - o.ax, dz = o.bz - o.az, l = Math.hypot(dx, dz) || 1; return [[-dz / l, dx / l], [dz / l, -dx / l]]; })();
                let best = null, bs = 1e9;
                for (const [nx, nz] of dirs) {
                    const at = (t) => ({ x: R.x + nx * t, z: R.z + nz * t, hx: R.hx, hz: R.hz, c: R.c, s: R.s });
                    let hi = 160; if (badRoad(at(hi), o)) continue;
                    let lo = 0; for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (badRoad(at(mid), o)) lo = mid; else hi = mid; }
                    if (hi < bs) { bs = hi; best = [nx * (hi + 0.3), nz * (hi + 0.3)]; }
                }
                if (best) { sx += best[0]; sz += best[1]; moved = true; break; }
            }
            if (!moved) break;
        }
        return sx || sz ? [sx, sz] : null;
    };
    const inLandmark = (x, z, y, m = 0.5) => { for (let k = 0; k < lm.length; k++) { const L = lm[k]; if (y < L.y1 - 0.5 && y > L.y0 - 1 && Math.abs(L.R.x - x) < 300 && Math.abs(L.R.z - z) < 300 && inRect(L.R, x, z) > m) return true; } return false; };

    // ------------------------------------------------------------ a lot of the belt, just built
    // ch: the chunk; n0: the lengths of its lists before the lot was built ({ boxes, plain, cyl }). True: take the lot's things out again.
    const cellBad = (ch, n0) => {
        for (let k = n0.boxes; k < ch.boxes.length; k++) {
            const b = ch.boxes[k], R = rect(b.x, b.z, b.w, b.d, -(b.rot || 0)), g0 = b.y0 + (b.bury || 0);
            let gmin = 1e9, gmax = -1e9; const p = [0, 0];
            for (let c = 0; c < 4; c++) { corner(R, c, p); const g = H(p[0], p[1]); if (g < gmin) gmin = g; if (g > gmax) gmax = g; }
            if (b.y0 + b.h < gmax + 1.5 || b.y0 > gmin - 0.05) return true;      // buried in a hillside, or its foot in the air over the low side
            if (roadsAt(R, g0, b.y0 + b.h, 1.4, tmpRoads).length) return true;
            if (mapOverlap(R, b.y0 + b.h, 1)) return true;
            for (let q = 0; q < lm.length; q++) { const L = lm[q]; if (Math.abs(L.R.x - R.x) < 400 && Math.abs(L.R.z - R.z) < 400 && overlap(R, L.R) > 1) return true; }
        }
        for (let k = n0.plain; k < ch.plain.length; k++) {
            const q = ch.plain[k], g = H(q.x, q.z);
            if (q.y > g + 2.2 || q.y + q.h < g + 0.45 || q.h <= 0.3) continue;
            if (roadsAt(rect(q.x, q.z, q.w, q.d, -(q.rot || 0)), Math.max(q.y, g), q.y + q.h, 0, tmpRoads).length) return true;
        }
        for (let k = n0.cyl; k < ch.cyl.length; k++) {
            const q = ch.cyl[k], g = H(q.x, q.z);
            if (q.y > g + 2.2 || q.y + q.h < g + 0.45) continue;
            if (point(q.x, q.z, g).pen > -q.r + 0.1) return true;
        }
        return false;
    };

    // ------------------------------------------------------------ a finished chunk
    // Takes out of a chunk's lists what stands in a roadway, on a junction or inside a building. Colliders, lamp lights
    // and kit pieces that belong to a removed thing go with it.
    const KEEP_PROP = new Set([9, 10, 18, 19]);      // cones and barriers (on the road on purpose), wire spans, highway signs
    const clean = (ch, treesOnly = false) => {
        const lots = [];
        for (const b of ch.boxes) if (b.lot >= 0 || b.rot === undefined) lots.push(b);
        const inLot = (x, z, y) => { for (let k = 0; k < lots.length; k++) { const b = lots[k]; if (y < b.y0 + b.h - 0.5 && Math.abs(x - b.x) < b.w / 2 - 0.5 && Math.abs(z - b.z) < b.d / 2 - 0.5) return true; } return false; };
        const inBuilding = (x, z, y) => inMapBuilding(x, z, y) || inLot(x, z, y) || inLandmark(x, z, y);
        const goneCols = new Set(), ck = (x, z) => Math.round(x * 8) * 100003 + Math.round(z * 8);
        let removed = 0;
        const keep = (list, test) => { let w = 0; for (let k = 0; k < list.length; k++) { const o = list[k]; if (test(o)) list[w++] = o; else removed++; } list.length = w; };
        keep(ch.trees, (t) => { if (!inScope(t.x, t.z)) return true; const p = point(t.x, t.z, t.y); if (p.pen > 0.1 || inBuilding(t.x, t.z, t.y + 1)) { goneCols.add(ck(t.x, t.z)); return false; } return true; });
        if (treesOnly) { if (goneCols.size) keep(ch.cols, (c) => !(c.tree && goneCols.has(ck(c.x, c.z)))); return removed; }
        const goneLamps = [], goneWires = new Set();
        keep(ch.props, (p) => {
            if (KEEP_PROP.has(p.type) || !inScope(p.x, p.z)) return true;
            const r = point(p.x, p.z, p.y);
            if (r.pen > 0.15 || inBuilding(p.x, p.z, p.y + 0.5)) { if (p.type === 0) goneLamps.push(p); if (p.wires) for (const w of p.wires) goneWires.add(w); return false; }
            return true;
        });
        if (goneWires.size) keep(ch.props, (p) => !goneWires.has(p));
        if (goneLamps.length) keep(ch.lights, (l) => { if (l.kind !== 'lamp') return true; for (const p of goneLamps) if (Math.abs(l.x - p.x) < 2.4 && Math.abs(l.z - p.z) < 2.4) return false; return true; });
        keep(ch.parked, (p) => {
            if (!inScope(p.x, p.z)) return true;
            const r = point(p.x, p.z, p.y);
            return !(r.junction || r.lane > 0.1 || inBuilding(p.x, p.z, p.y + 0.5));
        });
        keep(ch.tlights, (t) => { if (!inScope(t.x, t.z)) return true; if (point(t.x, t.z, t.y).pen > 0.2) { goneCols.add(ck(t.x, t.z)); return false; } return true; });
        // hedges, fences, walls, posts and tanks in a roadway (what a car would hit: foot under 2.2 m, more than a kerb high)
        const gonePlain = new Set();
        keep(ch.plain, (q) => {
            if (!inScope(q.x, q.z)) return true;
            const g = H(q.x, q.z);
            if (q.y > g + 2.2 || q.y + q.h < g + 0.45 || q.h <= 0.3 || Math.min(q.w, q.d) > 30) return true;
            if (roadsAt(rect(q.x, q.z, q.w, q.d, -(q.rot || 0)), Math.max(q.y, g), q.y + q.h, 0, tmpRoads).length) { gonePlain.add(q); goneCols.add(ck(q.x, q.z)); return false; }
            return true;
        });
        keep(ch.cyl, (q) => {
            if (!inScope(q.x, q.z)) return true;
            const g = H(q.x, q.z);
            if (q.y > g + 2.2 || q.y + q.h < g + 0.45) return true;
            if (point(q.x, q.z, g).pen > -Math.min(q.r, 0.4) + 0.2) { gonePlain.add(q); goneCols.add(ck(q.x, q.z)); return false; }
            return true;
        });
        if (gonePlain.size && ch.kit) keep(ch.kit, (k) => !((k.hide && k.hide.some((h) => gonePlain.has(h))) || (k.hideC && k.hideC.some((h) => gonePlain.has(h)))));
        if (goneCols.size) keep(ch.cols, (c) => !(goneCols.has(ck(c.x, c.z)) && !(c.hx > 15)));
        return removed;
    };

    return { fit, clean, cellBad, clearOf, point, setLandmarks, landmarkShift, inMapBuilding, overlap, rect };
}
