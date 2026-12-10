// Round 26 (Mini, Modern look): surface textures painted in the browser at the first start, so that the Mini edition
// draws the game's photographic pipeline (world/pbr/) without carrying a single texture file. Every texture set the
// Light edition carries as a photograph (asphalt, worn tar, pavement slabs, cobbles and pavers, five kinds of brick,
// plaster, stucco, concrete, cladding, corrugated iron, painted metal, containers, rust, planks, roof tiles, gravel
// roofing, grass, dry grass, forest floor, leaves, sand, gravel, dirt, desert, rock, bark and nine floors) is painted
// here by rule: a colour map, a normal map (the surface's relief: mortar joints, slab joints, grain, pebbles) and an
// occlusion + roughness map (dark in the crevices; shiny where it is smooth). Same sizes and layout as the Light
// edition's files, so assets/textures.js buildSurfaces() reads them as it reads the photographs.
//
// Cache: the encoded pictures (WebP, about 3 MB in all) are kept in IndexedDB ("sbs-proctex", keyed by the painter's
// version and the sizes): a later start reads them back in well under a second instead of painting them again. A
// browser that refuses IndexedDB (a private window) paints them at every start; nothing else changes.
//
// Original work: no picture of any game or photograph is copied; every pattern is made from noise and simple rules.
// Used by world/pbr/pbr.js (procApply) in the Mini edition with the Modern look and no Look pack installed.

import { setAssetOverlay } from './store.js';

export const PROC_VERSION = 3;
const DB = 'sbs-proctex', STORE = 'sets';
export const PT = { on: false, sets: 0, cached: false, ms: 0, paintMs: 0, encodeMs: 0, bytes: 0, problem: '' };
if (typeof window !== 'undefined') window.__NH_PROCTEX = PT;

