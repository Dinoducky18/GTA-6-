// Lay out an original, stylised city as map data (round 30): the four cities of round 30 (Chicago, San Francisco,
// New Orleans, Seattle) are not copies of a real map. Their streets, water, hills, parks and buildings are drawn by
// rule from a short design of each (web/tools/city/designs/<id>.mjs: the shape of the shore, the river, the grid and
// its diagonals, the hills, the kinds of building of each district), so they read as the city without being its map.
//
//   node web/tools/city/synth.mjs --city <id>          writes web/tools/city/cache/<id>/synth.osm (+ dem/ height tiles)
//   node --max-old-space-size=10000 web/tools/city/convert.mjs --city <id> --png /tmp/<id>.png
//
// The output is the same kind of file the fetcher caches (map data in the OpenStreetMap XML form, only the tags the
// converter reads), so the one shared converter makes the game's map file from it exactly as for the other cities:
// nothing in the game or the converter knows the difference. The cache folder is never committed; the design and this
// tool are, and they always make the same file (every choice comes from a seeded hash).
//
// Coordinates in a design are metres in the city's area: x east from its west edge, z south from its north edge (the
// converter's own frame). A design is `export default function (S) { ... }` and calls:
//   S.coast(points)                  the sea's or a big lake's shore, land on the RIGHT walking along it (it must start
//                                    and end outside the area)
//   S.island(poly)                  an island in the sea (its shore clockwise seen from above)
//   S.water(poly, name?)             a river, a lake, a dock (closed polygon)
//   S.river(line, width, name?)      a river along a line: a polygon of that width
//   S.zone(poly, tags)               an area of land: { leisure: 'park' }, { landuse: 'cemetery' } ...
//   S.road(line, { hw, name, bridge: true|false|'any', span })   a street (hw: primary, secondary, tertiary,
//                                    residential); where it crosses water it becomes a bridge when `bridge` allows and
//                                    the water is at most `span` metres across (default 700), else it stops at the shore
//   S.grid({ ... })                  a lattice of streets clipped to a polygon (see below)
//   S.heights(fn)                    ground heights: fn(x, z) in metres above the water (written as height tiles)
//   S.build(fn)                      the buildings: fn(x, z, side) -> a lot rule (see `frontage`) or null
//   S.poi(x, z, tags)                a named place (put into the nearest building)
//   S.tree(x, z)                     a tree of the map
//   S.isWater(x, z), S.inPoly(x, z, poly), S.rnd(a, b), S.W, S.H
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CITY_ID = arg('city', '');
if (!CITY_ID) { console.error('usage: node web/tools/city/synth.mjs --city <id>'); process.exit(1); }
const CITYDEF = (await import(`../../src/data/cities/${CITY_ID}.js`)).default;
const design = (await import(`./designs/${CITY_ID}.mjs`)).default;
const AREA = CITYDEF.area;
const LATM = (AREA.s + AREA.n) / 2 * Math.PI / 180;
const KX = 111412.84 * Math.cos(LATM) - 93.5 * Math.cos(3 * LATM), KZ = 111132.92 - 559.82 * Math.cos(2 * LATM) + 1.175 * Math.cos(4 * LATM);
const W = (AREA.e - AREA.w) * KX, H = (AREA.n - AREA.s) * KZ;
const t0 = Date.now();
const log = (m) => console.log(`[synth ${CITY_ID} ${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);
export const hash = (a, b = 0, c = 0) => { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ------------------------------------------------------------------ geometry
const inPoly = (x, z, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const segX = (a, b, c, d) => {
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    return t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? [t, u] : null;
};
const lineLen = (l) => { let s = 0; for (let k = 1; k < l.length; k++) s += Math.hypot(l[k][0] - l[k - 1][0], l[k][1] - l[k - 1][1]); return s; };
// a line offset sideways by d (positive: to the right walking along it, z south)
const offsetLine = (l, d) => l.map((p, k) => {
    const a = l[Math.max(0, k - 1)], b = l[Math.min(l.length - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - (b[1] - a[1]) / L * d, p[1] + (b[0] - a[0]) / L * d];
});
// a smooth line through points (Catmull-Rom), about every `step` metres
const smooth = (pts, step = 30) => {
    const out = [];
    for (let k = 0; k + 1 < pts.length; k++) {
        const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
        const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
        for (let i = 0; i < n; i++) {
            const t = i / n, t2 = t * t, t3 = t2 * t;
            out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
        }
    }
    out.push(pts[pts.length - 1].slice());
    return out;
};
// a closed polygon: a band of width w along a line
const band = (line, w) => { const a = offsetLine(line, -w / 2), b = offsetLine(line, w / 2); return [...a, ...b.reverse()]; };

// ------------------------------------------------------------------ what a design makes
const coasts = [], islands = [], waters = [], zones = [], roadsIn = [], pois = [], trees = [];
let heightFn = null, buildFn = null;
// the water raster (4 m) for isWater: the sea side of every shore and every water polygon
const WC = 4, WW = Math.ceil(W / WC) + 1, WH = Math.ceil(H / WC) + 1;
let wet = null;
const fillPoly = (poly, set) => {
    let z0 = Infinity, z1 = -Infinity; for (const p of poly) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    for (let j = Math.max(0, Math.floor(z0 / WC)); j <= Math.min(WH - 1, Math.ceil(z1 / WC)); j++) {
        const z = j * WC + WC / 2, xs = [];
        for (let i = 0, k = poly.length - 1; i < poly.length; k = i++) { const [xa, za] = poly[k], [xb, zb] = poly[i]; if ((za > z) !== (zb > z)) xs.push(xa + (z - za) / (zb - za) * (xb - xa)); }
        xs.sort((a, b) => a - b);
        for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil(xs[q] / WC - 0.5)); i <= Math.min(WW - 1, Math.floor(xs[q + 1] / WC - 0.5)); i++) set(j * WW + i);
    }
};
const buildWet = () => {
    // as the converter does it: the shores as barriers, each side of a shore seeded (left of the walk water, right land),
    // the rest flooded from the seeds; then the water polygons; then the islands
    const N = WW * WH, lab = new Uint8Array(N).fill(255), bar = new Uint8Array(N), q = new Int32Array(N);
    let qh = 0, qt = 0;
    const cellOf = (x, z) => { const i = Math.floor(x / WC), j = Math.floor(z / WC); return i < 0 || j < 0 || i >= WW || j >= WH ? -1 : j * WW + i; };
    for (const c of coasts) for (let k = 0; k + 1 < c.length; k++) {
        const [ax, az] = c[k], [bx, bz] = c[k + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1);
        for (let t = 0; t <= n; t++) { const cc = cellOf(ax + (bx - ax) * t / n, az + (bz - az) * t / n); if (cc >= 0) bar[cc] = 1; }
    }
    for (const c of coasts) for (let k = 0; k + 1 < c.length; k++) {
        const [ax, az] = c[k], [bx, bz] = c[k + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.1) continue;
        const lx = (bz - az) / l, lz = -(bx - ax) / l, n = Math.ceil(l / 2);
        for (let t = 0; t <= n; t++) {
            const x = ax + (bx - ax) * t / n, z = az + (bz - az) * t / n;
            for (const [o, v] of [[6, 1], [-6, 0]]) { const cc = cellOf(x + lx * o, z + lz * o); if (cc >= 0 && !bar[cc] && lab[cc] === 255) { lab[cc] = v; q[qt++] = cc; } }
        }
    }
    while (qh < qt) {
        const c = q[qh++], i = c % WW, v = lab[c];
        for (const d of [-1, 1, -WW, WW]) { if ((d === -1 && i === 0) || (d === 1 && i === WW - 1)) continue; const nb = c + d; if (nb < 0 || nb >= N || bar[nb] || lab[nb] !== 255) continue; lab[nb] = v; q[qt++] = nb; }
    }
    // (the barriers themselves, and anything no seed reached: the side most of their neighbours are on; no shore at all: land)
    for (let c = 0; c < N; c++) if (lab[c] === 255) { let w = 0, l = 0; for (const d of [-1, 1, -WW, WW]) { const v = lab[c + d]; if (v === 1) w++; else if (v === 0) l++; } lab[c] = w > l ? 1 : 0; }
    wet = lab;
    for (const w of waters) fillPoly(w.poly, (k) => { wet[k] = 1; });
    for (const p of islands) fillPoly(p, (k) => { wet[k] = 0; });
};
const isWater = (x, z) => { if (!wet) buildWet(); const i = Math.floor(x / WC), j = Math.floor(z / WC); if (i < 0 || j < 0 || i >= WW || j >= WH) return false; return wet[j * WW + i] === 1; };

const SEEDS = [];
for (const d of CITYDEF.districts) { SEEDS.push({ d, x: (d.lon - AREA.w) * KX, z: (AREA.n - d.lat) * KZ }); for (const m of d.more || []) SEEDS.push({ d, x: (m[1] - AREA.w) * KX, z: (AREA.n - m[0]) * KZ }); }
// metres to the nearest water (16 m raster, 8-way chamfer), made when first asked
let shoreD = null;
const DC = 16, DW = Math.ceil(W / DC) + 1, DH = Math.ceil(H / DC) + 1;
const shoreDist = (x, z) => {
    if (!shoreD) {
        shoreD = new Float32Array(DW * DH).fill(1e9);
        for (let j = 0; j < DH; j++) for (let i = 0; i < DW; i++) if (isWater(Math.min(W - 1, i * DC), Math.min(H - 1, j * DC))) shoreD[j * DW + i] = 0;
        const D2 = DC * Math.SQRT2;
        for (let pass = 0; pass < 2; pass++) for (let jj = 0; jj < DH; jj++) for (let ii = 0; ii < DW; ii++) {
            const j = pass ? DH - 1 - jj : jj, i = pass ? DW - 1 - ii : ii, k = j * DW + i, s2 = pass ? -1 : 1;
            let v = shoreD[k];
            const t = (a, b, d) => { if (a >= 0 && b >= 0 && a < DW && b < DH) v = Math.min(v, shoreD[b * DW + a] + d); };
            t(i - s2, j, DC); t(i, j - s2, DC); t(i - s2, j - s2, D2); t(i + s2, j - s2, D2);
            shoreD[k] = v;
        }
    }
    const i = Math.max(0, Math.min(DW - 1, Math.round(x / DC))), j = Math.max(0, Math.min(DH - 1, Math.round(z / DC)));
    return shoreD[j * DW + i];
};
const S = {
    W, H, shoreDist, KX, KZ, hash, smooth, band, offsetLine, inPoly, lineLen,
    rnd: (a, b = 0, c = 0) => hash(a * 7919 + 13, b * 104729 + 7, c),
    ll: (x, z) => ({ lat: AREA.n - z / KZ, lon: AREA.w + x / KX }),
    xz: (lat, lon) => [(lon - AREA.w) * KX, (AREA.n - lat) * KZ],
    coast(points) { coasts.push(points); wet = null; },
    // an island in the sea: its shore walked clockwise seen from above (east along its north side: the land on the right)
    island(poly) { islands.push(poly); wet = null; },
    water(poly, name) { waters.push({ poly, name }); wet = null; },
    river(line, width, name) { const l = smooth(line, 20); waters.push({ poly: band(l, width), name, line: l, width }); wet = null; return l; },
    zone(poly, tags) { zones.push({ poly, tags }); },
    road(line, o = {}) { if (line.length >= 2) roadsIn.push({ line, hw: o.hw || 'residential', name: o.name || '', bridge: o.bridge ?? 'any', span: o.span || 700, keep: !!o.keep }); },
    heights(fn) { heightFn = fn; },
    build(fn) { buildFn = fn; },
    poi(x, z, tags) { pois.push({ x, z, tags }); },
    tree(x, z) { trees.push([x, z]); },
    isWater,
    // the district of the city's module whose seed is nearest (the converter's own rule, without the pieces of land)
    district(x, z) { let b = null, bd = Infinity; for (const s of SEEDS) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; b = s.d; } } return b; },
    districts: CITYDEF.districts,
    landmarks: CITYDEF.landmarks || [],
    // a street kept only where it is inside `inside` and outside every polygon of `exclude` (each piece over 30 m)
    clipRoad(line, o, inside, exclude = []) {
        for (let k = 0; k + 1 < line.length; k++) void k;
        const pieces = []; let cur = [];
        const ok = (x, z) => (!inside || inPoly(x, z, inside)) && !exclude.some((pl) => inPoly(x, z, pl));
        for (let k = 0; k + 1 < line.length; k++) {
            const a = line[k], b = line[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
            for (let i = 0; i < n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; if (ok(p[0], p[1])) cur.push(p); else { if (cur.length) pieces.push(cur); cur = []; } }
        }
        const e = line[line.length - 1]; if (ok(e[0], e[1])) cur.push(e); if (cur.length) pieces.push(cur);
        for (const p of pieces) if (lineLen(p) > 30) S.road(p, o);
    },
    // a lattice of streets: origin (x0, z0), turned by `rot` (radians, clockwise from east seen from above), spacings
    // `dx` (between the streets running north-south in the lattice's frame) and `dz`, over the polygon `inside`.
    // `ns(i)` / `ew(j)`: { hw, name } of the i-th / j-th street, or null for none. Each street is clipped to the polygon.
    grid({ x0, z0, rot = 0, dx, dz, inside, exclude = [], ns, ew, bridge = 'any', span = 700 }) {
        const c = Math.cos(rot), s = Math.sin(rot);
        const toW = (u, v) => [x0 + u * c - v * s, z0 + u * s + v * c];
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (const p of inside) { const u = (p[0] - x0) * c + (p[1] - z0) * s, v = -(p[0] - x0) * s + (p[1] - z0) * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
        const clip = (a, b, o) => {
            // the pieces of the segment a-b inside the polygon
            const ts = [0, 1];
            for (const pl of [inside, ...exclude]) for (let i = 0, k = pl.length - 1; i < pl.length; k = i++) { const r = segX(a, b, pl[k], pl[i]); if (r) ts.push(r[0]); }
            ts.sort((p, q) => p - q);
            for (let q = 0; q + 1 < ts.length; q++) {
                const tm = (ts[q] + ts[q + 1]) / 2;
                const mx = a[0] + (b[0] - a[0]) * tm, mz = a[1] + (b[1] - a[1]) * tm;
                if (ts[q + 1] - ts[q] < 1e-6 || !inPoly(mx, mz, inside) || exclude.some((pl) => inPoly(mx, mz, pl))) continue;
                const p = [a[0] + (b[0] - a[0]) * ts[q], a[1] + (b[1] - a[1]) * ts[q]], r = [a[0] + (b[0] - a[0]) * ts[q + 1], a[1] + (b[1] - a[1]) * ts[q + 1]];
                if (Math.hypot(r[0] - p[0], r[1] - p[1]) > 30) S.road([p, r], { ...o, bridge, span });
            }
        };
        for (let i = Math.ceil(u0 / dx); i <= Math.floor(u1 / dx); i++) { const o = ns(i); if (o) clip(toW(i * dx, v0 - 1), toW(i * dx, v1 + 1), o); }
        for (let j = Math.ceil(v0 / dz); j <= Math.floor(v1 / dz); j++) { const o = ew(j); if (o) clip(toW(u0 - 1, j * dz), toW(u1 + 1, j * dz), o); }
    },
};

design(S);
if (!wet) buildWet();
log(`design: ${coasts.length} shores, ${waters.length} waters, ${zones.length} zones, ${roadsIn.length} street lines, ${pois.length} places`);

// ------------------------------------------------------------------ streets: nodes at every crossing, bridges, shores
const HALF = { primary: 9.5, secondary: 7.5, tertiary: 6.5, residential: 5.2, unclassified: 5.2, living_street: 4 };
// every street densified to points at most 24 m apart
const lines = roadsIn.map((r) => {
    const pts = [];
    for (let k = 0; k + 1 < r.line.length; k++) {
        const a = r.line[k], b = r.line[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 24));
        for (let i = 0; i < n; i++) pts.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
    }
    pts.push(r.line[r.line.length - 1].slice());
    return { ...r, pts, cuts: [] };       // cuts: [segment index, t, key]
});
// crossings (and ends that touch another street within 6 m: a T)
{
    const GS = 80, grid = new Map(), key = (i, j) => i * 100003 + j;
    lines.forEach((r, ri) => { for (let k = 0; k + 1 < r.pts.length; k++) { const a = r.pts[k], b = r.pts[k + 1]; for (let i = Math.floor(Math.min(a[0], b[0]) / GS); i <= Math.floor(Math.max(a[0], b[0]) / GS); i++) for (let j = Math.floor(Math.min(a[1], b[1]) / GS); j <= Math.floor(Math.max(a[1], b[1]) / GS); j++) { const kk = key(i, j); (grid.get(kk) || grid.set(kk, []).get(kk)).push([ri, k]); } } });
    const seen = new Set();
    for (const list of grid.values()) for (let p = 0; p < list.length; p++) for (let q = p + 1; q < list.length; q++) {
        const [ra, ka] = list[p], [rb, kb] = list[q];
        if (ra === rb && Math.abs(ka - kb) <= 1) continue;
        const sk = `${ra},${ka},${rb},${kb}`; if (seen.has(sk)) continue; seen.add(sk);
        const A = lines[ra], B = lines[rb], r = segX(A.pts[ka], A.pts[ka + 1], B.pts[kb], B.pts[kb + 1]);
        if (!r) continue;
        const x = A.pts[ka][0] + (A.pts[ka + 1][0] - A.pts[ka][0]) * r[0], z = A.pts[ka][1] + (A.pts[ka + 1][1] - A.pts[ka][1]) * r[0];
        const k2 = `${Math.round(x * 2)},${Math.round(z * 2)}`;
        A.cuts.push([ka, r[0], x, z]); B.cuts.push([kb, r[1], x, z]);
        void k2;
    }
    // T junctions: a street's end within 6 m of another street's line
    for (const [ri, A] of lines.entries()) for (const end of [0, 1]) {
        const p = end ? A.pts[A.pts.length - 1] : A.pts[0];
        let best = null;
        for (let i = Math.floor((p[0] - 8) / GS); i <= Math.floor((p[0] + 8) / GS); i++) for (let j = Math.floor((p[1] - 8) / GS); j <= Math.floor((p[1] + 8) / GS); j++) for (const [rb, kb] of grid.get(key(i, j)) || []) {
            if (rb === ri) continue;
            const B = lines[rb], a = B.pts[kb], b = B.pts[kb + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
            const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2)), x = a[0] + dx * t, z = a[1] + dz * t, d = Math.hypot(p[0] - x, p[1] - z);
            if (d < 6 && (!best || d < best.d)) best = { d, rb, kb, t, x, z };
        }
        if (!best || best.d < 0.05) continue;
        lines[best.rb].cuts.push([best.kb, best.t, best.x, best.z]);
        if (end) A.pts[A.pts.length - 1] = [best.x, best.z]; else A.pts[0] = [best.x, best.z];
    }
}
// node ids by place (0.5 m)
const nodes = new Map();        // key -> { id, x, z, tags }
let nextId = 1;
const nodeAt = (x, z) => { const k = `${Math.round(x * 2)},${Math.round(z * 2)}`; let n = nodes.get(k); if (!n) { n = { id: nextId++, x, z, tags: null, use: 0 }; nodes.set(k, n); } return n; };
const ways = [];       // { nds: [node], tags }
let bridges = 0, cutShore = 0;
for (const r of lines) {
    // the points of the street in order, the crossings among them
    const seq = [];
    r.pts.forEach((p, k) => { seq.push({ x: p[0], z: p[1], s: k }); for (const c of r.cuts) if (c[0] === k && c[1] > 1e-6 && c[1] < 1 - 1e-6) seq.push({ x: c[2], z: c[3], s: k + c[1], cross: true }); });
    for (const c of r.cuts) if ((c[0] === 0 && c[1] <= 1e-6) || (c[0] === r.pts.length - 2 && c[1] >= 1 - 1e-6)) { const q = c[1] <= 1e-6 ? seq[0] : seq[seq.length - 1]; q.cross = true; }
    seq.sort((a, b) => a.s - b.s);
    const ns = []; for (const q of seq) { const n = nodeAt(q.x, q.z); if (q.cross) n.cross = (n.cross || 0) + 1; if (!ns.length || ns[ns.length - 1] !== n) ns.push(n); }
    // runs over land and over water (a segment is wet when its middle is)
    // (a piece is wet when its middle is, or when its kerb on either side would stand in the water: a street running
    // along a bank stops short of it instead of standing with one pavement in the river)
    const hw0 = (HALF[r.hw] || 5) + 2.5;
    const wetSeg = ns.slice(0, -1).map((a, k) => {
        const b = ns[k + 1], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l * hw0, nz = (b.x - a.x) / l * hw0;
        return isWater(mx, mz) || isWater(mx + nx, mz + nz) || isWater(mx - nx, mz - nz);
    });
    let k = 0;
    const tags = { highway: r.hw }; if (r.name) tags.name = r.name;
    let cur = [ns[0]];
    const flush = () => { if (cur.length >= 2) ways.push({ nds: cur, tags: { ...tags } }); };
    while (k < wetSeg.length) {
        if (!wetSeg[k]) { cur.push(ns[k + 1]); k++; continue; }
        let e = k; while (e < wetSeg.length && wetSeg[e]) e++;
        // water from node k to node e
        let span = 0; for (let q = k; q < e; q++) span += Math.hypot(ns[q + 1].x - ns[q].x, ns[q + 1].z - ns[q].z);
        const ok = r.bridge !== false && span <= r.span && e < wetSeg.length && k > 0;
        if (ok) {
            // the bridge: from the last node on land before it to the first after it (one point more of land each side)
            flush();
            const b0 = Math.max(0, k - 1), b1 = Math.min(ns.length - 1, e + 1);
            const last = cur.length >= 2 ? cur[cur.length - 2] : null; void last;
            // (the land street ends at b0; the deck runs b0..b1; the street goes on from b1)
            if (cur.length >= 2) { ways.pop(); const land = cur.slice(0, cur.indexOf(ns[b0]) + 1); if (land.length >= 2) ways.push({ nds: land, tags: { ...tags } }); }
            ways.push({ nds: ns.slice(b0, b1 + 1), tags: { ...tags, bridge: 'yes', layer: '1' } });
            bridges++;
            cur = [ns[b1]]; k = b1;
        } else {
            flush(); cutShore++;
            cur = [ns[e]]; k = e;
        }
    }
    flush();
}
for (const w of ways) for (const n of w.nds) n.use++;
// traffic signals where two bigger streets cross
{
    const RANKS = { primary: 3, secondary: 2 };
    const big = new Map();
    for (const w of ways) if (RANKS[w.tags.highway]) for (const n of w.nds) { if (!big.has(n)) big.set(n, new Set()); big.get(n).add(w.tags.name || w); }
    let n = 0;
    for (const [nd, c] of big) if (c.size >= 2 && nd.cross && !nd.tags) { nd.tags = { highway: 'traffic_signals' }; n++; }
    log(`streets: ${ways.length} ways, ${bridges} bridges, ${cutShore} stopped at a shore, ${n} signals`);
}

// ------------------------------------------------------------------ buildings
// an occupancy raster (2 m): streets, water, open zones and every building placed so far
const OC = 2, OW = Math.ceil(W / OC), OH = Math.ceil(H / OC);
const occ = new Uint8Array(OW * OH);
const markRect = (cx, cz, ux, uz, hw, hd, v) => {
    const r = Math.hypot(hw, hd);
    for (let j = Math.max(0, Math.floor((cz - r) / OC)); j <= Math.min(OH - 1, Math.floor((cz + r) / OC)); j++) for (let i = Math.max(0, Math.floor((cx - r) / OC)); i <= Math.min(OW - 1, Math.floor((cx + r) / OC)); i++) {
        const x = i * OC + OC / 2 - cx, z = j * OC + OC / 2 - cz, a = x * ux + z * uz, b = -x * uz + z * ux;
        if (Math.abs(a) <= hw && Math.abs(b) <= hd) { if (v === 2) { if (occ[j * OW + i]) return false; } else occ[j * OW + i] = v; }
    }
    return true;
};
for (const w of ways) for (let k = 0; k + 1 < w.nds.length; k++) {
    const a = w.nds[k], b = w.nds[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 0.1) continue;
    markRect((a.x + b.x) / 2, (a.z + b.z) / 2, (b.x - a.x) / L, (b.z - a.z) / L, L / 2 + (HALF[w.tags.highway] || 5), (HALF[w.tags.highway] || 5) + 1.5, 1);
}
for (let j = 0; j < OH; j++) for (let i = 0; i < OW; i++) if (isWater(i * OC + 1, j * OC + 1)) occ[j * OW + i] = 1;
const OPEN = (t) => t.leisure || t.landuse === 'cemetery' || t.natural || t.landuse === 'grass' || t.landuse === 'forest';
for (const z of zones) if (OPEN(z.tags) && !z.tags.builtOk) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of z.poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    // (a scanline fill: a long band along a river has hundreds of corners)
    const poly = z.poly;
    for (let j = Math.max(0, Math.floor(z0 / OC)); j <= Math.min(OH - 1, Math.floor(z1 / OC)); j++) {
        const zz = j * OC + OC / 2, xs = [];
        for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const [xa, za] = poly[b], [xb, zb] = poly[a]; if ((za > zz) !== (zb > zz)) xs.push(xa + (zz - za) / (zb - za) * (xb - xa)); }
        xs.sort((p, q) => p - q);
        for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil(xs[q] / OC - 0.5)); i <= Math.min(OW - 1, Math.floor(xs[q + 1] / OC - 0.5)); i++) occ[j * OW + i] = 1;
    }
    void x0; void x1;
}
// (the landmarks' plots, and a margin round them: the city builds them itself)
for (const l of CITYDEF.landmarks || []) {
    const r = l.clear === true ? 30 : +l.clear || 0; if (!r) continue;
    const [x, z] = S.xz(l.lat, l.lon); markRect(x, z, 1, 0, r, r, 1);
}
const blds = [];      // { poly, tags, cx, cz }
if (buildFn) {
    // walk both sides of every street piece, lot by lot: the design's rule says how wide, deep, tall each lot is
    let tried = 0;
    for (const [wi, w] of ways.entries()) {
        if (w.tags.bridge) continue;
        const half = HALF[w.tags.highway] || 5;
        // (the street as one line: lots run along it whatever its points; a lot takes the direction of the piece at its middle)
        const cum = [0]; for (let k = 1; k < w.nds.length; k++) cum.push(cum[k - 1] + Math.hypot(w.nds[k].x - w.nds[k - 1].x, w.nds[k].z - w.nds[k - 1].z));
        const L = cum[cum.length - 1]; if (L < 6) continue;
        let kk = 0;
        const atT = (t) => { let k = kk; while (k > 0 && cum[k] > t) k--; while (k < cum.length - 2 && cum[k + 1] < t) k++; kk = k; const a = w.nds[k], b = w.nds[k + 1], l = cum[k + 1] - cum[k] || 1, f = (t - cum[k]) / l; return [a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, (b.x - a.x) / l, (b.z - a.z) / l]; };
        for (const side of [-1, 1]) {
            let t = 0, k = 0;
            while (t < L) {
                k++;
                const [mx, mz, ux, uz] = atT(Math.min(L, t + 6));
                const nx = -uz * side, nz = ux * side;      // (side 1: the left of the walk)
                const rule = buildFn(mx + nx * (half + 12), mz + nz * (half + 12), w.tags.highway, hash(wi, side, Math.round(t)));
                if (!rule) { t += 12; continue; }
                const r1 = hash(wi * 31 + k, side + 7, Math.round(t * 3)), r2 = hash(wi + 5, k * 13 + side, Math.round(t * 7));
                const lw = rule.w[0] + (rule.w[1] - rule.w[0]) * r1, ld = rule.d[0] + (rule.d[1] - rule.d[0]) * r2;
                if (t + lw > L + 2) break;
                const [px, pz, vx, vz] = atT(t + lw / 2), qx = -vz * side, qz = vx * side;
                const set = half + (rule.setback ?? 2);
                const cx = px + qx * (set + ld / 2), cz = pz + qz * (set + ld / 2);
                tried++;
                if (cx > 4 && cz > 4 && cx < W - 4 && cz < H - 4 && markRect(cx, cz, vx, vz, lw / 2 + 0.6, ld / 2 + 0.6, 2)) {
                    markRect(cx, cz, vx, vz, lw / 2 + (rule.gap ?? 0.8), ld / 2 + 1, 3);
                    const tags = rule.tags(hash(wi * 7 + k, side, Math.round(t * 11)), cx, cz, lw, ld);
                    if (tags) {
                        const hw2 = lw / 2, hd2 = ld / 2;
                        const poly = [[-hw2, -hd2], [hw2, -hd2], [hw2, hd2], [-hw2, hd2]].map(([p, q]) => [cx + vx * p + qx * q, cz + vz * p + qz * q]);
                        blds.push({ poly, tags, cx, cz });
                    }
                    t += lw + (rule.gap ?? 0.8);
                } else t += Math.min(lw, 8) * 0.5 + 1.5;
            }
        }
    }
    // (a dense district's rule may ask for `infill`: the inside of its blocks, left over by the lots along the streets,
    // is filled with more buildings of the same kind, square to `rot` (radians))
    let infill = 0;
    for (let z = 6; z < H - 6; z += 9) for (let x = 6; x < W - 6; x += 9) {
        const rule = buildFn(x, z, 'infill', hash(Math.round(x), Math.round(z), 5));
        if (!rule || !rule.infill) continue;
        const i = Math.floor(x / OC), j = Math.floor(z / OC); if (occ[j * OW + i]) continue;
        const rot = rule.rot || 0, vx = Math.cos(rot), vz = Math.sin(rot);
        for (let tryN = 0; tryN < 3; tryN++) {
            const r1 = hash(Math.round(x), Math.round(z), 11 + tryN), r2 = hash(Math.round(z), Math.round(x), 17 + tryN), f = 1 - tryN * 0.3;
            const lw = Math.max(8, (rule.w[0] + (rule.w[1] - rule.w[0]) * r1) * f), ld = Math.max(8, (rule.d[0] + (rule.d[1] - rule.d[0]) * r2) * f);
            const cx = x + vx * lw / 2 - vz * ld / 2, cz = z + vz * lw / 2 + vx * ld / 2;
            if (!markRect(cx, cz, vx, vz, lw / 2 + 0.6, ld / 2 + 0.6, 2)) continue;
            markRect(cx, cz, vx, vz, lw / 2 + (rule.gap ?? 0.8) + 0.4, ld / 2 + (rule.gap ?? 0.8) + 0.4, 3);
            const tags = rule.tags(hash(Math.round(cx), Math.round(cz), 23), cx, cz, lw, ld);
            if (tags) { blds.push({ poly: [[-lw / 2, -ld / 2], [lw / 2, -ld / 2], [lw / 2, ld / 2], [-lw / 2, ld / 2]].map(([p, q]) => [cx + vx * p - vz * q, cz + vz * p + vx * q]), tags, cx, cz }); infill++; }
            break;
        }
    }
    log(`buildings: ${blds.length} of ${tried} lots tried (${infill} filling in the blocks)`);
}

// ------------------------------------------------------------------ write the map data
const ll = (x, z) => [AREA.n - z / KZ, AREA.w + x / KX];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const out = [];
const tagLines = (t) => Object.entries(t).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `  <tag k="${esc(k)}" v="${esc(v)}"/>`);
const nodeLine = (id, x, z, tags) => { const [lat, lon] = ll(x, z); const tl = tags ? tagLines(tags) : []; return tl.length ? `<node id="${id}" lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}">\n${tl.join('\n')}\n</node>` : `<node id="${id}" lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}"/>`; };
out.push('<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6" generator="sbs-synth">');
for (const n of nodes.values()) if (n.use) out.push(nodeLine(n.id, n.x, n.z, n.tags));
let wid = 1;
const polyWay = (poly, tags) => {
    const ids = poly.map((p) => { const id = nextId++; out.push(nodeLine(id, p[0], p[1], null)); return id; });
    out.push(`<way id="${wid++}">`, ...ids.map((id) => `  <nd ref="${id}"/>`), `  <nd ref="${ids[0]}"/>`, ...tagLines(tags), '</way>');
};
const lineWay = (pts, tags) => {
    const ids = pts.map((p) => { const id = nextId++; out.push(nodeLine(id, p[0], p[1], null)); return id; });
    out.push(`<way id="${wid++}">`, ...ids.map((id) => `  <nd ref="${id}"/>`), ...tagLines(tags), '</way>');
};
for (const w of ways) out.push(`<way id="${wid++}">`, ...w.nds.map((n) => `  <nd ref="${n.id}"/>`), ...tagLines(w.tags), '</way>');
// (a shore: the converter's coastline has the land on its left; a design walks it with the land on its right)
for (const c of coasts) lineWay(c.slice().reverse(), { natural: 'coastline' });
for (const p of islands) lineWay([...p, p[0]].reverse(), { natural: 'coastline' });
for (const w of waters) polyWay(w.poly, { natural: 'water', name: w.name });
for (const z of zones) polyWay(z.poly, z.tags);
for (const b of blds) polyWay(b.poly, b.tags);
// named places: into the building nearest to the point (its middle), else at the point
{
    const GS = 60, grid = new Map();
    blds.forEach((b, i) => { const k = Math.floor(b.cx / GS) * 100000 + Math.floor(b.cz / GS); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
    const taken = new Set();
    let inB = 0;
    for (const p of pois) {
        let best = -1, bd = p.tags.free ? 0 : 140;
        const ci = Math.floor(p.x / GS), cj = Math.floor(p.z / GS);
        for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) for (const i of grid.get((ci + a) * 100000 + cj + c) || []) { if (taken.has(i)) continue; const d = Math.hypot(blds[i].cx - p.x, blds[i].cz - p.z); if (d < bd) { bd = d; best = i; } }
        const t = { ...p.tags }; delete t.free;
        if (best >= 0) { taken.add(best); inB++; out.push(nodeLine(nextId++, blds[best].cx, blds[best].cz, t)); } else out.push(nodeLine(nextId++, p.x, p.z, t));
    }
    log(`places: ${pois.length} (${inB} in a building)`);
}
for (const [x, z] of trees) out.push(nodeLine(nextId++, x, z, { natural: 'tree' }));
out.push('</osm>', '');
const dir = path.join(HERE, 'cache', CITY_ID);
fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(dir)) if (f.endsWith('.osm')) fs.rmSync(path.join(dir, f));
fs.writeFileSync(path.join(dir, 'synth.osm'), out.join('\n'));
log(`wrote ${path.relative(process.cwd(), path.join(dir, 'synth.osm'))}: ${(fs.statSync(path.join(dir, 'synth.osm')).size / 1048576).toFixed(1)} MB`);

// ------------------------------------------------------------------ height tiles (terrarium, zoom 12), when the design has hills
{
    const dd = path.join(dir, 'dem');
    fs.rmSync(dd, { recursive: true, force: true });
    if (heightFn) {
        fs.mkdirSync(dd, { recursive: true });
        const N = 2 ** 12;
        const tx = (lon) => (lon + 180) / 360 * N, ty = (lat) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N; };
        const crc = (() => { const T = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c; } return (b) => { let c = -1; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }; })();
        const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'latin1'), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
        let n = 0;
        for (let X = Math.floor(tx(AREA.w - 0.01)); X <= Math.floor(tx(AREA.e + 0.01)); X++) for (let Y = Math.floor(ty(AREA.n + 0.01)); Y <= Math.floor(ty(AREA.s - 0.01)); Y++) {
            const rows = Buffer.alloc(256 * (256 * 3 + 1));
            for (let py = 0; py < 256; py++) {
                const fy = Y + (py + 0.5) / 256, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * fy / N))) * 180 / Math.PI;
                rows[py * (256 * 3 + 1)] = 0;
                for (let px = 0; px < 256; px++) {
                    const lon = (X + (px + 0.5) / 256) / N * 360 - 180, x = (lon - AREA.w) * KX, z = (AREA.n - lat) * KZ;
                    const h = Math.max(0, heightFn(Math.max(0, Math.min(W, x)), Math.max(0, Math.min(H, z)))) + 32768;
                    const o = py * (256 * 3 + 1) + 1 + px * 3;
                    rows[o] = Math.floor(h / 256); rows[o + 1] = Math.floor(h) & 255; rows[o + 2] = Math.floor((h - Math.floor(h)) * 256);
                }
            }
            const ih = Buffer.alloc(13); ih.writeUInt32BE(256, 0); ih.writeUInt32BE(256, 4); ih[8] = 8; ih[9] = 2;
            fs.writeFileSync(path.join(dd, `12_${X}_${Y}.png`), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
            n++;
        }
        log(`height tiles: ${n}`);
    }
}
