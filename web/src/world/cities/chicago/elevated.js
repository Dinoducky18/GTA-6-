// THE ELEVATED LOOP (round 30): Chicago's steel railway on columns over the streets. The hook (data/cities/chicago.js
// `chi_loop`) gives the loop's four corners (`path`, on the centre lines of four streets round the towers) and the two
// ends of the line that runs west from it (`west`). Everything else is found by rule along those lines:
//   - the deck: a dark steel trough on deep plate girders, two tracks of ties and rails, 7.4 m clear over the street
//     (more where the street climbs onto a river bridge: the deck rises with it, never steeper than 6 %)
//   - the columns: a pair of riveted steel posts with a cross beam every 24 m, at the kerb on each side of the street,
//     left out where a cross street or the river is under them
//   - the stations: side platforms with canopies, railings, a name board and a stair down to each pavement, in the
//     middle of a block (between two cross streets) at set fractions of each run
// The loop's outer track and its stations are left in CHI_SITES (sites.js) for the train of runtime.js.
// Built with the shared primitives only (plain boxes, drums, lettering, lights).
import { tools } from './kit.js';
import { toGame } from '../../miami/consts.js';
import { ANY_ROAD, ROAD_BY_ID } from '../../plan.js';
import { CHI_SITES } from './sites.js';

const STEEL = 0x3e4c47, DARK = 0x262c2b, TIE = 0x4a3c32, RAIL = 0x9ea2a6, PLAT = 0xa8a49a, ROOF = 0x56685f, SIGNBOARD = 0x1c2c48;
const CLEAR = 7.4;          // from the road to the deck's underside
const STEP = 24;            // between two pairs of columns
const GRADE = 0.06;         // the steepest the deck may climb
const TRACK = 1.7;          // each track's middle from the deck's middle

// One straight run of the railway, from a to b (game metres): its frame, its samples (ground, road height, road half
// width, the street's name), the deck's underside at each sample, and the crossings (where a street crosses under it).
function survey(G, a, b) {
    const plan = G.plan, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const n = Math.max(1, Math.ceil(L / STEP)), step = L / n, S = [];
    // (is this road the one the railway runs along: near the line and parallel to it)
    const along = (nr) => { if (!nr) return false; const A = plan.nodes[nr.edge.a], B = plan.nodes[nr.edge.b], el = Math.hypot(B.x - A.x, B.z - A.z) || 1; return Math.abs(((B.x - A.x) * ux + (B.z - A.z) * uz) / el) > 0.85; };
    for (let i = 0; i <= n; i++) {
        const x = a[0] + ux * step * i, z = a[1] + uz * step * i, g = G.H(x, z);
        const nr = plan.nearestRoad(x, z, 24, ANY_ROAD), ok = nr && nr.dist < 6 && along(nr);
        let ry = g;
        if (ok && plan.edgeHeight) { const h = plan.edgeHeight(nr.edge, nr.t); if (Number.isFinite(h)) ry = Math.max(g, h); }
        const cls = ok ? nr.edge.cls : 1;
        S.push({ x, z, g, lz: step * i, y: Math.max(g, ry, 0) + CLEAR, hw: ROAD_BY_ID[cls].width / 2, walk: ROAD_BY_ID[cls].walk, name: ok ? nr.edge.name || '' : '' });
    }
    // (no steeper than GRADE: the deck is raised where it would climb or fall faster, from both ends)
    for (let i = 1; i < S.length; i++) S[i].y = Math.max(S[i].y, S[i - 1].y - GRADE * step);
    for (let i = S.length - 2; i >= 0; i--) S[i].y = Math.max(S[i].y, S[i + 1].y - GRADE * step);
    // the crossings: every 4 m along the pavement's line, is there a street across it (not the railway's own street)
    const cross = [];
    for (let lz = 0; lz <= L; lz += 4) {
        const k = Math.min(S.length - 1, Math.round(lz / step)), off = S[k].hw + 1.5;
        let hit = null;
        for (const side of [-1, 1]) {
            const x = a[0] + ux * lz + uz * off * side, z = a[1] + uz * lz - ux * off * side;
            const nr = plan.nearestRoad(x, z, 20, ANY_ROAD);
            if (nr && !along(nr) && nr.dist < ROAD_BY_ID[nr.edge.cls].width / 2 + ROAD_BY_ID[nr.edge.cls].walk + 0.5) hit = nr.edge.name || '';
        }
        if (hit !== null) cross.push({ lz, name: hit });
    }
    const T = tools({ G, x: a[0], z: a[1], y: G.H(a[0], a[1]), yaw: Math.atan2(ux, uz) });
    return { T, a, b, L, ux, uz, step, S, cross, along };
}

