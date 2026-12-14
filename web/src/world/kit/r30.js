// Round 30 (buildings): more real depth on the building fronts near the camera, in Light and Full only (the Mini
// edition never imports this file's rules: world/city.js turns them on with `r30`, never in Mini).
//
// 1. The painted facade's windows (world/buildings.js, world/textures.js paintFacade): where each style paints its
//    window inside a bay and a storey, as shares of the bay's width and the storey's height (PAINTED_STYLES). With it the
//    building kit (rules.js) puts its sills, window heads, AC units, balconies and fire escapes on the painted windows
//    when there is no photographic pack (Light and Full without the pack: before, only the cornice was placed there).
// 2. New pieces made here in code (no file, no download): window jambs and heads (a frame that stands out of the wall,
//    the glass set back behind it by the facade shader), string courses (mitred at the corners like the cornice),
//    corner piers, eaves gutters, downpipes in 3 m lengths with their brackets, a shoe and a hopper head, fabric window
//    awnings in stripes, roof hatches, duct runs and gooseneck vents.
// 3. What a building gets, by its style, its own number and its city (FLAVOUR): Miami, Los Angeles and Las Vegas hang
//    awnings over the windows of rendered fronts; New York, Atlanta and Houston have more stone ledges and piers on
//    brick and concrete; the hot cities more ductwork on the roofs.
//
// All of it goes into the kit's one mesh (one draw call, the kit's triangle budget and its distance bands): nothing new is
// drawn far away, the cost stays bounded per quality (kit.js KIT_Q). Plain data and arithmetic: node can run it.

import { addPiece, KIT_EXTRA, MITRE } from './names.js';
import { KIT_R30 } from './rules.js';
import { FAC, FAC_INFO, SHOP_H } from '../styles.js';
import { hh1, seedKey } from '../interiors/layout.js';

const lin = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const fract = (v) => v - Math.floor(v);
const f32 = Math.fround;
const fs = (seed, k) => { const v = f32(f32(seed) * f32(k)); return v - Math.floor(v); };

// ---------------------------------------------------------------- the painted facade's windows
// frac: [half the window's width, its foot, its head] as shares of the bay and the storey (textures.js paintFacade; the
// canvas is drawn top down, so foot = 1 - its lower edge there). frame: the colour painted round the glass.
const PW = (frac, frame, flags = 0) => ({ type: 0, win: [1, 1, 0.8, 0.06], frac, frame, flags });
export const PAINTED_STYLES = [];
for (let i = 0; i < FAC_INFO.length; i++) PAINTED_STYLES[i] = { type: 0, win: [0, 0, 1, 0.05], frame: 0x55595e, flags: 0 };
for (const st of [FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.DARK_GOLD]) PAINTED_STYLES[st] = { type: 1, win: [1, 1, 0.95, 0.04], frame: 0xc8d0d8, flags: 0 };
for (const st of [FAC.METAL_SHED, FAC.FARM_SHED]) PAINTED_STYLES[st] = { type: 2, win: [0, 0, 1, 0.05], frame: 0x5d646a, flags: 0 };
PAINTED_STYLES[FAC.HANGAR] = { type: 3, win: [0, 0, 1, 0.05], frame: 0x6c757b, flags: 0 };
PAINTED_STYLES[FAC.BARN] = { type: 5, win: [0, 0, 1, 0.05], frame: 0xf0ece2, flags: 0 };
PAINTED_STYLES[FAC.OFFICE] = PW([0.38, 0.26, 0.82], 0x8f8a80);
PAINTED_STYLES[FAC.CONCRETE] = PW([0.25, 0.33, 0.75], 0x55595e);
PAINTED_STYLES[FAC.BRICK_RED] = PW([0.22, 0.22, 0.8], 0xf2efe6, 1);
PAINTED_STYLES[FAC.HOUSE_BRICK] = PW([0.22, 0.22, 0.8], 0xf2efe6, 1);
PAINTED_STYLES[FAC.BRICK_BROWN] = PW([0.22, 0.22, 0.8], 0xe8e2d2, 0);      // (an arch over the window: no flat lintel)
PAINTED_STYLES[FAC.FACTORY] = { ...PW([0.38, 0.2, 0.85], 0x3a3a38), type: 4 };
PAINTED_STYLES[FAC.MODERN] = PW([0.5, 0.26, 0.78], 0xdcdcdc);
PAINTED_STYLES[FAC.HOTEL] = PW([0.35, 0.22, 0.88], 0xf8f4ee);
for (const st of [FAC.STUCCO, FAC.HOUSE, FAC.RANCH]) PAINTED_STYLES[st] = PW([0.2, 0.26, 0.78], 0xffffff);
PAINTED_STYLES[FAC.WOOD] = PW([0.2, 0.26, 0.78], 0x5a3d28);
PAINTED_STYLES[FAC.DECO] = PW([0.37, 0.33, 0.73], 0xffffff);
// The same shares for the facade shader's set-back glass (world/buildings.js, R30): vec4(half width, foot, head, on) per style.
export const PAINTED_WIN = PAINTED_STYLES.map((s) => (s.frac ? [s.frac[0], s.frac[1], s.frac[2], 1] : [0, 0, 0, 0]));

