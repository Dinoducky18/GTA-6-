// (round 23) A city's creeks and rivers as water (docs/ADDING-A-CITY.md section 3.7). Plain JS, no three.js (node.js runs it).
//
// The city's module says which lines (data/cities/creeks/<id>.js, written by web/tools/city/creeks.mjs from the map's own
// named waterways):  creeks: { data: '<id>' }
//   a river   (kind 'river', tens of metres wide) is cut into the ground below the water's level, so the game's own water
//             fills it (boats float on it) and the plan counts it as water (no street or lot is built in it); its valley
//             slopes back to the natural ground over VALLEY m. Where the map's line stops short of the world's edge, it
//             goes on straight to the edge.
//   a creek   (a stream or canal, a few metres wide) keeps its own level: its water stands a little under its banks and
//             runs only downhill; its channel is cut into the ground; ./creekwater.js draws its water. Never under a
//             building of the map (the water goes under there, as in a culvert), and the roads keep their ground: the
//             plan brings the ground back to every road, and the water is not drawn on a road (a low bridge wall each
//             side of the road instead).
//
// What the shared code asks (a line or two each; nothing at all when the city has no creeks):
//   prepareCreeks(WORLD, raw, region)   world/miami/region.js, before the heights are laid: the levels of the lines
//   creekLevel(x, z, h)                 the ground's height h with the channels and the valley cut (region.js)
//   riverAt(x, z)                       metres inside a river's water (> 0) or -1: the plan's water (region.js)
//   creekWet(x, z, m)                   a creek's or a river's water within m metres: no tree, no lot is built there
import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';
import { AREA, toGame } from '../miami/consts.js';
// (not KX, KZ: the bundler exports only the first name of `export const KX = ..., KZ = ...`)
import ATLANTA_CREEKS from '../../data/cities/creeks/atlanta.js';

export const CREEK_DATA = { atlanta: ATLANTA_CREEKS };
const DEF = CITYMAP && CITY_DEF.creeks ? CITY_DEF.creeks : null;
const RAW = DEF ? CREEK_DATA[DEF.data || CITY_DEF.id] || null : null;
export const CREEKS_ON = !!RAW;

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const STEP = 6;             // metres between the samples of a line
const CELL = 48;            // the lookup grid's cell
const BANK = 9;             // a creek's banks slope back to the ground over this many metres
const VALLEY = 450;         // a river's valley: wide enough that the streets can come down to its bridges
const CREEK_DEPTH = 1.1;    // a creek's bed under its water
const RIVER_BED = -4.5;     // a river's bed (its water stands at 0, the game's water level)
const DROP = 0.8;           // a creek's water under the lowest bank met so far

// the lines in the game: { name, river, w, s: [{ x, z, y (water), b (blocked: under a building), u (the map's culvert) }] }
export const CREEK_LINES = [];
let grid = null, gx0 = 0, gz0 = 0, gW = 0, gH = 0, ready = false, gStart = null, gItems = null;
const COARSE = 8;           // samples in a coarse piece of the lookup grid