// a station is named after the street it stands over and the cross street at the end of its block ("Lake / Wells")
const bare = (n) => (n || '').replace(/ (Street|Avenue|Drive)$/, '');
const stationName = (cross, street) => (bare(cross) && bare(street) && bare(cross) !== bare(street) ? `${bare(street)} / ${bare(cross)}` : bare(street) || bare(cross) || 'Loop');

// the deck's underside at a distance lz along a run
const deckAt = (R, lz) => { const f = Math.max(0, Math.min(R.S.length - 1, lz / R.step)), i = Math.min(R.S.length - 2, Math.floor(f)), t = f - i; return R.S[i].y + (R.S[i + 1].y - R.S[i].y) * t; };

// the deck, the girders, the tracks and the columns of a run
function buildRun(G, R) {
    const { T, S, step } = R, plan = G.plan;
    for (let i = 0; i + 1 < S.length; i++) {
        // (a piece of 24 m, cut shorter where the deck climbs, so no step between two pieces is more than 30 cm)
        const dy = S[i + 1].y - S[i].y, k = Math.max(1, Math.ceil(Math.abs(dy) / 0.3)), len = step / k;
        for (let q = 0; q < k; q++) {
            const lz = S[i].lz + len * (q + 0.5), y = S[i].y + dy * (q + 0.5) / k;
            T.pbox(0, y, lz, 7.6, 0.7, len + 0.04, DARK);
            for (const e of [-1, 1]) {
                T.pbox(e * 3.65, y - 0.9, lz, 0.45, 2.5, len + 0.04, STEEL);
                T.pbox(e * TRACK, y + 0.7, lz, 2.5, 0.18, len + 0.04, TIE);
                for (const r of [-0.72, 0.72]) T.pbox(e * TRACK + r, y + 0.88, lz, 0.14, 0.15, len + 0.04, RAIL);
            }
        }
    }
    // the columns: a pair at the kerbs and a beam across, where both stand on dry land clear of a cross street
    for (const s of S) {
        const off = s.hw + 0.55, put = [];
        for (const e of [-1, 1]) {
            const [x, z] = T.at(e * off, s.lz);
            if (plan.heightAt(x, z) < 0.3) continue;
            const nr = plan.nearestRoad(x, z, 20, ANY_ROAD);
            if (nr && !R.along(nr) && nr.dist < ROAD_BY_ID[nr.edge.cls].width / 2 + 1.2) continue;
            put.push(e);
        }
        if (put.length < 2) continue;
        for (const e of put) { const [x, z] = T.at(e * off, s.lz), g = G.H(x, z); T.pbox(e * off, g - 0.3, s.lz, 0.9, s.y - g + 0.3, 0.9, STEEL, { collide: true }); T.pbox(e * off, g - 0.3, s.lz, 1.3, 0.9, 1.3, DARK); }
        T.pbox(0, s.y - 1.1, s.lz, off * 2 + 0.9, 1.1, 0.9, STEEL);
    }
}