// The sets: use (what the game's materials ask for), id, painter, tile (metres per repeat), gray (tinted by the
// building's own colour), rough (base roughness), hero (drawn at the larger size: the most-seen surfaces), and the
// painter's colours. Uses and tiles follow the Light edition's index (web/assets/small/index.json).
const SETS = [
    ['asphalt', 'p_asphalt', 'asphalt', 4, false, 0.83, 1, { c: [0.135, 0.12, 0.112], spk: 0.10 }],
    ['asphaltOld', 'p_asphalt_old', 'asphalt', 3.5, false, 0.77, 1, { c: [0.33, 0.325, 0.31], spk: 0.14, crack: 1 }],
    ['pavement', 'p_pavement', 'slabs', 3, false, 0.86, 1, { c: [0.50, 0.46, 0.41], n: 2, j: 0.06 }],
    ['cobble', 'p_cobble', 'cobble', 2.4, false, 0.58, 1, { c: [0.56, 0.535, 0.49], n: 9 }],
    ['pavers', 'p_pavers', 'slabs', 2.4, false, 0.69, 0, { c: [0.49, 0.40, 0.32], n: 6, j: 0.05, var: 0.12 }],
    ['paving', 'p_paving', 'herring', 1.8, false, 0.84, 0, { c: [0.35, 0.30, 0.25] }],
    ['plazaStone', 'p_plaza', 'slabs', 2.4, false, 0.86, 0, { c: [0.50, 0.42, 0.34], n: 3, j: 0.04, rect: 1 }],
    ['concreteFloor', 'p_concrete_floor', 'concrete', 4, false, 0.54, 0, { c: [0.34, 0.34, 0.33], stain: 0.5 }],
    ['brick', 'p_brick', 'brick', 2.2, false, 0.92, 1, { c: [0.56, 0.36, 0.28], m: [0.62, 0.60, 0.56], rows: 16 }],
    ['brickOld', 'p_brick_old', 'brick', 2.2, false, 0.91, 0, { c: [0.40, 0.27, 0.22], m: [0.45, 0.43, 0.40], rows: 16, wear: 0.5 }],
    ['brickBrown', 'p_brick_brown', 'brick', 2.2, false, 0.69, 0, { c: [0.70, 0.55, 0.40], m: [0.75, 0.72, 0.66], rows: 14 }],
    ['brickYellow', 'p_brick_yellow', 'brick', 2, false, 0.84, 0, { c: [0.66, 0.55, 0.42], m: [0.70, 0.68, 0.62], rows: 14 }],
    ['brickPainted', 'p_brick_painted', 'brick', 2.2, true, 0.93, 0, { c: [0.52, 0.52, 0.52], m: [0.46, 0.46, 0.46], rows: 16, flat: 0.6 }],
    ['plaster', 'p_plaster', 'plaster', 3, true, 0.93, 0, { amp: 0.06 }],
    ['stucco', 'p_stucco', 'plaster', 2.4, true, 0.89, 0, { amp: 0.05, bump: 1.6 }],
    ['concrete', 'p_concrete', 'concrete', 3.2, true, 0.74, 0, { c: [0.5, 0.5, 0.5], stain: 0.7, forms: 1 }],
    ['cladding', 'p_cladding', 'tiles', 2.4, true, 0.93, 0, { c: [0.5, 0.5, 0.5], nx: 4, ny: 8, j: 0.03 }],
    ['corrugated', 'p_corrugated', 'corrugated', 2, true, 0.52, 0, { waves: 14 }],
    ['metal', 'p_metal', 'plate', 2, true, 0.29, 0, { n: 2 }],
    ['container', 'p_container', 'corrugated', 2.6, true, 0.67, 0, { waves: 9, square: 1 }],
    ['rust', 'p_rust', 'rust', 2, false, 0.42, 0, { c: [0.62, 0.40, 0.22] }],
    ['wood', 'p_wood', 'planks', 2.4, true, 0.65, 0, { n: 6, gap: 0.03 }],
    ['siding', 'p_siding', 'planks', 2.4, true, 0.53, 0, { n: 10, gap: 0.015, lap: 1 }],
    ['rooftile', 'p_rooftile', 'rooftile', 2.2, true, 0.92, 0, { rows: 10, cols: 8 }],
    ['slate', 'p_slate', 'rooftile', 2.2, true, 0.52, 0, { rows: 12, cols: 6, flat: 1 }],
    ['roofOld', 'p_roof_old', 'rooftile', 2.2, true, 0.75, 0, { rows: 9, cols: 7, wear: 1 }],
    ['roofing', 'p_roofing', 'gravel', 3, false, 0.86, 0, { c: [0.25, 0.235, 0.215], size: 0.6, cn: 0.25 }],
    ['grass', 'p_grass', 'grass', 2.6, false, 0.55, 1, { c: [0.25, 0.36, 0.15], c2: [0.36, 0.40, 0.18] }],
    ['dryGrass', 'p_dry_grass', 'grass', 3, false, 0.94, 0, { c: [0.33, 0.27, 0.12], c2: [0.42, 0.36, 0.18], soil: 0.35 }],
    ['forest', 'p_forest', 'litter', 3, false, 0.94, 0, { c: [0.40, 0.33, 0.22], c2: [0.30, 0.34, 0.18] }],
    ['forestLeaves', 'p_leaves', 'litter', 3, false, 0.93, 0, { c: [0.52, 0.38, 0.20], c2: [0.40, 0.25, 0.12], leaves: 1 }],
    ['sand', 'p_sand', 'sand', 2.5, false, 0.99, 1, { c: [0.66, 0.59, 0.44] }],
    ['gravel', 'p_gravel', 'gravel', 2.5, false, 0.47, 0, { c: [0.62, 0.60, 0.56], size: 1, cn: 0.18 }],
    ['dirt', 'p_dirt', 'dirt', 3, false, 0.53, 0, { c: [0.45, 0.35, 0.24] }],
    ['desert', 'p_desert', 'dirt', 3.5, false, 0.81, 0, { c: [0.58, 0.45, 0.31], rocks: 1 }],
    ['rock', 'p_rock', 'rock', 5, false, 0.84, 0, { c: [0.40, 0.31, 0.24] }],
    ['bark', 'p_bark', 'bark', 1.4, true, 0.90, 0, {}],
    ['floorWood', 'p_floor_wood', 'planks', 2.4, false, 0.38, 0, { n: 8, gap: 0.008, c: [0.60, 0.48, 0.36], stagger: 1 }],
    ['floorParquet', 'p_parquet', 'herring', 2, false, 0.15, 0, { c: [0.56, 0.42, 0.29], wood: 1 }],
    ['floorTiles', 'p_floor_tiles', 'tiles', 2.4, false, 0.51, 0, { c: [0.48, 0.44, 0.42], nx: 6, ny: 6, j: 0.035, check: 1 }],
    ['floorMarble', 'p_marble', 'marble', 3, false, 0.45, 0, { c: [0.70, 0.62, 0.50] }],
    ['floorRubber', 'p_rubber', 'tiles', 2, false, 0.75, 0, { c: [0.13, 0.13, 0.145], nx: 4, ny: 4, j: 0.02, studs: 1 }],
    ['carpet', 'p_carpet', 'plaster', 2, true, 0.81, 0, { amp: 0.05, fine: 1 }],
    ['wallPaint', 'p_wall_paint', 'plaster', 3, true, 0.62, 0, { amp: 0.025 }],
    ['wallTiles', 'p_wall_tiles', 'tiles', 1.6, false, 0.24, 0, { c: [0.80, 0.77, 0.71], nx: 4, ny: 8, j: 0.03, glaze: 1 }],
];
export const PROC_SET_COUNT = SETS.length;