// ---------------------------------------------------------------- the pieces (kit space: x along the wall, y up, z out)
// Boxes with their faces shaded as occlusion would (the colour is the kit's baked occlusion: pieces.js): the underside
// darkest, the sides a little; the face against the wall is left out. m: [roughness, metalness, glow, tint mask].
function mesher() {
    const pos = [], nrm = [], col = [], mat = [];
    const quad = (a, b, c, d, n, rgb, m, k) => {
        for (const p of [a, b, c, a, c, d]) { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); col.push(rgb[0] * k, rgb[1] * k, rgb[2] * k); mat.push(m[0], m[1], m[2], m[3]); }
    };
    const box = (x0, y0, z0, x1, y1, z1, rgb, m, o = {}) => {
        const P = (x, y, z) => [x, y, z];
        // +z front, +y top, -y under, +x, -x, -z back (against the wall: left out unless asked)
        quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), [0, 0, 1], rgb, m, 1);
        quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), [0, 1, 0], rgb, m, 1.04);
        if (!o.noBottom) quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), [0, -1, 0], rgb, m, 0.5);
        if (!o.noSides) {
            quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), [1, 0, 0], rgb, m, 0.86);
            quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), [-1, 0, 0], rgb, m, 0.86);
        }
        if (o.back) quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), [0, 0, -1], rgb, m, 0.8);
    };
    // an upright prism of n sides, foot at (x, y, z)
    const prism = (x, y, z, r, h, n, rgb, m) => {
        for (let k = 0; k < n; k++) {
            const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
            const c0 = Math.cos(a0) * r, s0 = Math.sin(a0) * r, c1 = Math.cos(a1) * r, s1 = Math.sin(a1) * r;
            quad([x + c0, y, z + s0], [x + c0, y + h, z + s0], [x + c1, y + h, z + s1], [x + c1, y, z + s1], [Math.cos(am), 0, Math.sin(am)], rgb, m, 0.95);
        }
    };
    // a sloping quad from the line (x0..x1, ya, za) to (x0..x1, yb, zb), and its two side triangles down to the wall
    const slope = (x0, x1, ya, za, yb, zb, rgb, m, k = 1) => {
        const dy = yb - ya, dz = zb - za, l = Math.hypot(dy, dz) || 1;
        quad([x0, yb, zb], [x1, yb, zb], [x1, ya, za], [x0, ya, za], [0, dz / l, -dy / l], rgb, m, k);
    };
    const tri = (a, b, c, n, rgb, m, k) => { for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); col.push(rgb[0] * k, rgb[1] * k, rgb[2] * k); mat.push(m[0], m[1], m[2], m[3]); } };
    // a bar of square section t from point a to point b
    const bar = (a, b, t, rgb, m) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
        let ux, uy, uz; if (Math.abs(dy / L) < 0.9) { ux = -dz; uy = 0; uz = dx; } else { ux = 1; uy = 0; uz = 0; }
        const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
        const vx = (dy * uz - dz * uy) / L, vy = (dz * ux - dx * uz) / L, vz = (dx * uy - dy * ux) / L;
        const h = t / 2, c = (p, s1, r) => [p[0] + (ux * s1 + vx * r) * h, p[1] + (uy * s1 + vy * r) * h, p[2] + (uz * s1 + vz * r) * h];
        const A = [c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1)], B = [c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1)];
        for (let k = 0; k < 4; k++) {
            const k1 = (k + 1) % 4, mx = (A[k][0] + A[k1][0]) / 2 - a[0], my = (A[k][1] + A[k1][1]) / 2 - a[1], mz = (A[k][2] + A[k1][2]) / 2 - a[2], ml = Math.hypot(mx, my, mz) || 1;
            quad(A[k], A[k1], B[k1], B[k], [mx / ml, my / ml, mz / ml], rgb, m, 0.92);
        }
    };
    // a flat disc of n sides facing +z (tilted up by `tilt`), centred at (x, y, z)
    const disc = (x, y, z, r, n, tilt, rgb, m) => {
        const ct = Math.cos(tilt), st = Math.sin(tilt);
        for (let k = 0; k < n; k++) {
            const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
            const P = (a) => { const px = Math.cos(a) * r, py = Math.sin(a) * r; return [x + px, y + py * ct, z - py * st]; };
            tri([x, y, z + 0.06], P(a0), P(a1), [0, st, ct], rgb, m, 1);
        }
    };
    const done = () => ({ n: pos.length / 3, pos: new Float32Array(pos), nrm: new Float32Array(nrm), col: new Float32Array(col), mat: new Float32Array(mat) });
    return { box, prism, slope, tri, bar, disc, done };
}

const BASE = 0.8;       // the tinted parts' base colour: a placement's tint (rgb, linear) / BASE is its colour
const W8 = [BASE, BASE, BASE];
const M_STONE = [0.85, 0, 0, 1], M_PAINT = [0.55, 0.05, 0, 1], M_METAL = [0.45, 0.6, 0, 1], M_CLOTH = [0.95, 0, 0, 1], M_CLOTH_W = [0.95, 0, 0, 0];
const GREY = lin(0x8d9094), DARK = lin(0x3a3d40), WHITE_CLOTH = lin(0xeeeae0);