// a station in the middle of the block nearest the fraction f of a run: its platforms, canopies, stairs and name
function station(G, R, f, list) {
    const { T, L, cross } = R;
    // the gaps between the crossings; the one that holds f * L, or the nearest
    const edges = [{ lz: 0, name: '' }, ...cross, { lz: L, name: '' }], want = f * L;
    let best = null, bd = 1e9;
    for (let k = 0; k + 1 < edges.length; k++) {
        const g0 = edges[k].lz, g1 = edges[k + 1].lz; if (g1 - g0 < 64) continue;
        const mid = (g0 + g1) / 2, d = Math.abs(mid - want);
        if (d < bd) { bd = d; best = [g0, g1, edges[k].name || edges[k + 1].name]; }
    }
    if (!best) return null;
    const lz = (best[0] + best[1]) / 2, PL = Math.min(64, best[1] - best[0] - 34), y = deckAt(R, lz), top = y + 1.25;
    const s = R.S[Math.round(lz / R.step)], hw = s.hw, walk = s.walk;
    for (const e of [-1, 1]) {
        // the platform, its edge strip, its railing, its canopy on posts
        T.pbox(e * 5.5, y - 0.3, lz, 3.4, top - y + 0.3, PL, PLAT, { collide: true });
        T.pbox(e * 4.05, top, lz, 0.5, 0.03, PL, 0xd8c830);
        T.pbox(e * 7.15, top, lz, 0.12, 1.1, PL, STEEL);
        const np = Math.max(1, Math.floor(PL / 12));
        for (let k = 0; k <= np; k++) T.cyl(e * 6.4, top, lz - PL / 2 + 2 + k * (PL - 4) / np, 0.12, 3.3, STEEL, { kind: 3 });
        T.pbox(e * 5.9, top + 3.3, lz, 4.2, 0.25, PL - 6, ROOF);
        for (let k = -1; k <= 1; k++) T.light(e * 5.4, top + 3.0, lz + k * PL / 3, 'lamp', { gy: top });
        // the name board on the canopy's edge, to the street
        const name = stationName(best[2], s.name).toUpperCase();
        T.pbox(e * 7.9, top + 2.3, lz, 0.12, 1.1, 9.5, SIGNBOARD);
        T.text(name, e * 7.98, top + 2.85, lz, 0.7, e > 0 ? 1 : 3, 1, 9);
        // the stair down to the pavement at the platform's far end: a landing over the kerb, then steps along it
        if (walk >= 1.7) {
            const sx = e * (hw + Math.min(2.1, walk * 0.6)), sw = Math.min(2.0, walk * 0.9), end = lz + PL / 2 - 3;
            T.pbox((e * 7.3 + sx) / 2, top - 0.25, end, Math.abs(sx - e * 7.3) + sw, 0.25, 3, PLAT, { collide: true });
            const [gx, gz] = T.at(sx, end), g = G.H(gx, gz), n = Math.max(1, Math.ceil((top - g) / 0.3)), rise = (top - g) / n;
            for (let k = 1; k <= n; k++) T.pbox(sx, g - 0.2, end + 1.5 + k * 0.48 - 0.24, sw, rise * (n - k) + 0.2 + rise * 0.0001, 0.48, PLAT, { collide: true });
        }
    }
    const [x, z] = T.at(0, lz), yaw = Math.atan2(R.ux, R.uz);
    const rec = { x, z, y: top, yaw, name: `${stationName(best[2], s.name)} station`, lz };
    list.push(rec);
    return rec;
}

export function elevated(ctx) {
    const G = ctx.G, def = ctx.def;
    const corners = def.path.map(([la, lo]) => toGame(la, lo));
    const runs = [];
    for (let k = 0; k < corners.length; k++) runs.push(survey(G, corners[k], corners[(k + 1) % corners.length]));
    runs.forEach((R) => buildRun(G, R));
    // the corners: a square of deck where two runs meet, at the higher of their two ends
    for (let k = 0; k < corners.length; k++) {
        const A = runs[(k + corners.length - 1) % corners.length], B = runs[k], y = Math.max(A.S[A.S.length - 1].y, B.S[0].y);
        const T = tools({ G, x: corners[k][0], z: corners[k][1], y, yaw: 0 });
        T.pbox(0, y, 0, 7.6, 0.7, 7.6, DARK);
        for (const e of [-1, 1]) { T.pbox(e * 3.65, y - 0.9, 0, 0.45, 2.5, 7.6, STEEL); T.pbox(0, y - 0.9, e * 3.65, 7.6, 2.5, 0.45, STEEL); }
    }
    // the stations: two on each side of the loop
    const stations = CHI_SITES.STATIONS;
    stations.length = 0;
    const loopStops = [];
    let acc = 0;
    for (const R of runs) {
        for (const f of [0.3, 0.72]) { const s = station(G, R, f, stations); if (s) loopStops.push(acc + s.lz); }
        acc += R.L;
    }
    // the line out west, with three stations
    if (def.west) {
        const [a, b] = def.west.map(([la, lo]) => toGame(la, lo));
        const R = survey(G, a, b);
        buildRun(G, R);
        for (const f of [0.22, 0.52, 0.82]) station(G, R, f, stations);
    }
    // the loop's outer track for the train (clockwise seen from above: the left of each run as it is walked, +x of
    // its frame), at the rails' top
    // (and the pavement on the inside of the loop under it, for the race on foot: game/citygames/chicago/dash.js; `d` is
    // the distance along the loop's middle)
    const pts = [], walk = [];
    let d0 = 0;
    for (const R of runs) {
        for (let i = 0; i + 1 < R.S.length; i++) {
            const s = R.S[i], [x, z] = R.T.at(TRACK, s.lz), [wx, wz] = R.T.at(-(s.hw + Math.max(1, s.walk * 0.5)), s.lz);
            pts.push({ x, y: s.y + 0.98, z });
            if (i > 0) walk.push({ x: wx, z: wz, d: d0 + s.lz });
        }
        d0 += R.L;
    }
    let len = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; len += Math.hypot(q.x - p.x, q.z - p.z); }
    CHI_SITES.LOOP = { pts, stops: loopStops.sort((p, q) => p - q), len, walk, mid: d0 };
    if (runs.some((R) => R.cross.length < 2)) throw new Error('no streets found under the loop');
}