// ---------------------------------------------------------------- noise (tiling)
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
// One tiling value-noise field of size n (power of two), smooth with `base` cells per side, `oct` octaves, 0..1.
function field(n, base, oct, seed) {
    const out = new Float32Array(n * n), r = rng(seed);
    let amp = 1, norm = 0;
    for (let o = 0; o < oct; o++) {
        const c = base << o; if (c > n) break;
        const lat = new Float32Array(c * c); for (let i = 0; i < lat.length; i++) lat[i] = r();
        const k = c / n;
        for (let y = 0; y < n; y++) {
            const fy = y * k, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = (y0 % c) * c, r1 = ((y0 + 1) % c) * c;
            for (let x = 0; x < n; x++) {
                const fx = x * k, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % c, xa = x0 % c;
                const a = lat[r0 + xa], b = lat[r0 + x1], cc = lat[r1 + xa], d = lat[r1 + x1];
                out[y * n + x] += amp * (a + (b - a) * sx + (cc - a) * sy + (a - b - cc + d) * sx * sy);
            }
        }
        norm += amp; amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= norm;
    return out;
}
// A tiling cell pattern (Worley): for each pixel the distance to the nearest of `cells` x `cells` jittered points
// (f1, 0..~1) and the nearest point's id. For cobbles, gravel, pebbles, rock plates.
function worley(n, cells, seed, jitter = 0.8) {
    const r = rng(seed), px = new Float32Array(cells * cells), pz = new Float32Array(cells * cells), id = new Float32Array(cells * cells);
    for (let i = 0; i < cells * cells; i++) { px[i] = 0.5 + (r() - 0.5) * jitter; pz[i] = 0.5 + (r() - 0.5) * jitter; id[i] = r(); }
    const f1 = new Float32Array(n * n), f2 = new Float32Array(n * n), ids = new Float32Array(n * n);
    const k = cells / n;
    for (let y = 0; y < n; y++) {
        const gy = y * k, cy = gy | 0;
        for (let x = 0; x < n; x++) {
            const gx = x * k, cx = gx | 0;
            let d1 = 9, d2 = 9, best = 0;
            for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
                const ci = (cx + i + cells) % cells, cj = (cy + j + cells) % cells, q = cj * cells + ci;
                const dx = cx + i + px[q] - gx, dz = cy + j + pz[q] - gy, d = dx * dx + dz * dz;
                if (d < d1) { d2 = d1; d1 = d; best = q; } else if (d < d2) d2 = d;
            }
            const o = y * n + x; f1[o] = Math.sqrt(d1); f2[o] = Math.sqrt(d2); ids[o] = id[best];
        }
    }
    return { f1, f2, ids };
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hashf = (i) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

// Shared fields per size (made once per start, read by every painter with its own offset so that two surfaces do not
// share their blotches).
const FIELDS = new Map();
function fields(n) {
    if (FIELDS.has(n)) return FIELDS.get(n);
    const f = { lo: field(n, 4, 4, 11), mid: field(n, 8, 4, 23), hi: field(n, 32, 3, 37), grain: field(n, n >> 1, 1, 41), w: worley(n, 12, 53), wf: worley(n, 24, 59) };
    FIELDS.set(n, f);
    return f;
}
// read a field shifted by (ox, oy) pixels, wrapping
const at = (F, n, x, y) => F[((y + n) % n) * n + ((x + n) % n)];

// ---------------------------------------------------------------- painters
// Each fills col (r, g, b floats 0..1, linear-ish sRGB values as stored), h (height 0..1) and rough (0..1) for size n.
function paint(kind, n, P, base, seed) {
    const F = fields(n), N = n * n;
    const col = new Float32Array(N * 3), h = new Float32Array(N), ro = new Float32Array(N).fill(base);
    const ox = (seed * 97) % n, oy = (seed * 53) % n;
    const c = P.c || [0.5, 0.5, 0.5];
    const set = (o, r, g, b) => { col[o * 3] = r; col[o * 3 + 1] = g; col[o * 3 + 2] = b; };
    const L = (x, y) => at(F.lo, n, x + ox, y + oy), M = (x, y) => at(F.mid, n, x + ox, y + oy), Hh = (x, y) => at(F.hi, n, x + ox, y + oy), G = (x, y) => at(F.grain, n, x + ox, y + oy);
    switch (kind) {
    case 'asphalt': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, g = G(x, y), m = M(x, y), l = L(x, y);
        const spk = g > 1 - P.spk ? (g - 1 + P.spk) / P.spk : 0;            // the stones of the aggregate
        let v = 0.82 + 0.28 * (l - 0.5) + 0.14 * (m - 0.5) + 0.22 * (g - 0.5) + 0.55 * spk;
        let crack = 0;
        if (P.crack) { const w = at(F.w.f2, n, x + ox, y + oy) - at(F.w.f1, n, x + ox, y + oy); crack = smooth(0.035, 0, w) * smooth(0.45, 0.65, M(x + 7, y + 3)); v *= 1 - 0.45 * crack; }
        const patch = smooth(0.62, 0.66, L(x + 31, y + 17)) * 0.12;      // a darker repair patch
        v *= 1 - patch;
        set(o, c[0] * v, c[1] * v, c[2] * v * 1.02);
        h[o] = 0.5 + 0.35 * (g - 0.5) + 0.3 * spk - 0.5 * crack; ro[o] = base - 0.12 * spk + 0.06 * (l - 0.5) - 0.1 * patch;
    } break;
    case 'concrete': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), m = M(x, y), hh = Hh(x, y), g = G(x, y);
        let v = 1 + 0.16 * (l - 0.5) + 0.12 * (m - 0.5) + 0.06 * (g - 0.5);
        const pit = g > 0.96 ? 0.25 : 0;
        if (P.stain) v *= 1 - P.stain * 0.25 * smooth(0.55, 0.8, at(F.lo, n, x + 61, y + 13));
        if (P.forms) { const fy = (y % (n >> 2)) / (n >> 2); v *= 1 - 0.08 * smooth(0.012, 0, Math.min(fy, 1 - fy)); }
        v *= 1 - pit;
        set(o, c[0] * v, c[1] * v, c[2] * v);
        h[o] = 0.5 + 0.2 * (hh - 0.5) + 0.1 * (g - 0.5) - pit; ro[o] = base + 0.1 * (m - 0.5) - 0.12 * (P.stain ? smooth(0.6, 0.85, at(F.lo, n, x + 61, y + 13)) : 0);
    } break;
    case 'plaster': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), m = M(x, y), hh = Hh(x, y), g = G(x, y);
        const v = 0.5 + P.amp * ((l - 0.5) * 1.2 + (m - 0.5) * 0.8 + (P.fine ? (g - 0.5) * 1.5 : (hh - 0.5) * 0.6));
        set(o, v, v, v);
        h[o] = 0.5 + 0.35 * (hh - 0.5) * (P.bump || 1) + (P.fine ? 0.3 * (g - 0.5) : 0.12 * (g - 0.5)); ro[o] = base + 0.06 * (m - 0.5);
    } break;
    case 'brick': {
        const rows = P.rows, bh = n / rows, bw = bh * 2.1, mort = Math.max(1.2, bh * 0.14), m = P.m;
        for (let y = 0; y < n; y++) {
            const row = Math.floor(y / bh), ry = y - row * bh, sh = (row % 2) * bw * 0.5;
            for (let x = 0; x < n; x++) {
                const o = y * n + x, xs = (x + sh) % n, col_ = Math.floor(xs / bw), rx = xs - col_ * bw;
                const cols = Math.round(n / bw), ci = col_ % cols;
                const edge = Math.min(rx, Math.min(bw, n - col_ * bw) - rx, ry, bh - ry);
                const inBrick = smooth(mort * 0.5, mort, edge);
                const id = hashf(row * 131 + ci * 7 + 3), g = G(x, y), l = L(x, y);
                const tone = 1 + 0.22 * (id - 0.5) + 0.10 * (Hh(x, y) - 0.5) + 0.08 * (g - 0.5);
                const wear = P.wear ? 1 - P.wear * 0.25 * smooth(0.5, 0.75, l) : 1;
                const fl = P.flat || 0;
                const br = c.map((ch) => ch * (fl ? 1 + (tone - 1) * (1 - fl) : tone) * wear);
                const mo = m.map((ch) => ch * (0.92 + 0.12 * (g - 0.5)));
                set(o, mo[0] + (br[0] - mo[0]) * inBrick, mo[1] + (br[1] - mo[1]) * inBrick, mo[2] + (br[2] - mo[2]) * inBrick);
                h[o] = 0.25 + 0.55 * inBrick + 0.1 * (g - 0.5) * inBrick - 0.05 * (1 - inBrick) * g;
                ro[o] = base - (fl ? 0.1 * inBrick * fl : 0) + 0.05 * (id - 0.5);
            }
        }
    } break;
    case 'slabs': case 'tiles': {
        const nx = kind === 'tiles' ? P.nx : P.rect ? P.n : P.n, ny = kind === 'tiles' ? P.ny : P.rect ? P.n * 2 : P.n;
        const cw = n / nx, chh = n / ny, j = Math.max(1, (P.j || 0.04) * n / Math.max(nx, ny) * 2);
        for (let y = 0; y < n; y++) {
            const r_ = Math.floor(y / chh), ry = y - r_ * chh, sh = P.rect ? (r_ % 2) * cw * 0.5 : 0;
            for (let x = 0; x < n; x++) {
                const o = y * n + x, xs = (x + sh) % n, c_ = Math.floor(xs / cw), rx = xs - c_ * cw;
                const edge = Math.min(rx, cw - rx, ry, chh - ry), inS = smooth(j * 0.4, j, edge);
                const id = hashf(r_ * 977 + c_ * 31 + seed), g = G(x, y), l = L(x, y), m_ = M(x, y);
                let tone = 1 + (P.var || 0.07) * 2 * (id - 0.5) + 0.12 * (l - 0.5) + 0.06 * (g - 0.5);
                if (P.check && ((r_ + c_) % 2)) tone *= 0.82;
                if (P.studs) { const sx = (rx / cw) * 4 % 1 - 0.5, sy = (ry / chh) * 4 % 1 - 0.5; const st = smooth(0.2, 0.15, Math.hypot(sx, sy)); h[o] = 0.4 + 0.3 * st; }
                const jc = kind === 'tiles' && !P.studs ? [0.55, 0.53, 0.5] : [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6];
                set(o, jc[0] + (c[0] * tone - jc[0]) * inS, jc[1] + (c[1] * tone - jc[1]) * inS, jc[2] + (c[2] * tone - jc[2]) * inS);
                if (!P.studs) h[o] = 0.25 + 0.5 * inS + 0.12 * (Hh(x, y) - 0.5) * inS + (kind === 'slabs' ? 0.06 * (m_ - 0.5) : 0);
                ro[o] = base + (P.glaze ? 0.5 * (1 - inS) : 0.08 * (1 - inS)) + 0.05 * (m_ - 0.5);
            }
        }
    } break;
    case 'cobble': case 'gravel': {
        const W = kind === 'cobble' ? F.w : F.wf, sc = kind === 'gravel' ? 2 : 1;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const o = y * n + x, xx = (x * sc + ox) % n, yy = (y * sc + oy) % n;
            const f1 = at(W.f1, n, xx, yy), f2 = at(W.f2, n, xx, yy), id = at(W.ids, n, xx, yy), g = G(x, y);
            const gap = f2 - f1, stone = smooth(0.02, kind === 'cobble' ? 0.12 : 0.18, gap), dome = clamp01(1 - f1 * 1.3);
            const tone = 1 + (P.cn || 0.2) * 2 * (id - 0.5) + 0.08 * (g - 0.5);
            const dk = kind === 'cobble' ? 0.45 : 0.55;
            set(o, c[0] * (dk + (tone - dk) * stone), c[1] * (dk + (tone - dk) * stone), c[2] * (dk + (tone - dk) * stone));
            h[o] = 0.15 + 0.6 * stone * (0.6 + 0.4 * dome) + 0.06 * (g - 0.5); ro[o] = base + 0.15 * (1 - stone) - 0.08 * dome * stone;
        }
    } break;
    case 'herring': {
        const u = n / 8;                          // a block of herringbone: planks u x 2u at right angles
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const o = y * n + x, k = Math.floor((x + y) / u), a = ((x - y) % (2 * u) + 2 * u) % (2 * u);
            const vert = (k % 2) === 0, along = vert ? ((y + Math.floor(x / u) * u) % (2 * u)) : ((x + Math.floor(y / u) * u) % (2 * u));
            const across = vert ? x % u : y % u;
            const e = Math.min(across, u - across, along, 2 * u - along), inP = smooth(0.6, 1.8, e);
            const id = hashf(k * 71 + Math.floor(a / u) * 13 + Math.floor(((vert ? y : x)) / (2 * u)) * 3 + seed), g = G(x, y);
            let tone = 1 + 0.2 * (id - 0.5) + 0.06 * (g - 0.5);
            if (P.wood) tone *= 1 + 0.08 * Math.sin((vert ? y : x) * 0.9 + id * 20 + 3 * (Hh(x, y) - 0.5));
            set(o, c[0] * (0.55 + (tone - 0.55) * inP), c[1] * (0.55 + (tone - 0.55) * inP), c[2] * (0.55 + (tone - 0.55) * inP));
            h[o] = 0.3 + 0.45 * inP + 0.08 * (g - 0.5); ro[o] = base + 0.15 * (1 - inP) + (P.wood ? 0.1 * (id - 0.5) : 0.05 * (id - 0.5));
        }
    } break;
    case 'planks': {
        const pw = n / P.n, gap = Math.max(1, P.gap * n);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const o = y * n + x, row = Math.floor(y / pw), ry = y - row * pw;
            const len = n / 2, sh = P.stagger ? hashf(row * 17) * len : 0, seg = Math.floor(((x + sh) % n) / len), rx = ((x + sh) % n) - seg * len;
            const id = hashf(row * 41 + seg * 5 + seed), g = G(x, y);
            const grainW = Math.sin((ry / pw) * 6.283 * 3 + 9 * at(F.mid, n, (x >> 1) + ox, row * 7 + oy) + id * 30);
            let e = Math.min(ry, pw - ry); if (P.stagger) e = Math.min(e, rx, len - rx);
            const inP = P.lap ? smooth(0, gap * 2, ry) : smooth(gap * 0.4, gap, e);
            const tone = 1 + 0.16 * (id - 0.5) + 0.07 * grainW + 0.05 * (g - 0.5);
            const cc = P.c || [0.5, 0.5, 0.5];
            set(o, cc[0] * (0.5 + (tone - 0.5) * inP), cc[1] * (0.5 + (tone - 0.5) * inP), cc[2] * (0.5 + (tone - 0.5) * inP));
            h[o] = (P.lap ? 0.2 + 0.6 * (ry / pw) : 0.25 + 0.55 * inP) + 0.05 * grainW; ro[o] = base + 0.08 * grainW * 0.5 + 0.06 * (id - 0.5);
        }
    } break;
    case 'corrugated': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, t = (x / n) * P.waves * 6.283, w = P.square ? Math.max(-1, Math.min(1, Math.sin(t) * 2.5)) : Math.sin(t);
        const l = L(x, y), m = M(x, y), g = G(x, y);
        const v = 0.5 + 0.06 * w + 0.05 * (l - 0.5) + 0.03 * (g - 0.5) - 0.06 * smooth(0.6, 0.85, m);
        set(o, v, v, v);
        h[o] = 0.5 + 0.4 * w; ro[o] = base + 0.2 * smooth(0.55, 0.85, m) + 0.05 * (l - 0.5);
    } break;
    case 'plate': {
        const cw = n / P.n;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const o = y * n + x, rx = x % cw, ry = y % cw, e = Math.min(rx, cw - rx, ry, cw - ry), seam = smooth(1, 2.5, e);
            const rv = smooth(2.2, 1.4, Math.hypot(Math.min(rx, cw - rx) - 6, Math.min(ry, cw - ry) - 6));
            const l = L(x, y), g = G(x, y), m = M(x, y);
            const v = 0.5 + 0.05 * (l - 0.5) + 0.02 * (g - 0.5) - 0.05 * (1 - seam) - 0.04 * smooth(0.6, 0.85, m);
            set(o, v, v, v);
            h[o] = 0.4 + 0.2 * seam + 0.3 * rv; ro[o] = base + 0.25 * smooth(0.55, 0.85, m) + 0.1 * (1 - seam);
        }
    } break;
    case 'rust': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), m = M(x, y), hh = Hh(x, y), g = G(x, y);
        const flake = smooth(0.45, 0.6, m + 0.3 * (hh - 0.5)), v = 0.85 + 0.25 * (l - 0.5) + 0.1 * (g - 0.5);
        set(o, (c[0] * (1 - flake) + 0.35 * flake) * v, (c[1] * (1 - flake) + 0.22 * flake) * v, (c[2] * (1 - flake) + 0.12 * flake) * v);
        h[o] = 0.5 + 0.3 * (hh - 0.5) + 0.25 * flake + 0.1 * (g - 0.5); ro[o] = base + 0.35 * flake;
    } break;
    case 'rooftile': {
        const rows = P.rows, cols = P.cols, th = n / rows, tw = n / cols;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const o = y * n + x, r_ = Math.floor(y / th), ry = (y - r_ * th) / th, sh = (r_ % 2) * tw * 0.5, xs = (x + sh) % n, c_ = Math.floor(xs / tw), rx = (xs - c_ * tw) / tw;
            const id = hashf(r_ * 59 + c_ * 3 + seed), g = G(x, y), l = L(x, y);
            const curve = P.flat ? 0.5 : Math.sin(rx * Math.PI);
            const lap = smooth(0.0, 0.25, ry);                // the shadow of the row above
            const v = 0.5 * (1 + 0.14 * (id - 0.5) + 0.06 * (g - 0.5) + 0.1 * curve - 0.12 * (1 - lap) - (P.wear ? 0.08 * smooth(0.55, 0.8, l) : 0));
            set(o, v, v, v);
            h[o] = 0.2 + 0.5 * ry * 0.6 + 0.3 * curve * (P.flat ? 0.3 : 1) - 0.1 * smooth(0.02, 0, Math.min(rx, 1 - rx)); ro[o] = base + 0.06 * (id - 0.5) + (P.wear ? 0.1 * smooth(0.55, 0.8, l) : 0);
        }
    } break;
    case 'grass': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), m = M(x, y), hh = Hh(x, y), g = G(x, y), g2 = at(F.grain, n, x * 3 + 5, y + 11);
        const mix = clamp01(0.5 + 0.9 * (l - 0.5) + 0.5 * (m - 0.5)), blade = 0.75 + 0.5 * g * g2;
        const soil = P.soil ? P.soil * smooth(0.55, 0.75, at(F.mid, n, x + 91, y + 7)) : 0.12 * smooth(0.7, 0.85, at(F.mid, n, x + 91, y + 7));
        const c2 = P.c2;
        let r = (c[0] + (c2[0] - c[0]) * mix) * blade, gg = (c[1] + (c2[1] - c[1]) * mix) * blade, b = (c[2] + (c2[2] - c[2]) * mix) * blade;
        r += (0.36 - r) * soil; gg += (0.29 - gg) * soil; b += (0.2 - b) * soil;
        set(o, r, gg, b);
        h[o] = 0.4 + 0.35 * g * g2 + 0.15 * (hh - 0.5); ro[o] = base + 0.15 * soil + 0.08 * (1 - g);
    } break;
    case 'litter': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), m = M(x, y), w = at(F.wf.f1, n, x * 2 + ox, y * 2 + oy), id = at(F.wf.ids, n, x * 2 + ox, y * 2 + oy), g = G(x, y);
        const leaf = smooth(0.38, 0.28, w) * (P.leaves ? 1 : 0.6), c2 = P.c2;
        const t = clamp01(0.5 + (l - 0.5) * 1.2 + (id - 0.5) * leaf);
        const v = 0.8 + 0.3 * (g - 0.5) + 0.25 * leaf;
        set(o, (c[0] + (c2[0] - c[0]) * t) * v, (c[1] + (c2[1] - c[1]) * t) * v, (c[2] + (c2[2] - c[2]) * t) * v);
        h[o] = 0.4 + 0.3 * leaf + 0.15 * (m - 0.5) + 0.1 * (g - 0.5); ro[o] = base - 0.05 * leaf;
    } break;
    case 'sand': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), m = M(x, y), g = G(x, y);
        const rip = Math.sin((y / n) * 6.283 * 9 + 6 * (l - 0.5) + 3 * (m - 0.5));
        const v = 1 + 0.06 * rip + 0.1 * (l - 0.5) + 0.14 * (g - 0.5) + (g > 0.985 ? -0.3 : 0);
        set(o, c[0] * v, c[1] * v, c[2] * v);
        h[o] = 0.5 + 0.3 * rip + 0.12 * (g - 0.5); ro[o] = base;
    } break;
    case 'dirt': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), m = M(x, y), hh = Hh(x, y), g = G(x, y);
        let stone = 0;
        if (P.rocks) { const f1 = at(F.w.f1, n, x + ox, y + oy), id = at(F.w.ids, n, x + ox, y + oy); stone = id > 0.7 ? smooth(0.35, 0.2, f1) : 0; }
        const crack = smooth(0.04, 0, at(F.wf.f2, n, x + ox, y + oy) - at(F.wf.f1, n, x + ox, y + oy)) * 0.5;
        const v = (1 + 0.2 * (l - 0.5) + 0.12 * (m - 0.5) + 0.12 * (g - 0.5)) * (1 - 0.4 * crack) * (1 + 0.15 * stone);
        set(o, c[0] * v * (1 - 0.15 * stone), c[1] * v, c[2] * v * (1 + 0.1 * stone));
        h[o] = 0.5 + 0.25 * (hh - 0.5) + 0.35 * stone - 0.3 * crack + 0.1 * (g - 0.5); ro[o] = base + 0.08 * (m - 0.5) - 0.1 * stone;
    } break;
    case 'rock': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), m = M(x, y), hh = Hh(x, y), g = G(x, y);
        const ridge = 1 - Math.abs(2 * m - 1), plate = at(F.w.f2, n, x + ox, y + oy) - at(F.w.f1, n, x + ox, y + oy);
        const v = 0.85 + 0.3 * (l - 0.5) + 0.2 * ridge + 0.1 * (g - 0.5) - 0.25 * smooth(0.05, 0, plate);
        set(o, c[0] * v, c[1] * v, c[2] * v);
        h[o] = 0.3 + 0.4 * ridge + 0.2 * (hh - 0.5) - 0.3 * smooth(0.05, 0, plate); ro[o] = base + 0.08 * (hh - 0.5);
    } break;
    case 'bark': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), sx = at(F.mid, n, x * 4 + ox, (y >> 2) + oy), g = G(x, y);
        const fur = Math.abs(Math.sin((x / n) * 6.283 * 7 + 5 * sx));
        const v = 0.5 * (0.8 + 0.4 * fur + 0.1 * (l - 0.5) + 0.06 * (g - 0.5));
        set(o, v, v, v);
        h[o] = 0.2 + 0.7 * fur + 0.1 * (g - 0.5); ro[o] = base;
    } break;
    case 'marble': for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, l = L(x, y), m = M(x, y), hh = Hh(x, y);
        const vein = Math.pow(1 - Math.abs(Math.sin((x + y) / n * 6.283 * 2 + 8 * l + 4 * m)), 12);
        const v = 1 + 0.08 * (hh - 0.5) - 0.35 * vein;
        set(o, c[0] * v, c[1] * v, c[2] * v * 1.02);
        h[o] = 0.5; ro[o] = base + 0.15 * vein;
    } break;
    default: for (let o = 0; o < N; o++) { set(o, c[0], c[1], c[2]); h[o] = 0.5; }
    }
    return { col, h, ro };
}