function jamb() { const g = mesher(); g.box(-0.055, 0, 0, 0.055, 1, 0.07, W8, M_PAINT); return g.done(); }
function head() { const g = mesher(); g.box(-0.5, 0, 0, 0.5, 0.13, 0.09, W8, M_PAINT); g.box(-0.5, 0.13, 0, 0.5, 0.17, 0.06, W8, M_PAINT, { noBottom: true }); return g.done(); }
// a string course: a drip band and a moulding over it (mitred: kit.js stretches it along the face and cuts its ends)
function ledge() { const g = mesher(); g.box(-0.5, 0, 0, 0.5, 0.07, 0.15, W8, M_STONE); g.box(-0.5, 0.07, 0, 0.5, 0.21, 0.09, W8, M_STONE, { noBottom: true }); return g.done(); }
// a corner pier (quoins): stretched to the wall's height
function pier() { const g = mesher(); g.box(-0.24, 0, 0, 0.24, 1, 0.1, W8, M_STONE); return g.done(); }
// an eaves gutter (mitred) with its lip
function gutter() { const g = mesher(); g.box(-0.5, -0.15, 0, 0.5, -0.02, 0.15, W8, M_METAL); g.box(-0.5, -0.02, 0.12, 0.5, 0.01, 0.16, W8, M_METAL, { noBottom: true }); return g.done(); }
// a 3 m length of downpipe with its bracket; the shoe at its foot; the hopper head at its top
const PIPE_R = 0.05, PIPE_Z = 0.1, SEG = 3;
function pipeSeg() { const g = mesher(); g.prism(0, 0, PIPE_Z, PIPE_R, SEG, 6, W8, M_METAL); g.box(-0.075, SEG - 0.55, 0, 0.075, SEG - 0.47, PIPE_Z + PIPE_R + 0.02, W8, M_METAL); return g.done(); }
function pipeShoe() { const g = mesher(); g.prism(0, 0.12, PIPE_Z, PIPE_R, 0.3, 6, W8, M_METAL); g.box(-PIPE_R, 0.02, PIPE_Z - PIPE_R, PIPE_R, 0.16, PIPE_Z + 0.24, W8, M_METAL); return g.done(); }
function pipeHead() { const g = mesher(); g.box(-0.16, 0, 0, 0.16, 0.28, 0.24, W8, M_METAL); g.box(-0.11, -0.12, 0.04, 0.11, 0, 0.18, W8, M_METAL); return g.done(); }
// a fabric awning over a window: six stripes, the colour (tinted) and white by turns, a valance at its front, cheeks
function winAwning() {
    const g = mesher(), n = 6, top = 0.42, low = -0.12, out = 0.72, val = 0.17;
    for (let k = 0; k < n; k++) {
        const x0 = -0.5 + k / n, x1 = -0.5 + (k + 1) / n, w = k % 2 === 0;
        g.slope(x0, x1, top, 0, low, out, w ? W8 : WHITE_CLOTH, w ? M_CLOTH : M_CLOTH_W, 1);
        g.box(x0, low - val, out - 0.015, x1, low, out, w ? W8 : WHITE_CLOTH, w ? M_CLOTH : M_CLOTH_W, { noSides: true });
    }
    for (const x of [-0.5, 0.5]) {
        const nx = x < 0 ? -1 : 1, a = [x, top, 0], b = [x, low, out], c = [x, low, 0.02];
        if (nx > 0) g.tri(a, c, b, [1, 0, 0], W8, M_CLOTH, 0.8); else g.tri(a, b, c, [-1, 0, 0], W8, M_CLOTH, 0.8);
    }
    return g.done();
}
// on a flat roof: a hatch with its lid; a run of duct on short legs; a gooseneck vent
function roofHatch() { const g = mesher(); g.box(-0.55, 0, -0.55, 0.55, 0.5, 0.55, GREY, [0.7, 0.3, 0, 0], { back: true }); g.box(-0.65, 0.5, -0.65, 0.65, 0.58, 0.65, DARK, [0.5, 0.5, 0, 0], { back: true }); return g.done(); }
function roofDuct() {
    const g = mesher(), L = 2.0;
    for (const x of [-L + 0.2, L - 0.2]) g.box(x - 0.06, 0, -0.06, x + 0.06, 0.32, 0.06, DARK, [0.6, 0.5, 0, 0], { back: true });
    g.box(-L, 0.32, -0.3, L, 0.86, 0.3, GREY, [0.4, 0.7, 0, 0], { back: true });
    for (const x of [-L + 0.6, 0, L - 0.6]) g.box(x - 0.03, 0.31, -0.32, x + 0.03, 0.88, 0.32, DARK, [0.5, 0.6, 0, 0], { back: true });
    return g.done();
}
function gooseneck() {
    const g = mesher();
    g.prism(0, 0, 0, 0.08, 1.1, 6, GREY, [0.45, 0.7, 0, 0]);
    g.box(-0.09, 1.1, -0.09, 0.09, 1.28, 0.34, GREY, [0.45, 0.7, 0, 0], { back: true });
    g.box(-0.09, 0.95, 0.2, 0.09, 1.1, 0.34, GREY, [0.45, 0.7, 0, 0], { back: true, noBottom: false });
    return g.done();
}