function resample(P) {
    const out = [];
    for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i], b = P[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(l / STEP));
        for (let k = 0; k < n; k++) out.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n, u: a.u && b.u ? 1 : 0, y: 0, b: 0 });
    }
    const e = P[P.length - 1]; out.push({ x: e.x, z: e.z, u: e.u, y: 0, b: 0 });
    return out;
}
// Lay the lines into the world (once): clipped to it, a river carried on to its edge; their levels from the natural
// ground (raw), and where a building of the map stands over them (region: the map's own data)
export function prepareCreeks(WORLD, raw, region) {
    if (!RAW || ready) return;
    ready = true;
    const X0 = WORLD.x0 + 8, X1 = WORLD.x1 - 8, Z0 = WORLD.z0 + 8, Z1 = WORLD.z1 - 8;
    const inW = (p) => p.x > X0 && p.x < X1 && p.z > Z0 && p.z < Z1;
    for (const L of RAW) {
        const river = L.kind === 'river';
        let P = L.p.map(([a, b, u]) => { const g = toGame(AREA.n - b / 1e5, AREA.w + a / 1e5); return { x: g[0], z: g[1], u }; });
        // a river whose line stops inside the world goes on straight to the world's edge
        if (river) for (const end of [0, 1]) {
            const e = end ? P[P.length - 1] : P[0], f = end ? P[P.length - 2] : P[1];
            if (!inW(e) || !f) continue;
            const dx = e.x - f.x, dz = e.z - f.z, l = Math.hypot(dx, dz) || 1;
            const far = { x: e.x + dx / l * 20000, z: e.z + dz / l * 20000, u: 0 };
            if (end) P.push(far); else P.unshift(far);
        }
        // the pieces inside the world (a line that leaves and comes back is two)
        const pieces = []; let cur = [];
        const S = resample(P);
        for (const s of S) { if (inW(s)) cur.push(s); else if (cur.length) { pieces.push(cur); cur = []; } }
        if (cur.length) pieces.push(cur);
        for (const s of pieces) if (s.length >= 4) CREEK_LINES.push({ name: L.name, river, w: river ? Math.max(L.w, 110) : Math.max(6, Math.min(L.w, 12)), s });
    }
    // the lookup grid over the world: each cell lists the coarse pieces (COARSE samples long) that reach it, in one flat array
    gx0 = WORLD.x0; gz0 = WORLD.z0; gW = Math.ceil((WORLD.x1 - WORLD.x0) / CELL) + 1; gH = Math.ceil((WORLD.z1 - WORLD.z0) / CELL) + 1;
    const lists = new Map();
    CREEK_LINES.forEach((L, li) => {
        const reach = L.w / 2 + (L.river ? VALLEY : BANK) + COARSE * STEP / 2 + 4;
        for (let k = 0; k + 1 < L.s.length; k += COARSE) {
            const a = L.s[k], b = L.s[Math.min(L.s.length - 1, k + COARSE)];
            const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach - gx0) / CELL)), i1 = Math.min(gW - 1, Math.floor((Math.max(a.x, b.x) + reach - gx0) / CELL));
            const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach - gz0) / CELL)), j1 = Math.min(gH - 1, Math.floor((Math.max(a.z, b.z) + reach - gz0) / CELL));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const key = j * gW + i; let c = lists.get(key); if (!c) lists.set(key, c = []); c.push(li * 65536 + k); }
        }
    });
    gStart = new Int32Array(gW * gH + 1); let n = 0;
    for (let q = 0; q < gW * gH; q++) { gStart[q] = n; const c = lists.get(q); if (c) n += c.length; }
    gStart[gW * gH] = n; gItems = new Int32Array(n);
    for (const [q, c] of lists) gItems.set(c, gStart[q]);
    grid = true;
    // under a building of the map: blocked (no channel, no water: the creek goes under)
    const B = region && region.data && region.data.bld;
    if (B) {
        const bg = new Map(), BC = 64;
        for (let i = 0; i < B.n; i++) { const x = region.x0 + B.x[i], z = region.z0 + B.z[i], key = Math.floor(z / BC) * 100000 + Math.floor(x / BC); let c = bg.get(key); if (!c) bg.set(key, c = []); c.push(i); }
        for (const L of CREEK_LINES) {
            if (L.river) continue;
            const m = L.w / 2 + BANK * 0.5;
            for (const s of L.s) {
                const ci = Math.floor(s.x / BC), cj = Math.floor(s.z / BC);
                for (let dj = -1; dj <= 1 && !s.b; dj++) for (let di = -1; di <= 1 && !s.b; di++) {
                    const c = bg.get((cj + dj) * 100000 + ci + di); if (!c) continue;
                    for (const i of c) {
                        const dx = s.x - region.x0 - B.x[i], dz = s.z - region.z0 - B.z[i], co = Math.cos(B.rot[i]), sn = Math.sin(B.rot[i]);
                        const u = dx * co + dz * sn, v = -dx * sn + dz * co;
                        if (Math.abs(u) < B.w[i] / 2 + m && Math.abs(v) < B.d[i] / 2 + m) { s.b = 1; break; }
                    }
                }
            }
        }
    }
    // levels: a river's water is at 0; a creek's runs downhill from the ground along it (the map draws a waterway in the
    // direction it flows), and comes down to a river it meets
    for (const L of CREEK_LINES) {
        if (L.river) { for (const s of L.s) s.y = 0; continue; }
        let low = 1e9;
        for (const s of L.s) {
            // (the lowest of the ground on the line and a little to either side: the valley's floor)
            let h = raw(s.x, s.z); for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) h = Math.min(h, raw(s.x + a, s.z + b));
            low = Math.min(low, h);
            s.y = low - DROP;
        }
    }
    for (const L of CREEK_LINES) {
        if (L.river) continue;
        // (within 260 m of a river the creek comes down to the river's level)
        for (const s of L.s) { const r = nearest(s.x, s.z, true, 260); if (r && s.y > 0) s.y *= sstep(r.d0, 260, r.d); }
    }
}
// the nearest piece of water to a point: { d (from the line), d0 (its half width), L, s (the sample before), t }
const _r = { d: 0, d0: 0, L: null, k: 0, t: 0, y: 0 };
function nearest(x, z, riverOnly = false, maxD = 1e9) {
    if (!grid) return null;
    const ci = Math.floor((x - gx0) / CELL), cj = Math.floor((z - gz0) / CELL);
    if (ci < 0 || cj < 0 || ci >= gW || cj >= gH) return null;
    const q = cj * gW + ci, i0 = gStart[q], i1 = gStart[q + 1];
    if (i0 === i1) return null;
    // the coarse pieces first (their chords), then the samples of those within a few metres of the best chord
    let cbest = 1e9;
    for (let q2 = i0; q2 < i1; q2++) {
        const it = gItems[q2], L = CREEK_LINES[it >> 16]; if (riverOnly && !L.river) continue;
        const k = it & 65535, a = L.s[k], b = L.s[Math.min(L.s.length - 1, k + COARSE)];
        const d = segD(x, z, a, b) - L.w / 2; if (d < cbest) cbest = d;
    }
    if (cbest > maxD + 12) return null;
    let best = maxD, bL = null, bk = 0, bt = 0;
    for (let q2 = i0; q2 < i1; q2++) {
        const it = gItems[q2], L = CREEK_LINES[it >> 16]; if (riverOnly && !L.river) continue;
        const k0 = it & 65535, kE = Math.min(L.s.length - 1, k0 + COARSE);
        if (segD(x, z, L.s[k0], L.s[kE]) - L.w / 2 > cbest + 12) continue;
        for (let k = k0; k < kE; k++) {
            const a = L.s[k], b = L.s[k + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
            let t = l2 > 0 ? ((x - a.x) * dx + (z - a.z) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const ex = a.x + dx * t - x, ez = a.z + dz * t - z, d = Math.sqrt(ex * ex + ez * ez) - L.w / 2;
            if (d < best) { best = d; bL = L; bk = k; bt = t; }
        }
    }
    if (!bL) return null;
    _r.d = best + bL.w / 2; _r.d0 = bL.w / 2; _r.L = bL; _r.k = bk; _r.t = bt;
    const a = bL.s[bk], b = bL.s[bk + 1]; _r.y = a.y + (b.y - a.y) * bt; _r.b = a.b || b.b;
    return _r;
}
const segD = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz; let t = l2 > 0 ? ((x - a.x) * dx + (z - a.z) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = a.x + dx * t - x, ez = a.z + dz * t - z; return Math.sqrt(ex * ex + ez * ez); };
export function creekNearest(x, z, maxD = 60) { return nearest(x, z, false, maxD); }
// the ground with the channels and the river's valley cut into it (never raised)
export function creekLevel(x, z, h) {
    const r = nearest(x, z, false, VALLEY + 4); if (!r) return h;
    const L = r.L;
    if (L.river) {
        // the bed (deepest in the middle), then the valley's slope back to the ground: the water spreads a little past d0
        if (r.d <= r.d0) return Math.min(h, RIVER_BED + (-0.8 - RIVER_BED) * sstep(r.d0 * 0.4, r.d0, r.d));
        // (a low bank a few metres high at the water's edge, so the shore is a riverbank and not a beach)
        return Math.min(h, Math.max(-0.8 + (h + 0.8) * sstep(r.d0, r.d0 + VALLEY, r.d), -0.8 + 3.2 * sstep(r.d0 + 5, r.d0 + 18, r.d)));
    }
    if (r.b || r.d > r.d0 + BANK) return h;
    const bed = r.y - CREEK_DEPTH;
    return Math.min(h, bed + (h - bed) * sstep(r.d0 * 0.6, r.d0 + BANK, r.d));
}
// how far inside a river's water a point is (> 0), else -1
export function riverAt(x, z) { const r = nearest(x, z, true, 40); return r && r.d < r.d0 + 20 ? r.d0 + 20 - r.d : -1; }
// a creek's or river's water within m metres of the point
export function creekWet(x, z, m = 1.5) { const r = nearest(x, z, false, m + 1); return !!(r && r.d < r.d0 + m && !r.b); }
export const CREEK_CONST = { BANK, VALLEY, CREEK_DEPTH, STEP };

// Where a road crosses a creek (once, with the plan's roads laid): the samples of the line on a road get `r` (no water is
// drawn there: the road keeps its ground, as over a culvert); a bridge's deck does not count (the water runs on under it). Returns the crossings: { x, z, e (the road), L, k } - one a run of samples on a road.
let crossings = null;
export function creekCrossings(plan, ROAD_BY_ID, ANY) {
    if (crossings || !CREEKS_ON) return crossings || [];
    crossings = [];
    for (const L of CREEK_LINES) {
        if (L.river) continue;
        let run = null;
        for (let k = 0; k < L.s.length; k++) {
            const s = L.s[k];
            const nr = plan.nearestRoad(s.x, s.z, 30, ANY);
            let on = false;
            if (nr) {
                const cls = ROAD_BY_ID[nr.edge.cls], half = (nr.edge.fw ? 6.5 : cls.width / 2 + cls.walk) + L.w / 2 + 7;      // (and the ground the plan brings to the road beside it)
                // (a bridge's deck of the map passes over: the water runs on under it)
                if (nr.dist < half && !(nr.edge.span || nr.edge.bridge)) on = true;
            }
            s.r = on ? 1 : 0;
            if (on) { if (!run) run = { k0: k, e: nr.edge }; }
            else if (run) { const km = (run.k0 + k - 1) >> 1; crossings.push({ x: L.s[km].x, z: L.s[km].z, e: run.e, L, k: km }); run = null; }
        }
    }
    return crossings;
}

// After the plan has brought the ground to its roads: under every road that crosses a creek (no bridge's deck), the ground
// is the road's again across the channel (the road's own ground, 6 cm under its surface, as world/plan.js carveRoads lays
// it), so no road has a dip where its creek runs under it. hm: the height map, its lattice WORLD (cell, x0, z0, nx).
export function fillCreekRoads(plan, WORLD, NX, NZ, ROAD_BY_ID, ANY) {
    if (!CREEKS_ON) return 0;
    const hm = plan.hm, C = WORLD.cell, seen = new Set();
    let n = 0;
    for (const L of CREEK_LINES) {
        if (L.river) continue;
        for (let k = 0; k < L.s.length; k += 2) {
            const s = L.s[k], nr = plan.nearestRoad(s.x, s.z, 40, ANY);
            if (!nr || nr.edge.span || nr.edge.bridge || nr.edge.tube) continue;
            const e = nr.edge, cls = ROAD_BY_ID[e.cls], half = (e.fw ? 6.5 : cls.width / 2 + cls.walk) + 0.5;
            if (nr.dist > half + L.w / 2 + BANK) continue;
            const A = plan.nodes[e.a], B = plan.nodes[e.b], dx = B.x - A.x, dz = B.z - A.z, l2 = dx * dx + dz * dz || 1;
            const R = L.w / 2 + BANK + half + 4;
            const i0 = Math.max(0, Math.floor((s.x - R - WORLD.x0) / C)), i1 = Math.min(NX - 1, Math.ceil((s.x + R - WORLD.x0) / C));
            const j0 = Math.max(0, Math.floor((s.z - R - WORLD.z0) / C)), j1 = Math.min(NZ - 1, Math.ceil((s.z + R - WORLD.z0) / C));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const key = j * NX + i; if (seen.has(key)) continue;
                const x = WORLD.x0 + i * C, z = WORLD.z0 + j * C;
                let t = ((x - A.x) * dx + (z - A.z) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
                const d = Math.hypot(A.x + dx * t - x, A.z + dz * t - z);
                if (d > half) continue;
                const y = plan.edgeHeight(e, t) - 0.06;
                if (hm[key] < y) { hm[key] = y; n++; }
                seen.add(key);
            }
        }
    }
    return n;
}