// Colour, normal and occlusion + roughness as RGBA bytes at their own sizes (a smaller map is the larger one resampled).
function maps(def, csize, msize, seed) {
    const [use, id, kind, tile, gray, rough, hero, P] = def;
    const big = Math.max(csize, msize);
    const { col, h, ro } = paint(kind, big, P, rough, seed);
    const down = (src, ch, n) => {
        // box-filter src (big x big, ch channels) to n x n
        if (n === big) return src;
        const k = big / n, out = new Float32Array(n * n * ch), w = 1 / (k * k);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < ch; c++) {
            let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += src[((y * k + j) * big + x * k + i) * ch + c];
            out[(y * n + x) * ch + c] = s * w;
        }
        return out;
    };
    const cc = down(col, 3, csize), hh = down(h, 1, msize), rr = down(ro, 1, msize);
    const C = new Uint8ClampedArray(csize * csize * 4);
    let sr = 0, sg = 0, sb = 0;
    for (let i = 0, o = 0; i < csize * csize; i++, o += 4) {
        let r = cc[i * 3], g = cc[i * 3 + 1], b = cc[i * 3 + 2];
        if (gray) { const v = 0.3 * r + 0.59 * g + 0.11 * b; r = g = b = v; }
        C[o] = r * 255; C[o + 1] = g * 255; C[o + 2] = b * 255; C[o + 3] = 255;
        sr += r; sg += g; sb += b;
    }
    const n = msize, Nn = new Uint8ClampedArray(n * n * 4), A = new Uint8ClampedArray(n * n * 4);
    // relief: the normal from the height's slope (strength by the texel's size on the surface: about tile/n metres)
    const str = 6.0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = y * n + x, hl = hh[y * n + ((x + n - 1) % n)], hr = hh[y * n + ((x + 1) % n)], hu = hh[((y + n - 1) % n) * n + x], hd = hh[((y + 1) % n) * n + x];
        let nx = (hl - hr) * str, ny = (hd - hu) * str, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
        Nn[o * 4] = (nx * 0.5 + 0.5) * 255; Nn[o * 4 + 1] = (ny * 0.5 + 0.5) * 255; Nn[o * 4 + 2] = nz * 255; Nn[o * 4 + 3] = 255;
        // occlusion: lower than the neighbourhood's average is in a crevice
        const avg = (hl + hr + hu + hd) * 0.25, ao = clamp01(0.93 - Math.max(0, avg - hh[o]) * 4 - (0.5 - Math.min(0.5, hh[o])) * 0.35);
        A[o * 4] = ao * 255; A[o * 4 + 1] = clamp01(rr[o]) * 255; A[o * 4 + 2] = 0; A[o * 4 + 3] = 255;
    }
    const N2 = csize * csize;
    return { C, Nn, A, avg: [sr / N2, sg / N2, sb / N2] };
}