// ---- (round 30, density) what makes a block look lived in
const TERRA = lin(0xa0522d), LEAF = lin(0x3f7a35), LEAF2 = lin(0x2c5e2a), STEEL = lin(0x9aa0a6), BLACKM = lin(0x1c1e20), TYRE = lin(0x151515);
const M_PLAIN = [0.8, 0, 0, 0], M_STEEL = [0.4, 0.75, 0, 0], M_LAMP = [0.3, 0, 1, 0];
// potted plants along a balcony (three pots, two kinds of leaf)
function balPlants() {
    const g = mesher();
    for (const [x, s1] of [[-0.75, 1], [-0.45, 0.8], [0.7, 1.15]]) {
        g.prism(x, 0, 0.45, 0.13 * s1, 0.28 * s1, 6, TERRA, M_PLAIN);
        g.box(x - 0.17 * s1, 0.28 * s1, 0.3, x + 0.17 * s1, 0.6 * s1, 0.62, s1 > 1 ? LEAF2 : LEAF, M_PLAIN, { back: true });
        g.box(x - 0.1 * s1, 0.6 * s1, 0.38, x + 0.12 * s1, 0.82 * s1, 0.55, LEAF, M_PLAIN, { back: true });
    }
    return g.done();
}
// a bicycle leant on the wall of a balcony
function balBike() {
    const g = mesher(), z = 0.25, r = 0.3, n = 8;
    for (const cx of [-0.5, 0.5]) for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
        g.bar([cx + Math.cos(a0) * r, r + Math.sin(a0) * r, z], [cx + Math.cos(a1) * r, r + Math.sin(a1) * r, z], 0.035, TYRE, M_PLAIN);
    }
    const P = (x, y) => [x, y, z];
    g.bar(P(-0.5, r), P(-0.05, r), 0.03, W8, M_PAINT); g.bar(P(-0.05, r), P(0.35, 0.75), 0.03, W8, M_PAINT); g.bar(P(-0.5, r), P(-0.1, 0.72), 0.03, W8, M_PAINT);
    g.bar(P(-0.1, 0.72), P(0.35, 0.75), 0.03, W8, M_PAINT); g.bar(P(-0.05, r), P(-0.1, 0.8), 0.03, W8, M_PAINT); g.bar(P(0.35, 0.75), P(0.5, r), 0.03, W8, M_PAINT);
    g.bar(P(0.35, 0.75), P(0.38, 0.95), 0.03, BLACKM, M_STEEL); g.bar(P(0.3, 0.95), P(0.48, 0.95), 0.03, BLACKM, M_STEEL); g.box(-0.2, 0.8, z - 0.05, 0.02, 0.85, z + 0.05, BLACKM, M_PLAIN, { back: true });
    return g.done();
}
// washing on a line across a balcony
const CLOTH = [lin(0xe8e4dc), lin(0x3a6ea5), lin(0xc0392b), lin(0xf1c40f), lin(0x7f8c8d), lin(0x27ae60)];
function balLaundry(seed) {
    const g = mesher(), y = 1.55, z = 0.7;
    g.bar([-0.9, 0, z], [-0.9, y + 0.05, z], 0.03, STEEL, M_STEEL); g.bar([0.9, 0, z], [0.9, y + 0.05, z], 0.03, STEEL, M_STEEL);
    g.bar([-0.9, y, z], [0.9, y, z], 0.012, STEEL, M_STEEL);
    let x = -0.8;
    for (let k = 0; k < 5; k++) {
        const w = 0.22 + 0.12 * fract(seed * (k + 3) * 7.3), h = 0.35 + 0.3 * fract(seed * (k + 5) * 3.1), c = CLOTH[Math.floor(fract(seed * (k + 1) * 11.7) * CLOTH.length)];
        if (x + w > 0.85) break;
        g.box(x, y - h, z - 0.01, x + w, y, z + 0.01, c, M_CLOTH_W, { back: true });
        x += w + 0.06;
    }
    return g.done();
}
// a satellite dish on a bracket on the wall
function wallDish() {
    const g = mesher();
    g.box(-0.04, -0.05, 0, 0.04, 0.05, 0.3, STEEL, M_STEEL);
    g.disc(0, 0.12, 0.34, 0.3, 10, 0.5, lin(0xdedede), [0.5, 0.2, 0, 0]);
    g.bar([0, 0.12, 0.4], [0, 0.18, 0.62], 0.02, BLACKM, M_STEEL);
    return g.done();
}
// a billboard on a side wall: a frame standing 0.35 m off the wall, the board in blocks of colour (the tinted part is the
// advertiser's colour), three lamps on arms over it. Kit space: the board's foot middle at the origin, 6 x 3 m
function wallBillboard() {
    const g = mesher(), W = 3, H = 3, z = 0.35;
    for (const x of [-2.2, 0, 2.2]) g.box(x - 0.06, -0.3, 0, x + 0.06, H, z, BLACKM, M_STEEL);
    g.box(-W - 0.12, -0.12, z, W + 0.12, H + 0.12, z + 0.06, BLACKM, M_STEEL);
    g.box(-W, 0, z + 0.06, W, H, z + 0.08, W8, M_PAINT, { noSides: true, noBottom: true });
    g.box(-W + 0.3, 0.35, z + 0.08, -0.3, 1.0, z + 0.1, lin(0xf4f2ea), [0.6, 0, 0, 0], { noSides: true, noBottom: true });
    g.box(-W + 0.3, 1.25, z + 0.08, 0.8, 2.6, z + 0.1, lin(0xf8f6ee), [0.6, 0, 0, 0], { noSides: true, noBottom: true });
    g.box(1.2, 0.35, z + 0.08, W - 0.3, 2.65, z + 0.1, lin(0x202326), [0.5, 0, 0, 0], { noSides: true, noBottom: true });
    for (const x of [-2, 0, 2]) { g.bar([x, H + 0.1, z], [x, H + 0.45, z + 0.7], 0.04, BLACKM, M_STEEL); g.box(x - 0.18, H + 0.38, z + 0.6, x + 0.18, H + 0.48, z + 0.85, lin(0xfff2d0), M_LAMP, { back: true }); }
    return g.done();
}
// one bay (2.4 m) and one level (2 m) of a pipe scaffold with its boards and a green safety net on the outside
function scaffold() {
    const g = mesher(), B = 1.2, L = 2.0, O = 1.1, PIPE = lin(0x9a9ea3), NET = lin(0x2e7d4f);
    for (const x of [-B + 0.05, B - 0.05]) for (const z of [0.2, O]) g.bar([x, 0, z], [x, L, z], 0.05, PIPE, M_STEEL);
    for (const z of [0.2, O]) g.bar([-B, L - 0.05, z], [B, L - 0.05, z], 0.045, PIPE, M_STEEL);
    g.bar([-B, 1.0, O], [B, 1.0, O], 0.04, PIPE, M_STEEL);
    g.bar([-B + 0.05, 0.05, O], [B - 0.05, L - 0.1, O], 0.035, PIPE, M_STEEL);
    g.box(-B, L - 0.06, 0.18, B, L, O + 0.02, lin(0x8a6a44), [0.9, 0, 0, 0]);
    g.box(-B, 0.0, O + 0.04, B, L * 0.55, O + 0.05, NET, [0.9, 0, 0, 0], { noSides: true, back: true });
    return g.done();
}
// on a roof: a split-system condenser (a box, its fan, a pad); a mast with a dish and a whip aerial
function roofCondenser() {
    const g = mesher();
    g.box(-0.7, 0, -0.55, 0.7, 0.1, 0.55, lin(0x9a968e), M_PLAIN, { back: true });
    g.box(-0.55, 0.1, -0.4, 0.55, 0.95, 0.4, lin(0xd6d6d0), [0.5, 0.3, 0, 0], { back: true });
    g.prism(0, 0.95, 0, 0.3, 0.04, 8, lin(0x2a2c2e), M_STEEL);
    for (const x of [-0.45, 0.45]) g.bar([x, 0.3, 0.4], [x, 0.3, 0.9], 0.04, lin(0x6a6e72), M_STEEL);
    return g.done();
}
function roofMast() {
    const g = mesher();
    g.box(-0.4, 0, -0.4, 0.4, 0.15, 0.4, lin(0x7d8388), M_PLAIN, { back: true });
    g.prism(0, 0.15, 0, 0.05, 4.2, 6, STEEL, M_STEEL);
    g.bar([0, 2.6, 0], [0.35, 2.6, 0], 0.04, STEEL, M_STEEL);
    g.disc(0.35, 2.6, 0.25, 0.4, 10, 0.4, lin(0xe4e4e4), [0.5, 0.2, 0, 0]);
    g.bar([-0.6, 3.6, 0], [0.6, 3.6, 0], 0.03, STEEL, M_STEEL); g.bar([-0.4, 4.0, 0], [0.4, 4.0, 0], 0.03, STEEL, M_STEEL);
    g.box(-0.08, 4.35, -0.08, 0.08, 4.45, 0.08, lin(0xff3020), M_LAMP, { back: true });
    return g.done();
}

