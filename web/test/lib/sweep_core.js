// The clean-up sweep (round 22): everything that stands on every chunk of a map, against the roads, the ground and each other.
// One function with no imports, so that the same text runs in node.js (web/test/city_sweep.test.mjs) and inside the game's
// page (the browser part of the same test hands it to the page as text).
//
//   sweepCore({ plan, C, ROAD_BY_ID, DISTRICTS, WORLD, SEA, bounds, bld, ID0, max })
//     plan, C      the plan of the land and what world/lots.js populate() returned (C.newChunk, C.stepChunk, C.chunkHasLand)
//     bounds       { x0, z0, x1, z1 }: the part of the world to sweep (a city: all of it; Miami: its real-map quarter)
//     bld, ID0     the map's building table and the first id of its buildings (which boxes are parts of one building)
//
// Returns { counts: { kind: n }, list: [{ kind, what, where, x, z, by }], chunks, things } with the worst of each kind first.
// Kinds:
//   building-in-road      a building's footprint reaches more than 0.5 m into a roadway (kerb to kerb) or a junction
//   building-on-pavement  a building leaves less than 1 m of a pavement free
//   building-overlap      two different buildings of the same height (within 1.5 m) stand in each other by more than 1.5 m
//   building-in-water     a building's middle stands in water
//   building-buried       the ground at a building is above its roof
//   building-floats       a building's foot is above the ground under one of its corners
//   landmark-in-road      a solid piece of a landmark model in a roadway
//   landmark-overlap      a landmark's building in a map building
//   thing-in-road         a prop, a tree, a container, a solid box or post in a roadway where cars drive
//   thing-in-building     a tree, a prop or a parked car inside a building
//   car-in-lane           a parked car in a driving lane, on a junction or off the road's own parking lane
//   thing-floats          a piece (or a group of pieces touching each other) that touches neither the ground nor anything that stands on it
//   thing-sunk            a prop or a tree whose foot is more than 0.6 m under the ground, or in water
export function sweepCore(env) {
    const { plan, C, ROAD_BY_ID, DISTRICTS, SEA, bounds, bld, ID0 = 0x6000000, max = 4000 } = env;
    const H = (x, z) => plan.heightAt(x, z);
    const PROPN = ['lamp', 'bench', 'bin', 'hydrant', 'bus stop', 'mailbox', 'umbrella', 'lifeguard hut', 'bollard', 'cone', 'barrier', 'traffic light', 'billboard', 'phone box', 'wind turbine', 'windsock', 'road light', 'utility pole', 'wire', 'highway sign'];
    // props that belong on the carriageway or reach over it on purpose
    const PROP_ON_ROAD = new Set([9, 10, 18, 19]);
    const list = [], counts = {};
    const where = (x, z, e) => {
        const d = plan.districtNear ? plan.districtNear(x, z) : plan.district(x, z);
        const dn = d === SEA || d === 255 || !DISTRICTS[d] ? 'open water' : DISTRICTS[d].name;
        const nr = e ? { edge: e } : plan.nearestRoad(x, z, 120);
        return `${dn}${nr && nr.edge.name ? ', ' + nr.edge.name : ''}`;
    };
    const add = (kind, what, x, z, by, e, extra) => { counts[kind] = (counts[kind] || 0) + 1; list.push({ kind, what, where: where(x, z, e), x: Math.round(x), z: Math.round(z), by: +by.toFixed(2), ...(extra || {}) }); };

    // ---------------------------------------------------------------- the roads, by cells of 64 m
    const RC = 64, rmap = new Map(), rkey = (i, j) => (j + 4096) * 8192 + i + 4096;
    const E = plan.edges, N = plan.nodes;
    for (let ei = 0; ei < E.length; ei++) {
        const e = E[ei], A = N[e.a], B = N[e.b], cls = ROAD_BY_ID[e.cls], r = cls.width / 2 + cls.walk + 3;
        const i0 = Math.floor((Math.min(A.x, B.x) - r) / RC), i1 = Math.floor((Math.max(A.x, B.x) + r) / RC), j0 = Math.floor((Math.min(A.z, B.z) - r) / RC), j1 = Math.floor((Math.max(A.z, B.z) + r) / RC);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = rkey(i, j); let a = rmap.get(k); if (!a) rmap.set(k, a = []); a.push(ei); }
    }
    const nmap = new Map();
    for (const n of N) { if (!(n.edges.length >= 3) || !(n.hx > 0)) continue; const k = rkey(Math.floor(n.x / RC), Math.floor(n.z / RC)); let a = nmap.get(k); if (!a) nmap.set(k, a = []); a.push(n); }
    const seen = new Int32Array(E.length).fill(-1); let stamp = 0;
    const edgesNear = (x0, z0, x1, z1, fn) => {
        stamp++;
        for (let j = Math.floor(z0 / RC); j <= Math.floor(z1 / RC); j++) for (let i = Math.floor(x0 / RC); i <= Math.floor(x1 / RC); i++) {
            const a = rmap.get(rkey(i, j)); if (!a) continue;
            for (const ei of a) { if (seen[ei] === stamp) continue; seen[ei] = stamp; fn(E[ei]); }
        }
    };
    const nodesNear = (x0, z0, x1, z1, fn) => { for (let j = Math.floor(z0 / RC) - 1; j <= Math.floor(z1 / RC) + 1; j++) for (let i = Math.floor(x0 / RC) - 1; i <= Math.floor(x1 / RC) + 1; i++) { const a = nmap.get(rkey(i, j)); if (a) for (const n of a) fn(n); } };
    // a road above or below what stands there (a bridge's deck over a street, a building under a viaduct) does not count
    const roadY = (e, x, z) => { const A = N[e.a], B = N[e.b], dx = B.x - A.x, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1))); return A.y + (B.y - A.y) * t; };
    const ptSeg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
    // how far a point is inside the nearest roadway (positive: inside), which road, and how far into its pavement
    const pointRoad = (x, z, y) => {
        let pen = -1e9, edge = null, walk = 0, cen = 1e9;
        edgesNear(x - 14, z - 14, x + 14, z + 14, (e) => {
            if (y !== undefined && Math.abs(roadY(e, x, z) - y) > 3.5) return;
            const A = N[e.a], B = N[e.b], cls = ROAD_BY_ID[e.cls], d = ptSeg(x, z, A.x, A.z, B.x, B.z), p = cls.width / 2 - d;
            if (p > pen) { pen = p; edge = e; walk = cls.walk; cen = d; }
        });
        let junction = null;
        nodesNear(x, z, x, z, (n) => { if (y !== undefined && Math.abs(n.y - y) > 3.5) return; const p = Math.min(n.hx - Math.abs(x - n.x), n.hz - Math.abs(z - n.z)); if (p > 0) { junction = n; if (p > pen) pen = p; } });
        return { pen, edge, walk, cen, junction };
    };
    // a turned rectangle against a road: the distance from the road's centre line to the rectangle (0 when it crosses it)
    const segRect = (ax, az, bx, bz, R) => {
        const loc = (x, z) => [(x - R.x) * R.c + (z - R.z) * R.s, -(x - R.x) * R.s + (z - R.z) * R.c];
        const [a0, a1] = loc(ax, az), [b0, b1] = loc(bx, bz);
        // crossing (Liang-Barsky)
        { let t0 = 0, t1 = 1, ok = true; const dx = b0 - a0, dz = b1 - a1;
            for (const [p, q] of [[-dx, a0 + R.hx], [dx, R.hx - a0], [-dz, a1 + R.hz], [dz, R.hz - a1]]) { if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) { if (r > t1) ok = false; else if (r > t0) t0 = r; } else { if (r < t0) ok = false; else if (r < t1) t1 = r; } } }
            if (ok && t0 <= t1) return 0; }
        const pr = (x, z) => Math.hypot(Math.max(0, Math.abs(x) - R.hx), Math.max(0, Math.abs(z) - R.hz));
        let d = Math.min(pr(a0, a1), pr(b0, b1));
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) d = Math.min(d, ptSeg(sx * R.hx, sz * R.hz, a0, a1, b0, b1));
        return d;
    };
    const rectOf = (x, z, w, d, a) => ({ x, z, hx: w / 2, hz: d / 2, c: Math.cos(a), s: Math.sin(a), a, ex: (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * d) / 2, ez: (Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * d) / 2 });
    const corners = (R, k = 1) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [R.x + a * R.hx * k * R.c - b * R.hz * k * R.s, R.z + a * R.hx * k * R.s + b * R.hz * k * R.c]);
    // a rectangle against the roads: { pen: metres into a roadway, free: metres of pavement left, edge }
    const rectRoad = (R, yBase, yTop) => {
        let pen = -1e9, edge = null, free = 1e9, fedge = null;
        edgesNear(R.x - R.ex - 24, R.z - R.ez - 24, R.x + R.ex + 24, R.z + R.ez + 24, (e) => {
            const ry = roadY(e, R.x, R.z);
            if (ry > yTop + 1.5 || ry < yBase - 6) return;          // the road passes over it, or it stands on something well above the road
            const A = N[e.a], B = N[e.b], cls = ROAD_BY_ID[e.cls], d = segRect(A.x, A.z, B.x, B.z, R), p = cls.width / 2 - d;
            if (p > pen) { pen = p; edge = e; }
            if (cls.walk > 0 && d - cls.width / 2 < free) { free = d - cls.width / 2; fedge = e; }
        });
        nodesNear(R.x - R.ex, R.z - R.ez, R.x + R.ex, R.z + R.ez, (n) => {
            if (n.y > yTop + 1.5 || n.y < yBase - 6) return;
            // (the junction's square against the rectangle: by the rectangle's corners and the square's)
            let p = -1e9;
            for (const [x, z] of corners(R)) p = Math.max(p, Math.min(n.hx - Math.abs(x - n.x), n.hz - Math.abs(z - n.z)));
            for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const lx = (n.x + sx * n.hx - R.x) * R.c + (n.z + sz * n.hz - R.z) * R.s, lz = -(n.x + sx * n.hx - R.x) * R.s + (n.z + sz * n.hz - R.z) * R.c; p = Math.max(p, Math.min(R.hx - Math.abs(lx), R.hz - Math.abs(lz))); }
            if (p > pen) { pen = p; edge = E[n.edges[0]]; }
        });
        return { pen, edge, free, fedge };
    };
    // two turned rectangles: how deep they stand in each other (separating axes; 0 or less: apart)
    const overlap = (P, Q) => {
        let m = 1e9;
        for (const R of [P, Q]) for (const [ux, uz] of [[R.c, R.s], [-R.s, R.c]]) {
            const pr = (S) => { const c = S.x * ux + S.z * uz, r = Math.abs(S.hx * (S.c * ux + S.s * uz)) + Math.abs(S.hz * (-S.s * ux + S.c * uz)); return [c - r, c + r]; };
            const [a0, a1] = pr(P), [b0, b1] = pr(Q);
            m = Math.min(m, Math.min(a1, b1) - Math.max(a0, b0));
            if (m <= 0) return m;
        }
        return m;
    };
    const inRect = (R, x, z, m = 0) => { const lx = (x - R.x) * R.c + (z - R.z) * R.s, lz = -(x - R.x) * R.s + (z - R.z) * R.c; return Math.min(R.hx - Math.abs(lx), R.hz - Math.abs(lz)) - m; };

    // which building a box is a part of (the map's buildings are one or more boxes; a lot's boxes are one group)
    let grp = null;
    if (bld) { grp = new Int32Array(bld.n); let g = -1; for (let i = 0; i < bld.n; i++) { if (bld.kind[i] & 16) g = i; grp[i] = g < 0 ? i : g; } }
    const groupOf = (b) => (b.id >= ID0 && b.id < ID0 + 0x1000000 && grp ? 'm' + grp[b.id - ID0] : b.lm ? 'L' + b.lm : b.lot >= 0 ? 'l' + b.lot : 'x' + b.id);
    const nameOf = (b) => b.name || (b.lm ? `landmark ${b.lm}` : b.id >= ID0 ? `map building ${b.id - ID0}` : b.lot >= 0 ? `building on lot ${b.lot}` : 'building');

    // ---------------------------------------------------------------- every chunk
    const CH = C.CHUNK || 200;
    const ci0 = Math.floor(bounds.x0 / CH), ci1 = Math.ceil(bounds.x1 / CH) - 1, cj0 = Math.floor(bounds.z0 / CH), cj1 = Math.ceil(bounds.z1 / CH) - 1;
    let chunks = 0, things = 0;
    // buildings of the chunks already swept, by cells of 64 m (for overlaps across a chunk's edge), and the static content's
    const bmap = new Map();
    const bput = (o) => { for (let j = Math.floor((o.R.z - o.R.ez) / RC); j <= Math.floor((o.R.z + o.R.ez) / RC); j++) for (let i = Math.floor((o.R.x - o.R.ex) / RC); i <= Math.floor((o.R.x + o.R.ex) / RC); i++) { const k = rkey(i, j); let a = bmap.get(k); if (!a) bmap.set(k, a = []); a.push(o); } };
    const bnear = (R, fn) => { const done = new Set(); for (let j = Math.floor((R.z - R.ez) / RC); j <= Math.floor((R.z + R.ez) / RC); j++) for (let i = Math.floor((R.x - R.ex) / RC); i <= Math.floor((R.x + R.ex) / RC); i++) { const a = bmap.get(rkey(i, j)); if (a) for (const o of a) if (!done.has(o)) { done.add(o); fn(o); } } };
    const boxRec = (b) => ({ b, R: rectOf(b.x, b.z, b.w, b.d, -(b.rot || 0)), y0: b.y0, y1: b.y0 + b.h, g: groupOf(b) });

    const checkBuilding = (o, isLandmark) => {
        const b = o.b, R = o.R;
        things++;
        const rr = rectRoad(R, b.y0 + (b.bury || 0), o.y1);
        if (rr.pen > 0.5) add(isLandmark ? 'landmark-in-road' : 'building-in-road', nameOf(b), b.x, b.z, rr.pen, rr.edge);
        else if (!isLandmark && rr.free < 1.0 && rr.fedge) add('building-on-pavement', nameOf(b), b.x, b.z, 1.0 - rr.free, rr.fedge);
        // the ground
        let gmin = 1e9, gmax = -1e9;
        for (const [x, z] of corners(R, 0.98)) { const g = H(x, z); gmin = Math.min(gmin, g); gmax = Math.max(gmax, g); }
        const gc = H(b.x, b.z);
        if (!isLandmark && gc < -0.3 && gmax < 0.3) {
            // (a building over the water stands on a pier: a solid deck under the whole of it, its top above the water)
            let deck = false;
            for (const q of (o.ch ? o.ch.plain : [])) if (q.y + q.h > 0.25 && q.y < 0.2 && Math.abs(q.x - b.x) < 0.5 && Math.abs(q.z - b.z) < 0.5 && q.w >= b.w && q.d >= b.d) { deck = true; break; }
            if (!deck) add('building-in-water', nameOf(b), b.x, b.z, -gc);
        }
        if (o.y1 < gmax + 1.2 && gmax > 0.5) add('building-buried', nameOf(b), b.x, b.z, gmax - o.y1 + 1.2);
        if (b.y0 > Math.max(gmin, 0) + 0.05 && !b.onRoad) {
            // (a landmark's upper stages stand on its lower ones)
            let on = false;
            if (isLandmark) {
                for (const q of C.boxes) if (q !== b && q.y0 < b.y0 && q.y0 + q.h > b.y0 - 0.4 && overlap(R, rectOf(q.x, q.z, q.w, q.d, -(q.rot || 0))) > 0.2) { on = true; break; }
                if (!on) for (const q of C.plain) if (q.y < b.y0 && q.y + q.h > b.y0 - 0.4 && overlap(R, rectOf(q.x, q.z, q.w, q.d, -(q.rot || 0))) > 0.2) { on = true; break; }
                if (!on) for (const q of C.cyl) if (q.y < b.y0 && q.y + q.h > b.y0 - 0.4 && overlap(R, rectOf(q.x, q.z, q.r * 2, q.r * 2, 0)) > 0.2) { on = true; break; }
            }
            if (!on) add('building-floats', nameOf(b), b.x, b.z, b.y0 - Math.max(gmin, 0));
        }
        // other buildings
        bnear(R, (q) => {
            if (q === o || q.g === o.g) return;
            if (q.y0 >= o.y1 - 0.5 || o.y0 >= q.y1 - 0.5) return;
            const m = overlap(R, q.R);
            if (m > 1.5) {
                const lm = !!(b.lm || q.b.lm);
                // (two buildings of different heights that stand in each other read as one building with a taller part, a tower on
                // its base or an annex; what is wrong is two of the same height: their roofs and walls fight)
                if (!lm && Math.abs((o.y1 - o.y0) - (q.y1 - q.y0)) > 1.5) return;
                // (how much of the smaller one's footprint lies in the other: five points)
                const sm = b.w * b.d <= q.b.w * q.b.d ? o : q, bg = sm === o ? q : o;
                let ins = inRect(bg.R, sm.R.x, sm.R.z) > 0 ? 1 : 0; for (const [x, z] of corners(sm.R, 0.9)) if (inRect(bg.R, x, z) > 0) ins++;
                add(lm ? 'landmark-overlap' : 'building-overlap', `${nameOf(b)} and ${nameOf(q.b)}`, b.x, b.z, m, null, { inside: ins, hs: +(sm.y1 - sm.y0).toFixed(0), hb: +(bg.y1 - bg.y0).toFixed(0), as: Math.round(sm.b.w * sm.b.d), ab: Math.round(bg.b.w * bg.b.d) });
            }
        });
        bput(o);
    };
    // the static content first (landmarks, the districts' own places)
    // (only what lies in the part of the world that is swept: Miami's invented land has its own test, web/test/floating.mjs)
    const inB = (o) => o.x >= bounds.x0 && o.x <= bounds.x1 && o.z >= bounds.z0 && o.z <= bounds.z1;
    for (const b of C.boxes) if (inB(b)) checkBuilding(boxRec(b), true);
    const staticSolids = [];
    for (const p of C.plain) staticSolids.push(p);

    // a piece that stands on the ground or hangs: a box { x, y, z, w, h, d, rot } or a post { x, y, z, r, h }
    const sweepChunk = (ch, isStatic) => {
        const pieces = [];      // { x0, x1, z0, z1, y0, y1, grounded, what, x, z }
        const boxes = isStatic ? [] : ch.boxes.map((b) => { const o = boxRec(b); o.ch = ch; return o; });
        if (!isStatic) for (const o of boxes) checkBuilding(o, false);
        // (for "inside a building" and "stands on a roof": this chunk's buildings and the static ones near)
        const roofAt = (x, z, yMax) => { let top = -1e9; bnear({ x, z, ex: 0.5, ez: 0.5 }, (q) => { if (q.y1 <= yMax + 0.4 && inRect(q.R, x, z) > -0.3) top = Math.max(top, q.y1); }); return top; };
        const insideBld = (x, z, y) => { let hit = null; bnear({ x, z, ex: 0.5, ez: 0.5 }, (q) => { if (y < q.y1 - 0.5 && y > q.y0 - 1 && inRect(q.R, x, z) > 0.6) hit = q; }); return hit; };
        // ---- solid boxes and posts
        for (const p of ch.plain) {
            things++;
            const a = -(p.rot || 0), R = rectOf(p.x, p.z, p.w, p.d, a);
            const g = H(p.x, p.z);
            // (a wire between two poles hangs on purpose: thinner than 6 cm both ways)
            if (!(p.h <= 0.06 && Math.min(p.w, p.d) <= 0.06)) pieces.push({ x0: p.x - R.ex, x1: p.x + R.ex, z0: p.z - R.ez, z1: p.z + R.ez, y0: p.y, y1: p.y + p.h, x: p.x, z: p.z, what: `box ${p.w.toFixed(1)} x ${p.h.toFixed(1)} x ${p.d.toFixed(1)} m`, R, onRoad: p.onRoad, lm: p.lm });
            // in a roadway: only what a car would hit (its foot under 2.2 m above the road, more than a kerb high, not a deck)
            if (p.y < g + 2.2 && p.y + p.h > g + 0.45 && p.h > 0.3 && !p.onRoad) {
                const rr = rectRoad(R, Math.max(p.y, g), p.y + p.h);
                if (rr.pen > 0.6 && Math.min(p.w, p.d) < 30) add(isStatic ? 'landmark-in-road' : 'thing-in-road', `${p.lm ? p.lm + ': ' : ''}a solid box ${p.w.toFixed(1)} x ${p.h.toFixed(1)} x ${p.d.toFixed(1)} m`, p.x, p.z, rr.pen, rr.edge);
            }
        }
        for (const p of ch.cyl) {
            things++;
            const g = H(p.x, p.z);
            pieces.push({ x0: p.x - p.r, x1: p.x + p.r, z0: p.z - p.r, z1: p.z + p.r, y0: p.y, y1: p.y + p.h, x: p.x, z: p.z, what: `post or tank ${(p.r * 2).toFixed(1)} m across, ${p.h.toFixed(1)} m high`, onRoad: p.onRoad, lm: p.lm });
            if (p.y < g + 2.2 && p.y + p.h > g + 0.45 && !p.onRoad) { const pr = pointRoad(p.x, p.z, g); if (pr.pen - 0 > 0.4 - Math.min(0.4, p.r)) add(isStatic ? 'landmark-in-road' : 'thing-in-road', `${p.lm ? p.lm + ': ' : ''}a post or tank ${(p.r * 2).toFixed(1)} m across`, p.x, p.z, pr.pen + p.r, pr.edge); }
        }
        for (const p of ch.gables) { const R = rectOf(p.x, p.z, p.w, p.d, -(p.rot || 0)); pieces.push({ x0: p.x - R.ex, x1: p.x + R.ex, z0: p.z - R.ez, z1: p.z + R.ez, y0: p.y, y1: p.y + p.h, x: p.x, z: p.z, what: 'a pitched roof' }); things++; }
        // ---- what floats: pieces that touch each other make a group; a group floats when none of it touches the ground, a building or the static content
        {
            const n = pieces.length, par = new Int32Array(n).map((_, i) => i), find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
            const grounded = new Uint8Array(n);
            const T = 0.3;
            for (let i = 0; i < n; i++) {
                const p = pieces[i];
                // the ground under its footprint (the highest of five points), or water it stands in
                let g = H(p.x, p.z); for (const [x, z] of [[p.x0, p.z0], [p.x1, p.z0], [p.x0, p.z1], [p.x1, p.z1]]) g = Math.max(g, H(x, z));
                if (p.y0 <= Math.max(g, 0) + T) { grounded[i] = 1; continue; }
                // a building under or beside it
                bnear({ x: p.x, z: p.z, ex: (p.x1 - p.x0) / 2 + T, ez: (p.z1 - p.z0) / 2 + T }, (q) => {
                    if (grounded[i]) return;
                    if (p.y0 > q.y1 + T || p.y1 < q.y0 - T) return;
                    const R2 = { x: p.x, z: p.z, hx: (p.x1 - p.x0) / 2 + T, hz: (p.z1 - p.z0) / 2 + T, c: 1, s: 0 };
                    if (overlap(R2, q.R) > 0) grounded[i] = 1;
                });
                if (!grounded[i] && !isStatic) for (const s of staticNear(p)) { if (s) { grounded[i] = 1; break; } }
            }
            // sort by x and join what touches
            const idx = [...pieces.keys()].sort((a, b) => pieces[a].x0 - pieces[b].x0);
            for (let u = 0; u < n; u++) {
                const p = pieces[idx[u]];
                for (let v = u + 1; v < n; v++) {
                    const q = pieces[idx[v]];
                    if (q.x0 > p.x1 + T) break;
                    if (q.z0 > p.z1 + T || q.z1 < p.z0 - T || q.y0 > p.y1 + T || q.y1 < p.y0 - T) continue;
                    const a = find(idx[u]), b = find(idx[v]); if (a !== b) par[a] = b;
                }
            }
            const gOf = new Map();
            for (let i = 0; i < n; i++) { const r = find(i); if (grounded[i]) gOf.set(r, 1); else if (!gOf.has(r)) gOf.set(r, 0); }
            const told = new Set();
            for (let i = 0; i < n; i++) {
                const r = find(i);
                if (gOf.get(r) || told.has(r)) continue;
                told.add(r);
                const p = pieces[i];
                if (p.onRoad) continue;      // (the cables and towers of a bridge, an interchange's upper decks: they belong over the road)
                let g = H(p.x, p.z); const roof = roofAt(p.x, p.z, p.y0 + 1e6);
                add('thing-floats', (isStatic ? `landmark ${p.lm || ''} piece: ` : '') + p.what, p.x, p.z, p.y0 - Math.max(g, roof, 0));
            }
        }
        if (isStatic) return;
        // ---- trees, props, parked cars, containers, traffic lights
        for (const t of ch.trees) {
            things++;
            const pr = pointRoad(t.x, t.z, t.y);
            if (pr.pen > 0.25) add('thing-in-road', 'a tree', t.x, t.z, pr.pen, pr.edge);
            else { const q = insideBld(t.x, t.z, t.y + 1); if (q) add('thing-in-building', `a tree in ${nameOf(q.b)}`, t.x, t.z, inRect(q.R, t.x, t.z)); }
        }
        for (const p of ch.props) {
            things++;
            const g = H(p.x, p.z), nm = PROPN[p.type] || `prop ${p.type}`;
            if (!PROP_ON_ROAD.has(p.type)) {
                const pr = pointRoad(p.x, p.z, p.y);
                if (pr.pen > 0.3) add('thing-in-road', `a ${nm}`, p.x, p.z, pr.pen, pr.edge);
                else { const q = insideBld(p.x, p.z, p.y + 0.5); if (q) add('thing-in-building', `a ${nm} in ${nameOf(q.b)}`, p.x, p.z, inRect(q.R, p.x, p.z)); }
            }
            if (p.type !== 18) {
                if (g < -0.2 && p.y < 0.2) add('thing-sunk', `a ${nm} in water`, p.x, p.z, -g);
                else if (p.y < g - 0.6) add('thing-sunk', `a ${nm}`, p.x, p.z, g - p.y);
                else if (p.y > g + 0.3) { const roof = roofAt(p.x, p.z, p.y); let on = roof > p.y - 0.4; if (!on) for (const q of pieces) if (p.x > q.x0 - 0.3 && p.x < q.x1 + 0.3 && p.z > q.z0 - 0.3 && p.z < q.z1 + 0.3 && Math.abs(q.y1 - p.y) < 0.4) { on = true; break; } if (!on) add('thing-floats', `a ${nm}`, p.x, p.z, p.y - g); }
            }
        }
        for (const p of ch.tlights) { things++; const pr = pointRoad(p.x, p.z, p.y); if (pr.pen > 0.3) add('thing-in-road', 'a traffic light post', p.x, p.z, pr.pen, pr.edge); }
        for (const p of ch.parked) {
            things++;
            const q = insideBld(p.x, p.z, p.y + 0.5);
            if (q) { add('thing-in-building', `a parked car in ${nameOf(q.b)}`, p.x, p.z, inRect(q.R, p.x, p.z)); continue; }
            const pr = pointRoad(p.x, p.z, p.y);
            if (pr.junction) { add('car-in-lane', 'a parked car on a junction', p.x, p.z, pr.pen, pr.edge); continue; }
            if (pr.edge && pr.pen > 0) {
                // on a road: it must be in that road's parking lane, or (a road with none) off the driving lanes
                const cls = ROAD_BY_ID[pr.edge.cls], drive = cls.lanes * cls.laneW;
                if (pr.cen < drive - 0.25) add('car-in-lane', 'a parked car in a driving lane', p.x, p.z, drive - pr.cen, pr.edge);
            }
            const g = H(p.x, p.z);
            if (Math.abs(p.y - g) > 0.5) add(p.y > g ? 'thing-floats' : 'thing-sunk', 'a parked car', p.x, p.z, Math.abs(p.y - g));
        }
        for (const c of ch.containers || []) {
            things++;
            if (c.x === undefined) continue;
            const pr = pointRoad(c.x, c.z, H(c.x, c.z));
            if (pr.pen > 0.3) add('thing-in-road', 'a container', c.x, c.z, pr.pen, pr.edge);
        }
    };
    // the static content's solid pieces near a piece (so that a chunk's piece hung on a landmark is not said to float)
    const smap = new Map();
    for (const p of [...C.plain, ...C.cyl]) { const k = rkey(Math.floor(p.x / RC), Math.floor(p.z / RC)); let a = smap.get(k); if (!a) smap.set(k, a = []); a.push(p); }
    function* staticNear(p) {
        for (let j = Math.floor(p.z0 / RC) - 1; j <= Math.floor(p.z1 / RC) + 1; j++) for (let i = Math.floor(p.x0 / RC) - 1; i <= Math.floor(p.x1 / RC) + 1; i++) {
            const a = smap.get(rkey(i, j)); if (!a) continue;
            for (const s of a) { const r = s.r !== undefined ? s.r : Math.max(s.w, s.d) / 2; if (s.x + r > p.x0 - 0.3 && s.x - r < p.x1 + 0.3 && s.z + r > p.z0 - 0.3 && s.z - r < p.z1 + 0.3 && s.y < p.y1 + 0.3 && s.y + s.h > p.y0 - 0.3) yield s; }
        }
    }
    // (each chunk and then its neighbours' buildings are known to the next: overlaps across a chunk's edge are found once, by the later chunk)
    // (as in the game, a chunk's open-land trees are planted when the chunks round it have built what stands on them:
    // one row ahead is built before a row is planted and swept)
    const buildRow = (cj) => { const row = []; if (cj > cj1) return row; for (let ci = ci0; ci <= ci1; ci++) { if (!C.chunkHasLand(ci, cj)) continue; const ch = C.newChunk(ci, cj); for (let k = 0; k < 20000; k++) if (C.stepChunk(ch)) break; row.push(ch); } return row; };
    let cur = buildRow(cj0), prev = [];
    void prev;
    for (let cj = cj0; cj <= cj1; cj++) {
        const next = buildRow(cj + 1);
        for (const ch of cur) { if (C.plantChunk) C.plantChunk(ch); chunks++; sweepChunk(ch, false); }
        prev = cur; cur = next;
    }
    // (the static content's pieces last: a mural or a sign of the static content hangs on a building of a chunk)
    sweepChunk({ plain: C.plain.filter(inB), cyl: C.cyl.filter(inB), gables: C.gables.filter(inB), boxes: [] }, true);
    const order = ['building-in-road', 'building-on-pavement', 'building-overlap', 'landmark-in-road', 'landmark-overlap', 'building-in-water', 'building-buried', 'building-floats', 'thing-in-road', 'car-in-lane', 'thing-in-building', 'thing-floats', 'thing-sunk'];
    list.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.by - a.by);
    // (the whole list can be tens of thousands long before the fixes: the worst `max` of each kind are kept)
    const kept = [], per = {};
    for (const f of list) { per[f.kind] = (per[f.kind] || 0) + 1; if (per[f.kind] <= max) kept.push(f); }
    return { counts, list: kept, chunks, things };
}