// ---------------------------------------------------------------- encoding and the cache
let cv = null;
function encode(px, n) {
    if (!cv) cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : document.createElement('canvas');
    cv.width = n; cv.height = n;
    const ctx = cv.getContext('2d');
    ctx.putImageData(new ImageData(px, n, n), 0, 0);
    if (cv.convertToBlob) return cv.convertToBlob({ type: 'image/webp', quality: 0.9 }).then((b) => b.arrayBuffer()).then((a) => new Uint8Array(a));
    return new Promise((ok, fail) => cv.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(new Uint8Array(a))) : fail(new Error('no WebP encoder'))), 'image/webp', 0.9));
}
function idb(mode, fn) {
    return new Promise((resolve, reject) => {
        let req;
        try { req = indexedDB.open(DB, 1); } catch (e) { reject(e); return; }
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onerror = () => reject(req.error || new Error('IndexedDB refused'));
        req.onsuccess = () => {
            const db = req.result;
            try {
                const tx = db.transaction(STORE, mode), r = fn(tx.objectStore(STORE));
                tx.oncomplete = () => { db.close(); resolve(r && 'result' in r ? r.result : undefined); };
                tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || new Error('IndexedDB transaction failed')); };
            } catch (e) { db.close(); reject(e); }
        };
    });
}
const sizesOf = (T) => ({ hero: Math.min(512, T.hero || 512), col: Math.min(256, T.col || 256), nor: T.nor ? Math.min(256, T.nor) : 0 });
const keyOf = (S) => `v${PROC_VERSION}-${S.hero}-${S.col}-${S.nor}`;