export const RP = {};
function register(name, l0) { RP[name] = addPiece(name); KIT_EXTRA.set(name, [l0, l0]); }
// (registered last, when the game starts (main.js, not in Mini): the map's records name kit pieces by number, so these must
// come after every piece the cities add when their modules load, or the cities' pieces would change number)
export function registerR30() {
    if (RP.r30Jamb !== undefined) return;
    register('r30Jamb', jamb());
    register('r30Head', head());
    register('r30Ledge', ledge());
    register('r30Pier', pier());
    register('r30Gutter', gutter());
    register('r30PipeSeg', pipeSeg());
    register('r30PipeShoe', pipeShoe());
    register('r30PipeHead', pipeHead());
    register('r30Awning', winAwning());
    register('r30Hatch', roofHatch());
    register('r30Duct', roofDuct());
    register('r30Gooseneck', gooseneck());
    register('r30Plants', balPlants());
    register('r30Bike', balBike());
    register('r30LaundryA', balLaundry(0.37));
    register('r30LaundryB', balLaundry(0.71));
    register('r30Dish', wallDish());
    register('r30Billboard', wallBillboard());
    register('r30Scaffold', scaffold());
    register('r30Condenser', roofCondenser());
    register('r30Mast', roofMast());
    MITRE.add(RP.r30Ledge); MITRE.add(RP.r30Gutter);
}

