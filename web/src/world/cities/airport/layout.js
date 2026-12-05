// (round 23) The layout of a city's airport, worked out once from its map data (data/cities/airports/<id>.js) and its
// place in the world (world/cities/airfield.js Field): what the static builder (./build.js) and the running airport
// (./runtime.js) both need, in game coordinates. Plain JS, no three.js.
//
//   runways    { ref, ax, az, bx, bz, w, len, dx, dz, cx, cz } (a: the west end; d: the unit direction a to b)
//   stands     where an airliner is parked: { x, z, yaw, size } (size 0 small .. 2 wide-body), nose to its terminal,
//              chosen from the map's parking positions near a terminal, at least STAND_GAP m apart
//   tower      { x, z, h }: the map's control tower, else by rule between the terminals and the nearest runway
//   hub        { x, z }: the middle of the terminals (an airport whose terminals ring a loop road keeps its landmark there)
//   kerb       { x, z, yaw }: the departures kerb of the biggest terminal: the airport's flight point
//   gates      openings in the fence: where the airport's own roads cross it
//   links      paved links from the ends of the airport's roads at the fence to the nearest street of the belt
//   police     where the airport police wait: { x, z, yaw }[]
//   ga         the general aviation apron: an open place for a small plane and a helicopter
// Every choice is a rule on the data: nothing is placed by a written coordinate.

const STAND_GAP = 58;

const segDist = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t, qz = az + dz * t;
    return { d: Math.hypot(px - qx, pz - qz), x: qx, z: qz, t };
};
const polyDist = (px, pz, P) => { let b = null; for (let i = 0; i + 1 < P.length; i++) { const r = segDist(px, pz, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]); if (!b || r.d < b.d) { b = r; b.seg = i; } } return b; };
// distance from a point to an oriented box [x, z, w, d, yaw] (0 inside)
const boxDist = (px, pz, b) => {
    const c = Math.cos(b[4]), s = Math.sin(b[4]), dx = px - b[0], dz = pz - b[1];
    // (yaw turns +x towards -z: the box's own axes)
    const u = dx * c - dz * s, v = dx * s + dz * c;
    const ou = Math.max(0, Math.abs(u) - b[2] / 2), ov = Math.max(0, Math.abs(v) - b[3] / 2);
    return Math.hypot(ou, ov);
};