// The whole set for this start: { index, files: name -> bytes } from the cache, else painted (and stored).
async function makeAll(T, progress) {
    const S = sizesOf(T), key = keyOf(S);
    let rec = null;
    if (typeof indexedDB !== 'undefined') { try { rec = await idb('readonly', (s) => s.get(key)); } catch (e) { rec = null; } }
    if (rec && rec.files && rec.textures && rec.textures.length === SETS.length) { PT.cached = true; return rec; }
    const textures = [], files = {};
    let paintMs = 0, encMs = 0;
    for (let i = 0; i < SETS.length; i++) {
        const d = SETS[i], [use, id, , tile, gray, rough, hero] = d;
        const cs = hero ? S.hero : S.col, ms = S.nor || Math.min(cs, 256);
        const t0 = performance.now();
        const m = maps(d, cs, ms, i + 1);
        const t1 = performance.now();
        files[`${id}_col.webp`] = await encode(m.C, cs);
        if (S.nor) { files[`${id}_nor.webp`] = await encode(m.Nn, ms); files[`${id}_ar.webp`] = await encode(m.A, ms); }
        encMs += performance.now() - t1; paintMs += t1 - t0;
        textures.push({ use, id, res: cs, nor: S.nor ? ms : 0, ar: S.nor ? ms : 0, tile, gray, avg: m.avg.map((v) => +v.toFixed(4)), rough });
        if (progress) progress((i + 1) / SETS.length);
        await new Promise((r) => setTimeout(r, 0));
    }
    PT.paintMs = Math.round(paintMs); PT.encodeMs = Math.round(encMs);
    const out = { key, textures, files };
    if (typeof indexedDB !== 'undefined') { try { await idb('readwrite', (s) => { s.clear(); return s.put(out, key); }); } catch (e) { PT.problem = 'not kept for the next start (' + ((e && e.message) || e) + ')'; } }
    return out;
}

// world/pbr/pbr.js, before the textures are read (Mini, Modern look, no Look pack): the painted sets become the asset
// index. Never throws: on any trouble the game draws its plain painted look as before.
export async function procApply(T, progress) {
    const t0 = performance.now();
    try {
        const all = await makeAll(T, progress);
        const files = [];
        let bytes = 0;
        for (const [name, b] of Object.entries(all.files)) { files.push({ name, bytes: b.length, data: b, lp: true }); bytes += b.length; }
        const index = { textures: all.textures, atlases: [], models: [], panorama: null, detail: null, files };
        setAssetOverlay(() => index);
        Object.assign(PT, { on: true, sets: all.textures.length, bytes, ms: Math.round(performance.now() - t0) });
    } catch (e) {
        PT.problem = `could not be painted (${(e && e.message) || e})`;
        PT.ms = Math.round(performance.now() - t0);
    }
    return PT;
}
// (tests) forget the cache
export async function procForget() { try { await idb('readwrite', (s) => s.clear()); return true; } catch (e) { return false; } }