// ---------------------------------------------------------------- what a building gets, by city
// awning: share of rendered fronts with window awnings; ledge: share of masonry fronts with a string course at every
// storey; pier: share with corner piers; ducts: share of flat roofs with a duct run; colours: the awnings' cloth (hex)
const FLAVOUR = {
    miami: { dish: 0.06, board: 0.15, scaf: 0.03, awning: 0.45, ledge: 0.35, pier: 0.25, ducts: 0.35, colours: [0x2aa198, 0xe86a92, 0xf2c14e, 0x3a7bd5, 0x6cc4a1] },
    newyork: { dish: 0.1, board: 0.3, scaf: 0.04, awning: 0.06, ledge: 0.75, pier: 0.5, ducts: 0.3, colours: [0x1f4a2c, 0x202020, 0x7a1f1f] },
    atlanta: { dish: 0.1, board: 0.15, scaf: 0.04, awning: 0.15, ledge: 0.55, pier: 0.35, ducts: 0.4, colours: [0x2e5d3a, 0x6b1d2a, 0x2c3e66] },
    losangeles: { dish: 0.08, board: 0.25, scaf: 0.03, awning: 0.35, ledge: 0.3, pier: 0.2, ducts: 0.45, colours: [0xb4532a, 0x3d6b4a, 0xd9a441, 0x8a2b2b] },
    lasvegas: { dish: 0.08, board: 0.35, scaf: 0.03, awning: 0.4, ledge: 0.25, pier: 0.15, ducts: 0.6, colours: [0xb3202a, 0xd4a017, 0x1f5f8b, 0x444444] },
    houston: { dish: 0.12, board: 0.18, scaf: 0.05, awning: 0.2, ledge: 0.5, pier: 0.3, ducts: 0.55, colours: [0x1d2f5a, 0x6b1d2a, 0x2e5d3a] },
};
const RENDERED = new Set([FAC.STUCCO, FAC.HOTEL, FAC.DECO, FAC.HOUSE, FAC.RANCH, FAC.MODERN]);
const MASONRY = new Set([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.CONCRETE, FAC.OFFICE, FAC.STUCCO, FAC.HOTEL, FAC.FACTORY, FAC.HOUSE_BRICK]);
const PIERS = new Set([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.STUCCO, FAC.HOTEL, FAC.CONCRETE, FAC.HOUSE_BRICK]);
const HOME = new Set([FAC.HOUSE, FAC.WOOD, FAC.RANCH, FAC.HOUSE_BRICK]);
const FLAT = new Set([FAC.OFFICE, FAC.CONCRETE, FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.STUCCO, FAC.HOTEL, FAC.MODERN, FAC.DECO, FAC.FACTORY, FAC.STRIP_MALL, FAC.PETROL, FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.DARK_GOLD]);
const STONE = [lin(0xd8d0c0), lin(0xe8e4da), lin(0xbdb6a8), lin(0xf2eee6)];
const PIPES = [lin(0x6a6e72), lin(0xe6e4de), lin(0x2a2c2e), lin(0x8a5a3a)];
const tintOf = (rgb) => rgb.map((v) => Math.min(1.25, v / BASE));

// Window pieces (rules.js calls it for every window it fits, with opts.r30): the frame round a painted window.
// a: the window's middle along the face, yb its foot, hw and hh half its width and height; frame: the frame's colour.
KIT_R30.win = (out, put, b, f, a, yb, hw, hh, frame, s, lintel) => {
    if (!s.frac) return;                  // (the photographic facade paints its own frames and reveals)
    const t = tintOf(frame);
    if (s.frac[0] < 0.45) {
        put(out, b, f, a - hw - 0.03, yb, 0, RP.r30Jamb, 1, 2 * hh, 1, t, { near: true });
        put(out, b, f, a + hw + 0.03, yb, 0, RP.r30Jamb, 1, 2 * hh, 1, t, { near: true });
    }
    if (!lintel && s.frameHex !== 0xe8e2d2) put(out, b, f, a, yb + 2 * hh, 0, RP.r30Head, 2 * hw + 0.17, 1, 1, t, { near: true });
};

// (density) What stands on a balcony (rules.js calls it for every balcony it puts up): y is the balcony's floor, wh the window's hash.
KIT_R30.bal = (out, put, b, f, a, y, hw, wh) => {
    const k = fract(wh * 17.31);
    const piece = k < 0.34 ? RP.r30Plants : k < 0.46 ? RP.r30Bike : k < 0.56 ? RP.r30LaundryA : k < 0.64 ? RP.r30LaundryB : -1;
    if (piece < 0) return;
    const sx = piece === RP.r30Plants || piece === RP.r30LaundryA || piece === RP.r30LaundryB ? Math.min(1.2, (2 * hw + 0.3) / 2) : 1;
    put(out, b, f, a + (piece === RP.r30Bike ? (fract(wh * 5.3) - 0.5) * hw : 0), y + 0.12, 0, piece, sx, 1, 1, piece === RP.r30Bike ? tintOf(CLOTH[Math.floor(fract(wh * 7.7) * CLOTH.length)]) : null, { near: true });
};