export function airportLayout(F, plan) {
    const D = F.D, gx = (x) => F.ox + x, gz = (z) => F.oz + z;
    const L = { name: F.name, sign: F.def.sign || '', field: F };
    // ---- runways
    L.runways = D.runways.map((r) => {
        const ax = gx(r.a[0]), az = gz(r.a[1]), bx = gx(r.b[0]), bz = gz(r.b[1]), len = Math.hypot(bx - ax, bz - az);
        return { ref: r.ref, ax, az, bx, bz, w: r.w, len, dx: (bx - ax) / len, dz: (bz - az) / len, cx: (ax + bx) / 2, cz: (az + bz) / 2 };
    });
    const onRunway = (x, z, m) => { for (const r of L.runways) if (segDist(x, z, r.ax, r.az, r.bx, r.bz).d < r.w / 2 + m) return r; return null; };
    L.onRunway = onRunway;
    // ---- buildings in game coordinates (each box [x, z, w, d, yaw]), by kind
    const boxes = (list) => list.map((o) => ({ h: o.h, b: o.b.map((b) => [gx(b[0]), gz(b[1]), b[2], b[3], b[4]]) }));
    L.terminals = boxes(D.terminals); L.hangars = boxes(D.hangars); L.garages = boxes(D.garages); L.sheds = boxes(D.sheds);
    // (anything of the map's that a runway or its strip would run through is left out: nothing stands on a runway)
    // (and only what stands wholly inside the fence, 4 m in: outside it the belt's own lots are built)
    const inside = (b) => { const c = Math.cos(b[4]), s = Math.sin(b[4]); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) if (F.dist(b[0] + u * b[2] / 2 * c + v * b[3] / 2 * s, b[1] - u * b[2] / 2 * s + v * b[3] / 2 * c) < 4) return false; return true; };
    const clearOf = (list) => list.map((o) => ({ h: o.h, b: o.b.filter((b) => inside(b) && !onRunway(b[0], b[1], Math.max(b[2], b[3]) / 2 + 40)) })).filter((o) => o.b.length);
    L.terminals = clearOf(L.terminals); L.hangars = clearOf(L.hangars); L.sheds = clearOf(L.sheds);
    // (the parking decks may stand outside the fence: the field claims them, world/cities/airfield.js inDeck)
    L.garages = L.garages.map((o) => ({ h: o.h, b: o.b.filter((b) => !onRunway(b[0], b[1], Math.max(b[2], b[3]) / 2 + 40)) })).filter((o) => o.b.length);
    const termBoxes = []; for (const t of L.terminals) for (const b of t.b) termBoxes.push(b);
    const nearTerminal = (x, z) => { let best = null, bd = 1e9; for (const b of termBoxes) { const d = boxDist(x, z, b); if (d < bd) { bd = d; best = b; } } return { b: best, d: bd }; };
    const inAnyBox = (x, z, m) => { for (const list of [L.terminals, L.hangars, L.garages, L.sheds]) for (const o of list) for (const b of o.b) if (boxDist(x, z, b) < m) return true; return false; };
    L.inAnyBox = inAnyBox;
    // ---- the hub: the middle of the terminals, by area
    { let sx = 0, sz = 0, sa = 0; for (const b of termBoxes) { const a = b[2] * b[3]; sx += b[0] * a; sz += b[1] * a; sa += a; } L.hub = sa ? { x: sx / sa, z: sz / sa } : { x: F.ox, z: F.oz }; }
    // ---- stands: the map's parking positions within 75 m of a terminal, clear of runways, STAND_GAP apart; nose to the terminal
    const stands = [];
    const cand = D.stands.map(([x, z, yaw]) => ({ x: gx(x), z: gz(z), yaw })).map((s) => ({ ...s, t: nearTerminal(s.x, s.z) })).filter((s) => s.t.b && s.t.d > 8 && s.t.d < 75 && !onRunway(s.x, s.z, 70));
    cand.sort((p, q) => p.t.d - q.t.d);
    for (const s of cand) {
        if (stands.some((o) => (o.x - s.x) ** 2 + (o.z - s.z) ** 2 < STAND_GAP * STAND_GAP)) continue;
        if (inAnyBox(s.x, s.z, 8)) continue;
        // nose to the nearest point of the terminal
        const b = s.t.b, c = Math.cos(b[4]), sn = Math.sin(b[4]), dx = s.x - b[0], dz = s.z - b[1];
        const u = Math.max(-b[2] / 2, Math.min(b[2] / 2, dx * c - dz * sn)), v = Math.max(-b[3] / 2, Math.min(b[3] / 2, dx * sn + dz * c));
        const px = b[0] + u * c + v * sn, pz = b[1] - u * sn + v * c;
        const yaw = Math.atan2(px - s.x, pz - s.z);
        // (pulled back from the terminal so the nose stops 6 m short of the wall)
        const back = Math.max(0, 30 - s.t.d);
        const x = s.x - Math.sin(yaw) * back, z = s.z - Math.cos(yaw) * back;
        stands.push({ x, z, yaw, size: s.t.d > 45 ? 2 : (stands.length % 3 === 0 ? 1 : 0) });
        if (stands.length >= 90) break;
    }
    L.stands = stands;
    // ---- the tower: the map's, else between the hub and the nearest runway, clear of everything
    if (D.tower) L.tower = { x: gx(D.tower.p[0]), z: gz(D.tower.p[1]), h: Math.max(40, Math.min(D.tower.h || 70, 120)) };
    else {
        let best = null;
        for (const r of L.runways) { const q = segDist(L.hub.x, L.hub.z, r.ax, r.az, r.bx, r.bz); if (!best || q.d < best.d) best = q; }
        let x = L.hub.x, z = L.hub.z;
        if (best) { x = (L.hub.x + best.x) / 2; z = (L.hub.z + best.z) / 2; }
        for (let k = 0; k < 40 && (inAnyBox(x, z, 14) || onRunway(x, z, 90)); k++) { x += 17; z += (k % 2 ? 9 : -9); }
        L.tower = { x, z, h: 76 };
    }
    // ---- the airport's own roads, in game coordinates
    // (a two-level road, a terminal loop's departures deck over its arrivals road, is drawn once at grade; tunnels are left out)
    L.roads = D.roads.filter((r) => r.up >= 0).map((r) => ({ w: r.w, p: r.p.map(([x, z]) => [gx(x), gz(z)]) }));
    // ---- the kerb: on the road nearest to the biggest terminal, 0.5 of a road's width from its middle, towards it
    {
        let big = null, ba = 0; for (const b of termBoxes) { const a = b[2] * b[3]; if (a > ba) { ba = a; big = b; } }
        let best = null;
        if (big) for (const r of L.roads) { const q = polyDist(big[0], big[1], r.p); if (q && (!best || q.d < best.q.d)) best = { q, r }; }
        if (best) {
            const { q, r } = best, A = r.p[q.seg], B = r.p[q.seg + 1], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
            let nx = -(B[1] - A[1]) / l, nz = (B[0] - A[0]) / l; if ((big[0] - q.x) * nx + (big[1] - q.z) * nz < 0) { nx = -nx; nz = -nz; }
            const off = r.w / 2 + 2.5;
            L.kerb = { x: q.x + nx * off, z: q.z + nz * off, yaw: Math.atan2(-nx, -nz), road: r };
        } else if (big) L.kerb = { x: big[0], z: big[1] + big[3] / 2 + 12, yaw: 0, road: null };
        else L.kerb = { x: L.hub.x, z: L.hub.z, yaw: 0, road: null };
    }
    // ---- gates: where a road of the airport crosses the fence (the fence leaves a gap there)
    const fence = F.fence;
    L.gates = [];
    for (const r of L.roads) for (let i = 0; i + 1 < r.p.length; i++) {
        const a = r.p[i], b = r.p[i + 1];
        for (let k = 0; k < fence.length; k++) {
            const c = fence[k], d = fence[(k + 1) % fence.length];
            const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1], den = r0 * s1 - r1 * s0;
            if (Math.abs(den) < 1e-9) continue;
            const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
            if (t < 0 || t > 1 || u < 0 || u > 1) continue;
            L.gates.push({ x: a[0] + r0 * t, z: a[1] + r1 * t, w: r.w + 8 });
        }
    }
    // ---- links: each end of an airport road that stands near the fence (inside or out) and is not met by another road
    // of the airport is paved on to the nearest street of the belt outside the fence (within 700 m)
    L.links = [];
    if (plan) {
        const ends = [];
        for (const r of L.roads) for (const e of [r.p[0], r.p[r.p.length - 1]]) {
            const fd = F.dist(e[0], e[1]);
            if (fd > 90) continue;      // (deep inside: an end within the airport)
            let met = 0; for (const o of L.roads) for (const p of o.p) if ((p[0] - e[0]) ** 2 + (p[1] - e[1]) ** 2 < 4) met++;
            if (met > 1) continue;
            ends.push({ x: e[0], z: e[1], w: r.w });
        }
        for (const e of ends) {
            if (L.links.some((l) => (l.a[0] - e.x) ** 2 + (l.a[1] - e.z) ** 2 < 60 * 60)) continue;
            let best = null;
            for (const n of plan.nodes) {
                if (!n || n.edges.length === 0) continue;
                const d2 = (n.x - e.x) ** 2 + (n.z - e.z) ** 2; if (d2 > 700 * 700) continue;
                if (F.dist(n.x, n.z) > -35) continue;
                if (!best || d2 < best.d2) best = { n, d2 };
            }
            if (best) {
                L.links.push({ a: [e.x, e.z], b: [best.n.x, best.n.z], w: Math.max(9, e.w), node: best.n.id });
                // (the link crosses the fence: a gate there too)
                const fd = F.dist(e.x, e.z);
                if (fd > -40) L.gates.push({ x: e.x, z: e.z, w: e.w + 14, r: 60 });
            }
            if (L.links.length >= 4) break;
        }
    }
    // ---- the airport police: by the kerb, and by each gate of a link
    L.police = [];
    if (L.kerb) L.police.push({ x: L.kerb.x + Math.cos(L.kerb.yaw) * 30, z: L.kerb.z - Math.sin(L.kerb.yaw) * 30, yaw: L.kerb.yaw + Math.PI / 2 });
    for (const l of L.links.slice(0, 2)) L.police.push({ x: l.a[0] + 10, z: l.a[1] + 10, yaw: Math.atan2(l.b[0] - l.a[0], l.b[1] - l.a[1]) });
    // ---- general aviation: the open apron farthest from the hub along the longest runway's line, clear of everything
    {
        const r = L.runways.reduce((p, q) => (q.len > p.len ? q : p), L.runways[0]);
        let best = null;
        for (const ap of D.aprons) {
            let sx = 0, sz = 0; for (const p of ap) { sx += p[0]; sz += p[1]; } const x = gx(sx / ap.length), z = gz(sz / ap.length);
            if (inAnyBox(x, z, 30) || onRunway(x, z, 60) || stands.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 90 * 90)) continue;
            const d = (x - L.hub.x) ** 2 + (z - L.hub.z) ** 2;
            if (!best || d > best.d) best = { x, z, d };
        }
        if (!best && r) { const x = r.ax + r.dx * 300 - r.dz * 160, z = r.az + r.dz * 300 + r.dx * 160; best = { x, z }; }
        L.ga = best ? { x: best.x, z: best.z, yaw: r ? Math.atan2(r.dx, r.dz) : 0 } : null;
    }
    return L;
}

// What is airside: inside the fence and not on the landside (the airport's roads and their links, the car parks,
// the terminals' kerbs, 30 m round the garages)
export function isAirside(L, x, z) {
    const F = L.field;
    if (F.dist(x, z) < 4) return false;
    for (const r of L.roads) { const q = polyDist(x, z, r.p); if (q && q.d < r.w / 2 + 14) return false; }
    for (const g of L.garages) for (const b of g.b) if (boxDist(x, z, b) < 30) return false;
    // (the land side of the terminals: within 50 m of a terminal on the side of the nearest airport road)
    return true;
}
export { boxDist, segDist, polyDist };