// The building's own pieces after the shared ones (rules.js buildingKit, with opts.r30).
KIT_R30.after = (b, front, s, out, put, opts, city) => {
    const st = b.style, seed = b.seed, Hh0 = b.h - b.bury;
    const Hh = opts.height != null ? Math.min(Hh0, opts.height) : Hh0;
    if (Hh < 2.5 || b.w < 2 || b.d < 2) return;
    const whole = Hh >= Hh0 - 0.01;
    const F = FLAVOUR[city] || FLAVOUR.miami;
    const shop = (b.flags & 1) === 1, home = HOME.has(st);
    const inf = FAC_INFO[st] || FAC_INFO[FAC.CONCRETE];
    const key = seedKey(seed);
    const y0 = shop ? SHOP_H : 0;
    const maxY = Math.min(Hh, opts.maxY ?? 26);
    const hgt = Math.max(Hh0 - y0, 0.5);
    const nf = Math.max(1, Math.floor(hgt / inf.floorH + 0.5)), csy = hgt / nf;
    const windows = (s.type === 0 || s.type === 4) && s.win[0] > 0.01;
    // ---- string courses at every storey (and over the shop fronts), on masonry fronts by the city's share
    if (windows && MASONRY.has(st) && !home && fs(seed, 53.9) < F.ledge && Hh >= 7) {
        const stone = tintOf(STONE[Math.floor(fs(seed, 59.1) * STONE.length)]);
        for (let j = shop ? 0 : 1; j < nf; j++) {
            const y = y0 + j * csy - 0.06;
            if (y > maxY || y > Hh - 1) break;
            for (let f = 0; f < 4; f++) { const W = f === 0 || f === 2 ? b.w : b.d; const o = put(out, b, f, W / 2, y, 0, RP.r30Ledge, 1, 1, 1, stone); o.w = W; }
        }
    }
    // ---- corner piers (quoins) up the full height
    if (whole && PIERS.has(st) && fs(seed, 41.3) < F.pier && Hh >= 6) {
        const stone = tintOf(STONE[Math.floor(fs(seed, 47.9) * STONE.length)]);
        for (let f = 0; f < 4; f++) {
            const W = f === 0 || f === 2 ? b.w : b.d;
            if (W < 6) continue;
            for (const a of [0.24, W - 0.24]) put(out, b, f, a, y0, 0, RP.r30Pier, 1, Hh - y0 - (st === FAC.BRICK_RED || st === FAC.BRICK_BROWN || st === FAC.STUCCO || st === FAC.HOTEL ? 0.75 : 0.02), 1, stone);
        }
    }
    // ---- gutters along the eaves of houses and of low flat roofs without a cornice or a coping
    const pipeC = tintOf(PIPES[Math.floor(fs(seed, 67.3) * PIPES.length)]);
    if (whole && home && Hh < 9) {
        for (let f = 0; f < 4; f++) { const W = f === 0 || f === 2 ? b.w : b.d; const o = put(out, b, f, W / 2, Hh, 0, RP.r30Gutter, 1, 1, 1, pipeC, { near: true }); o.w = W; }
    }
    // ---- downpipes: down one corner of each long face (where the photographic facade paints one: bSeed, pbr/facade.js)
    const bSeed = fs(seed, 91.7);
    if (windows && bSeed > 0.3 && Hh >= 3.5) {
        for (let f = 0; f < 4; f++) {
            const W = f === 0 || f === 2 ? b.w : b.d;
            if (W <= 5) continue;
            const a = bSeed < 0.65 ? 0.14 : W - 0.14;
            const top = Math.min(Hh - 0.35, maxY + 8), foot = shop ? SHOP_H : 0;
            if (top - foot < 2) continue;
            put(out, b, f, a, foot, 0, RP.r30PipeShoe, 1, 1, 1, pipeC, { near: true });
            for (let y = foot + 0.4; y < top - 0.3; y += SEG) {
                const o = put(out, b, f, a, y, 0, RP.r30PipeSeg, 1, Math.min(1, (top - y) / SEG), 1, pipeC, { near: true });
                void o;
            }
            put(out, b, f, a, top - 0.02, 0, RP.r30PipeHead, 1, 1, 1, pipeC, { near: true });
        }
    }
    // ---- fabric awnings over the windows of rendered fronts (the sunny cities): the lower storeys only
    if (windows && s.frac && RENDERED.has(st) && fs(seed, 71.9) < F.awning) {
        const cloth = tintOf(lin(F.colours[Math.floor(fs(seed, 79.3) * F.colours.length)]));
        const frac = s.frac;
        if (frac[0] < 0.45) {
            for (let f = 0; f < 4; f++) {
                const W = f === 0 || f === 2 ? b.w : b.d;
                const nb = Math.max(1, Math.floor(W / inf.bayW + 0.5)), csx = W / nb, hw = frac[0] * csx;
                for (let j = 0; j < Math.min(nf, 4); j++) {
                    const yh = y0 + j * csy + frac[2] * csy;
                    if (yh > maxY || yh > Hh - 0.6) break;
                    for (let i = 0; i < nb; i++) {
                        if (hh1(i, j + 40, key + f * 17) < 0.25) continue;      // (not every window: some have it rolled away)
                        put(out, b, f, (i + 0.5) * csx, yh + 0.12, 0, RP.r30Awning, 2 * hw + 0.36, 1, 1, cloth, { near: true });
                    }
                }
            }
        }
    }
    // ---- (density) satellite dishes beside some windows (the lower storeys), by the window's own number
    if (windows && !home && Hh >= 6) {
        const hwF = s.frac ? s.frac[0] : 0.3;
        for (let f = 0; f < 4; f++) {
            const W = f === 0 || f === 2 ? b.w : b.d;
            const nb = Math.max(1, Math.floor(W / inf.bayW + 0.5)), csx = W / nb, hw = s.frac ? hwF * csx : Math.min(s.win[0], csx * 0.5 - 0.3);
            if (csx - 2 * hw < 0.9) continue;      // (no room between the windows)
            for (let j = 0; j < Math.min(nf, 6); j++) {
                const y = y0 + j * csy + csy * 0.55;
                if (y > maxY) break;
                for (let i = 0; i < nb; i++) if (hh1(i, j + 70, key + f * 17) < F.dish) put(out, b, f, (i + 0.5) * csx + hw + (csx * 0.5 - hw) * 0.5, y, 0, RP.r30Dish, 1, 1, 1, null, { near: true });
            }
        }
    }
    // ---- (density) a billboard high on a side wall, facing a street, on some city blocks
    if (whole && !home && Hh >= 12 && fs(seed, 131.7) < F.board) {
        const f = (front + (fs(seed, 137.3) < 0.5 ? 1 : 3)) % 4, W = f === 0 || f === 2 ? b.w : b.d;
        if (W >= 8) {
            const pal = [0xc0392b, 0x1f6fb2, 0xf39c12, 0x16a085, 0x8e44ad, 0xd35400, 0x2c3e50];
            put(out, b, f, W * (0.3 + 0.4 * fs(seed, 139.1)), Hh - 4.2 - (Hh > 20 ? 2 * fs(seed, 149.9) : 0), 0, RP.r30Billboard, 1, 1, 1, tintOf(lin(pal[Math.floor(fs(seed, 151.3) * pal.length)])));
        }
    }
    // ---- (density) a pipe scaffold up part of the front of a few buildings (being repainted)
    if (whole && !home && Hh >= 6 && fs(seed, 157.1) < F.scaf) {
        const W = front === 0 || front === 2 ? b.w : b.d;
        const n = Math.min(6, Math.floor((W - 1) / 2.4)), a0 = (W - n * 2.4) * fs(seed, 163.3), levels = Math.min(4, Math.floor((Hh - 1) / 2));
        for (let j = 0; j < levels; j++) for (let i = 0; i < n; i++) put(out, b, front, a0 + (i + 0.5) * 2.4, j * 2, 0, RP.r30Scaffold, 1, 1, 1, null, { near: true });
    }
    // ---- on a flat roof: a hatch, a duct run, gooseneck vents (by the building's number, away from the edges)
    if (whole && FLAT.has(st) && !home && b.w >= 8 && b.d >= 8 && Hh >= 4) {
        const in1 = (k, span) => (fs(seed, k) - 0.5) * (span - 5);
        // (face 2's frame: a along x from the west corner, z negative into the roof)
        const roof = (a, depth, p, sx, extra) => put(out, b, 2, b.w / 2 + a, Hh, -(b.d / 2 + depth), p, sx, 1, 1, null, extra);
        if (fs(seed, 83.7) < 0.7) roof(in1(87.1, b.w), in1(89.3, b.d), RP.r30Hatch, 1, { near: true });
        if (fs(seed, 97.1) < F.ducts && b.w >= 12) roof(in1(101.3, b.w), in1(103.7, b.d), RP.r30Duct, 1, { near: true });
        const nv = 1 + Math.floor(fs(seed, 107.9) * 3);
        for (let k = 0; k < nv; k++) roof(in1(109.1 + k * 7.3, b.w), in1(113.3 + k * 5.1, b.d), RP.r30Gooseneck, 1, { near: true });
        // (density) split-system condensers in a row, a mast with a dish and a red lamp on some
        const nc = Math.floor(fs(seed, 117.7) * (b.w * b.d > 400 ? 5 : 3));
        const cx = in1(119.3, b.w), cz = in1(121.9, b.d);
        for (let k = 0; k < nc; k++) roof(cx + (k - nc / 2) * 1.6, cz, RP.r30Condenser, 1, { near: true });
        if (fs(seed, 127.1) < 0.3 && Hh >= 10) roof(in1(129.7, b.w), in1(133.1, b.d), RP.r30Mast, 1, null);
    }
};
