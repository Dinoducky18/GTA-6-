// The places people know in Los Angeles (round 21): each an original model made in code from the world's own
// primitives (facade boxes, plain boxes, cylinders, gables: world/lots.js), so that it is drawn in the same
// instanced batches as everything else (no new material, texture or shader). Each stands at its real position
// (data/cities/losangeles.js `landmarks`), has its collision, and is lit at night (flood lights, beacons, lit windows).
// No model, texture or logo is copied from anywhere.
//
// A builder gets ctx = { G, x, z, y, yaw, def }. Everything is laid out in the landmark's own frame: u to its
// right, v towards its front, turned by `yaw` (three.js's turn about the vertical) into the world.

import { LA_SITES } from './sites.js';

const FAC = { GLASS_BLUE: 0, GLASS_TEAL: 1, OFFICE: 2, DARK_GOLD: 3, BRICK_RED: 4, BRICK_BROWN: 5, STUCCO: 6, HOTEL: 7, METAL_SHED: 8, FACTORY: 9, MODERN: 11, CONCRETE: 18, DECO: 27 };
const WHITE = 0xf2eee4, STEEL = 0xc4c9ce, TILE = 0xb0502e, DARK = 0x2a3038, CONC = 0xb8b4aa, SAND = 0xd8c090;
// Downtown's street grid is turned 38 degrees from the compass
export const DT_YAW = -0.663;

// the landmark's own frame
function frame(ctx, yaw = ctx.yaw) {
    const { G, x, z } = ctx, c = Math.cos(yaw), s = Math.sin(yaw);
    const F = {
        G, yaw,
        px: (u, v) => x + u * c + v * s,
        pz: (u, v) => z - u * s + v * c,
        H: (u, v) => G.H(F.px(u, v), F.pz(u, v)),
        // the lowest and the highest ground under a rectangle of the frame
        lo: (u, v, w, d) => Math.min(F.H(u, v), F.H(u - w / 2, v - d / 2), F.H(u + w / 2, v - d / 2), F.H(u - w / 2, v + d / 2), F.H(u + w / 2, v + d / 2)),
        hi: (u, v, w, d) => Math.max(F.H(u, v), F.H(u - w / 2, v - d / 2), F.H(u + w / 2, v - d / 2), F.H(u - w / 2, v + d / 2), F.H(u + w / 2, v + d / 2)),
        // a plain box: bottom at y, w along u, d along v; turn: an extra turn of its own
        box(u, y, v, w, h, d, color, opt = {}) {
            const r = yaw + (opt.turn || 0);
            G.plain(F.px(u, v), y, F.pz(u, v), w, h, d, color, { rot: r, asIs: true, collide: !!opt.collide, a: -r });
        },
        // a facade box (windows, lit at night), turned with the frame; from ground g up h
        fac(u, v, w, d, g, h, style, opt = {}) {
            const b = G.box(F.px(u, v), F.pz(u, v), w, d, g, h, style, opt.flags || 0, { bury: opt.bury ?? 3, tint: opt.tint ?? 1, collide: false });
            b.rot = yaw;
            G.C.cols.push({ t: 'obb', x: b.x, z: b.z, hx: w / 2, hz: d / 2, a: -yaw, y0: g - (opt.bury ?? 3), y1: g + h });
            return b;
        },
        cyl(u, y, v, r, h, color, opt = {}) { G.C.cyl.push({ x: F.px(u, v), y, z: F.pz(u, v), r, h, color, kind: opt.kind || 0 }); if (opt.collide) G.C.cols.push({ t: 'circle', x: F.px(u, v), z: F.pz(u, v), r, y0: y, y1: y + h }); },
        // a dome as a stack of rings
        dome(u, y, v, R, color, n = 7) { for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI / 2, a1 = (k + 1) / n * Math.PI / 2; F.cyl(u, y + R * Math.sin(a0), v, R * Math.cos(a0), R * (Math.sin(a1) - Math.sin(a0)) + 0.02, color); } },
        // a stepped pyramid
        zig(u, y, v, w0, w1, h, n, color) { for (let k = 0; k < n; k++) { const w = w0 + (w1 - w0) * k / (n - 1); F.box(u, y + h * k / n, v, w, h / n + 0.02, w, color); } },
        gable(u, v, w, d, y, h, color, turn = 0) { G.gable(F.px(u, v), F.pz(u, v), w, d, y, h, yaw + turn, color); },
        light(u, y, v, kind = 'flood', extra) { G.C.lights.push({ x: F.px(u, v), y, z: F.pz(u, v), kind, gy: F.H(u, v), ...(extra || {}) }); },
        tree(u, v, type, s = 1) { G.tree(F.px(u, v), F.pz(u, v), type, s); },
        // the map's own plain buildings on this piece of ground are left out (the landmark stands there instead):
        // out of the region's chunk lists and out of the far skyline. Only the data in memory is touched.
        clear(u, v, w, d) {
            const M = G.plan.miami; if (!M || !M.data || !M.data.bld) return;
            const B = M.data.bld, hit = new Set();
            for (let i = 0; i < B.n; i++) {
                const dx = M.x0 + B.x[i] - x, dz = M.z0 + B.z[i] - z; if (Math.abs(dx) + Math.abs(dz) > w + d + 400) continue;
                const lu = dx * c - dz * s, lv = dx * s + dz * c;
                if (Math.abs(lu - u) < w / 2 && Math.abs(lv - v) < d / 2) { hit.add(i); B.h[i] = 0; }
            }
            if (hit.size && M.chunks) for (const ch of M.chunks.values()) if (ch.bld.some((i) => hit.has(i))) ch.bld = ch.bld.filter((i) => !hit.has(i));
        },
        mark(u, v, w, d) { const e = (Math.abs(c) * w + Math.abs(s) * d) / 2, f = (Math.abs(s) * w + Math.abs(c) * d) / 2; G.mark(F.px(u, v) - e, F.pz(u, v) - f, F.px(u, v) + e, F.pz(u, v) + f, 2); },
        // a wall that follows an arc (centre cu, cv; radius R; from angle a0 to a1), its top rising from h0 to h1
        arcWall(cu, cv, R, a0, a1, y, h0, h1, t, color, n = 6, collide = false) {
            for (let k = 0; k < n; k++) {
                const am = a0 + (a1 - a0) * (k + 0.5) / n, len = Math.abs(a1 - a0) / n * R + 0.3;
                const hh = h0 + (h1 - h0) * (k + 0.5) / n;
                F.box(cu + Math.cos(am) * R, y, cv + Math.sin(am) * R, len, hh, t, color, { turn: -am - Math.PI / 2, collide });
            }
        },
    };
    return F;
}

// ------------------------------------------------------------------ the Hollywood Sign
// Nine white letters about 14 m tall on the south face of Mount Lee, each standing on its own piece of the
// slope on steel posts, and the radio mast on the summit behind.
const FONT = {
    H: ['110011', '110011', '110011', '111111', '110011', '110011', '110011'],
    O: ['011110', '110011', '110011', '110011', '110011', '110011', '011110'],
    L: ['110000', '110000', '110000', '110000', '110000', '110000', '111111'],
    Y: ['110011', '110011', '011110', '001100', '001100', '001100', '001100'],
    W: ['1100011', '1100011', '1100011', '1101011', '1111111', '1110111', '1100011'],
    D: ['111110', '110011', '110011', '110011', '110011', '110011', '111110'],
};
function hollywoodSign(ctx) {
    const F = frame(ctx), PX = 1.55, PY = 1.95, PITCH = 12.9, word = 'HOLLYWOOD';
    F.clear(0, 0, 130, 24);
    const u0 = -(word.length - 1) * PITCH / 2;
    LA_SITES.SIGN.length = 0;
    for (let n = 0; n < word.length; n++) {
        const rows = FONT[word[n]], cu = u0 + n * PITCH;
        // (the letters step in and out a little, as on the hill)
        const cv = [0, 1.5, 3, 2, 0, -1, 1, 2.5, 1][n];
        const g = F.lo(cu, cv, 9.5, 1) - 0.3;      // (round 22: the letters stand in the slope; they hung a metre above it)
        let r0 = 0;
        while (r0 < 7) {
            let r1 = r0; while (r1 + 1 < 7 && rows[r1 + 1] === rows[r0]) r1++;
            const row = rows[r0], hh = (r1 - r0 + 1) * PY, y = g + (6 - r1) * PY;
            let c0 = 0; const NC = row.length;
            while (c0 < NC) {
                if (row[c0] !== '1') { c0++; continue; }
                let c1 = c0; while (c1 + 1 < NC && row[c1 + 1] === '1') c1++;
                const su = cu + ((c0 + c1 + 1) / 2 - NC / 2) * PX, sw = (c1 - c0 + 1) * PX;
                F.box(su, y, cv, sw, hh + 0.01, 0.5, 0xf6f6f2, { collide: true });
                // (round 23: the stroke's front face, for the lit letters at night: world/cities/losangeles/runtime.js)
                LA_SITES.SIGN.push({ x: F.px(su, cv + 0.29), y: y + hh / 2, z: F.pz(su, cv + 0.29), w: sw, h: hh, yaw: F.yaw });
                c0 = c1 + 1;
            }
            r0 = r1 + 1;
        }
        // the steel behind (round 23: no flood light at the foot any more: its pool on the slope read as a white haze, and the
        // letters now light themselves)
        for (const du of [-3.9, 3.9]) F.cyl(cu + du, F.H(cu + du, cv - 0.4) - 0.5, cv - 0.4, 0.16, g + 12.6 - F.H(cu + du, cv - 0.4), 0x6a6e70, { kind: 3 });
        F.mark(cu, cv, 10, 4);
    }
    // the mast on the summit
    const mu = 10, mv = -70, mg = F.H(mu, mv);
    F.box(mu, mg, mv, 9, 4, 7, 0xd8d4c8, { collide: true });
    F.cyl(mu, mg + 4, mv, 0.9, 46, 0xc8302a, { kind: 3, collide: false });
    for (let k = 1; k <= 3; k++) F.light(mu, mg + 4 + k * 15, mv, 'beacon');
}

// ------------------------------------------------------------------ Griffith Observatory
// A long white Art Deco building on the shoulder of the hill: the big dark dome in the middle, a small dome at
// each end, the lawn with its monument on the north side, the terraces looking over the basin on the south.
function observatory(ctx) {
    const F = frame(ctx), g = F.lo(0, 0, 96, 30), DOME = 0x2e3a36;
    F.clear(0, 2, 110, 64);
    F.fac(0, 0, 92, 17, g, 9.5, FAC.MODERN, { bury: 14, tint: 1.1 });
    F.box(0, g + 9.5, 0, 93, 0.9, 18, WHITE);
    // the rotunda and the great dome
    F.fac(0, 2, 30, 28, g, 12, FAC.MODERN, { bury: 14, tint: 1.1 });
    F.box(0, g + 12, 2, 31, 0.8, 29, WHITE);
    F.cyl(0, g + 12.8, 2, 12.6, 3.4, WHITE);
    F.dome(0, g + 16.2, 2, 12, DOME, 8);
    F.cyl(0, g + 28.2, 2, 0.5, 2.4, 0x8a7a50, { kind: 3 });
    // the end domes (the telescope and the coelostat)
    for (const s of [-1, 1]) {
        F.fac(s * 40, 5, 14, 20, g, 10.5, FAC.MODERN, { bury: 14, tint: 1.1 });
        F.cyl(s * 40, g + 10.5, 7, 5.6, 2.6, WHITE);
        F.dome(s * 40, g + 13.1, 7, 5.2, DOME, 6);
        // the walk round the roof
        F.box(s * 22, g + 9.5, 9, 24, 1.1, 0.4, WHITE);
    }
    // the entrance (north), its bronze doors and steps
    F.box(0, g, -13.5, 16, 10.5, 3, WHITE, { collide: true });
    F.box(0, g, -15.2, 6, 6.5, 0.4, 0x5a4a30);
    F.box(0, g - 0.6, -17.5, 22, 0.9, 5, CONC);
    // the south terraces: a round promenade under the dome
    F.cyl(0, g - 14, 17, 17, 14.4, WHITE, { collide: true });
    F.arcWall(0, 17, 16.8, 0, Math.PI, g + 0.4, 1.1, 1.1, 0.35, WHITE, 10);
    // the lawn, the monument to the astronomers, lamps
    const lg = F.H(0, -62);
    F.box(0, lg, -62, 2.6, 1.6, 2.6, CONC, { collide: true });
    F.box(0, lg + 1.6, -62, 1.8, 10.5, 1.8, WHITE, { collide: true });
    F.cyl(0, lg + 12.1, -62, 0.9, 1.4, 0x8a7a50);
    for (const s of [-1, 1]) for (const v of [-25, -45, -65, -85]) { F.light(s * 16, F.H(s * 16, v) + 4, v, 'lamp', { small: true }); F.cyl(s * 16, F.H(s * 16, v), v, 0.09, 4, 0x3a3a3a, { kind: 3 }); }
    for (const [u, v] of [[-30, 22], [30, 22], [-46, -14], [46, -14], [0, -24]]) F.light(u, g + 1, v, 'flood');
    F.light(0, g + 31, 2, 'beacon');
    F.mark(0, 4, 100, 46);
    F.mark(0, -60, 40, 70);
    try { G_pad(F, 0, -120, 60, 40); } catch (e) { /* no room for the car park: left out */ }
}
const G_pad = (F, u, v, w, d) => { const x = F.px(u, v), z = F.pz(u, v); if (Math.abs(F.hi(u, v, w, d) - F.lo(u, v, w, d)) < 6) F.G.pad(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 'parking', true); };

// ------------------------------------------------------------------ the Downtown towers
// The round-topped tall one: a pale shaft of setbacks, round shoulders on its four sides, a glass crown lit at night.
function crownTower(ctx) {
    const F = frame(ctx, DT_YAW), g = F.lo(0, 0, 50, 50), STONE = 0xcfc8ba, GLASS = 0x9fc4d4;
    F.clear(0, 0, 64, 60);
    F.fac(0, 0, 58, 54, g, 9, FAC.CONCRETE, { flags: 1, bury: 6 });
    F.fac(0, 0, 44, 44, g + 9, 166, FAC.OFFICE, { bury: 0, tint: 1.12 });
    F.fac(0, 0, 38, 38, g + 175, 58, FAC.OFFICE, { bury: 0, tint: 1.12 });
    F.fac(0, 0, 32, 32, g + 233, 44, FAC.GLASS_TEAL, { bury: 0, tint: 1.1 });
    // the round shoulders
    for (const [u, v] of [[22, 0], [-22, 0], [0, 22], [0, -22]]) { F.cyl(u, g + 9, v, 9.5, 190, STONE); F.cyl(u, g + 199, v, 8, 52, STONE); F.cyl(u, g + 251, v, 6.5, 24, GLASS); }
    // the crown
    F.cyl(0, g + 277, 0, 17.5, 20, GLASS);
    F.cyl(0, g + 297, 0, 18.3, 1.2, 0xe8e4d8);
    F.cyl(0, g + 298.2, 0, 14.5, 8, GLASS);
    F.cyl(0, g + 306.2, 0, 11, 1, 0x5a5e62);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; F.light(Math.cos(a) * 18.4, g + 296, Math.sin(a) * 18.4, 'beacon'); }
    F.light(0, g + 309, 0, 'beacon');
    for (const [u, v] of [[34, 34], [-34, 34], [34, -34], [-34, -34]]) F.light(u, g + 1, v, 'flood');
    F.mark(0, 0, 60, 56);
}
// The newest and tallest: a glass slab with a sloped sail of a top and a spire.
function sailTower(ctx) {
    const F = frame(ctx, DT_YAW), g = F.lo(0, 0, 50, 34);
    F.clear(0, 0, 76, 60);
    F.fac(0, 0, 64, 46, g, 22, FAC.GLASS_TEAL, { flags: 1, bury: 6 });
    F.fac(0, 0, 44, 28, g + 22, 232, FAC.GLASS_BLUE, { bury: 0, tint: 1.05 });
    // the sail: steps rising to one end
    for (let k = 0; k < 6; k++) F.fac(-k * 3.6, 0, 44 - k * 7.2, 26, g + 254 + k * 5.5, 5.6, FAC.GLASS_BLUE, { bury: 0, tint: 1.1 });
    F.cyl(-17, g + 287, 0, 1.1, 30, 0xd8dce0, { kind: 3 });
    F.cyl(-17, g + 317, 0, 0.45, 18, 0xd8dce0, { kind: 3 });
    for (const y of [296, 316, 334]) F.light(-17, g + y, 0, 'beacon');
    for (const [u, v] of [[26, 18], [-26, 18], [26, -18], [-26, -18]]) F.light(u, g + 23, v, 'flood');
    F.mark(0, 0, 66, 48);
}
// City Hall: the white tower of 1928, a stepped pyramid on its head and a beacon on top.
function cityHall(ctx) {
    // (round 22: the long side runs along Spring and Main Streets, as it does in life; it lay across the block and stood in Main Street.
    // S: the frame of the steps and the forecourt, facing Spring Street; F: the building's own, a quarter turn from it)
    const S = frame(ctx, DT_YAW), F = frame(ctx, DT_YAW + Math.PI / 2), g = S.lo(0, 0, 60, 120), W = 0xece8dc;
    F.clear(0, 0, 136, 72);
    F.fac(0, 0, 128, 62, g, 17, FAC.MODERN, { bury: 8, tint: 1.14 });
    F.box(0, g + 17, 0, 129, 0.9, 63, W);
    F.fac(0, 0, 64, 44, g + 17.9, 26, FAC.MODERN, { bury: 0, tint: 1.14 });
    F.box(0, g + 43.9, 0, 65, 0.8, 45, W);
    F.fac(0, 0, 24, 24, g + 44.7, 56, FAC.MODERN, { bury: 0, tint: 1.16 });
    // the colonnade under the pyramid
    F.box(0, g + 100.7, 0, 25.5, 1.2, 25.5, W);
    F.box(0, g + 101.9, 0, 17, 13, 17, 0xd8d2c2);
    for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) { F.box(k * 4.6, g + 101.9, s * 10.4, 1.5, 13, 1.5, W); F.box(s * 10.4, g + 101.9, k * 4.6, 1.5, 13, 1.5, W); }
    F.box(0, g + 114.9, 0, 24, 1.2, 24, W);
    F.zig(0, g + 116.1, 0, 21, 5, 18, 7, W);
    F.cyl(0, g + 134.1, 0, 0.5, 4.5, 0xc8c8c8, { kind: 3 });
    F.light(0, g + 139, 0, 'beacon');
    // the steps on the Spring Street side and the forecourt
    S.box(0, g - 0.4, 36, 40, 1.2, 10, CONC, { collide: true });
    for (const [u, v] of [[70, 36], [-70, 36], [70, -36], [-70, -36], [20, 30], [-20, 30], [20, -30], [-20, -30]]) F.light(u, g + 1, v, 'flood');
    for (const [u, v] of [[14, 14], [-14, 14], [14, -14], [-14, -14]]) F.light(u, g + 46, v, 'flood');
    F.mark(0, 0, 132, 84);
}

// ------------------------------------------------------------------ the concert hall of curved steel
// A box of a hall wrapped in tall curved sails of brushed steel that lean round it like a pile of sheet music.
function concertHall(ctx) {
    const F = frame(ctx, DT_YAW);
    F.clear(0, 0, 98, 80);
    const g = F.lo(0, 0, 90, 70), S2 = 0xd2d6da, S3 = 0xb8bec4, S4 = 0xdadde0;
    F.box(0, g, 0, 92, 1.4, 74, 0xd0c8b8, { collide: true });     // (the garden terrace it stands on)
    // the hall itself: a steel box, hardly seen behind the sails
    F.box(0, g + 1.4, 0, 44, 22, 30, STEEL, { collide: true });
    F.box(0, g + 23.4, 0, 30, 6, 20, S3);
    F.fac(-30, -22, 22, 18, g, 14, FAC.CONCRETE, { bury: 6, tint: 1.1 });      // the offices at the back
    const y0 = g + 1.4;
    // a sail: a wall along an arc, its top rising from h0 to h1
    const sail = (cu, cv, R, a0, a1, h0, h1, col = STEEL) => F.arcWall(cu, cv, R, a0, a1, y0, h0, h1, 1.0, col, 7, true);
    // a petal: three sails one inside the other, each taller, so the form leans in as it rises
    const petal = (cu, cv, R, a0, a1, h0, h1, col = STEEL) => { for (let k = 0; k < 3; k++) F.arcWall(cu, cv, R - k * 2.6, a0 + k * 0.05, a1 - k * 0.05, y0, h0 + k * 4.5, h1 + k * 4.5, 1.0, k === 1 ? S2 : col, 7, k === 0); };
    // the front (the Grand Avenue side: v > 0): the tall bows over the entrance
    petal(-14, 30, 26, -2.5, -1.1, 14, 30);
    petal(16, 34, 30, -2.2, -0.8, 28, 12, S2);
    sail(2, 44, 22, -2.0, -1.0, 20, 26, S4);
    petal(-34, 6, 20, -1.2, 0.4, 16, 28, S3);
    petal(34, 2, 22, 2.6, 4.2, 26, 14);
    // the back and the sides
    petal(-22, -24, 24, 0.6, 2.0, 18, 28, S2);
    petal(20, -26, 26, 1.0, 2.5, 28, 16);
    sail(-40, -14, 16, -0.4, 1.2, 12, 22, S4);
    sail(40, -16, 18, 1.9, 3.4, 24, 12, S3);
    // over the hall: the big curved roofs, bowing up from each end
    petal(0, -34, 40, 0.95, 2.2, 30, 38, S2);
    petal(0, 34, 40, -2.2, -0.95, 36, 30);
    sail(-26, 0, 14, -0.9, 0.9, 30, 34, S4);
    sail(26, 0, 14, 2.25, 4.05, 34, 30, S4);
    // the bowed prow at the corner
    petal(40, 30, 14, -3.6, -1.6, 10, 24, S4);
    for (const [u, v] of [[-44, 40], [0, 46], [44, 40], [-46, -36], [46, -36], [0, -44]]) F.light(u, g + 2.4, v, 'flood');
    F.mark(0, 0, 96, 78);
}

// ------------------------------------------------------------------ the record company's round tower
// Thirteen round floors under wide sun shades, like a stack of records on a spindle, a spire with a red light.
function recordTower(ctx) {
    const F = frame(ctx), g = F.lo(0, 0, 40, 30);
    F.clear(0, 4, 46, 42);
    F.fac(0, 10, 40, 22, g, 5.2, FAC.MODERN, { flags: 1, bury: 4 });
    F.cyl(0, g - 3, 0, 13.4, 8.4, 0xe6e2d8, { collide: true });
    for (let k = 0; k < 13; k++) {
        const y = g + 5.4 + k * 3.2;
        F.cyl(0, y, 0, 13.4, 1.35, 0xe8e4da);
        F.cyl(0, y + 1.35, 0, 13.25, 1.5, 0x2c3a48);
        F.cyl(0, y + 2.85, 0, 15.3, 0.35, 0xf4f2ea);
    }
    const top = g + 5.4 + 13 * 3.2;
    F.cyl(0, top, 0, 13.4, 1.6, 0xe8e4da);
    F.cyl(0, top + 1.6, 0, 6, 4, 0xd8d4ca);
    F.cyl(0, top + 5.6, 0, 0.55, 20, 0xd0d0d0, { kind: 3 });
    F.light(0, top + 26, 0, 'beacon');
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6; F.light(Math.cos(a) * 20, g + 1, Math.sin(a) * 20, 'flood'); }
    F.mark(0, 4, 42, 36);
}

// ------------------------------------------------------------------ Hollywood Boulevard
// The stars in the pavement (a square of dark terrazzo with a coral star and a brass middle, every few metres
// on both pavements from Highland to Vine and a little beyond), tall thin palms at the kerb, old lamps.
function boulevard(ctx) {
    const { G, x, z } = ctx, plan = G.plan;
    const LEN = 1750, STEP = 9;
    let n = 0;
    for (let t = -LEN / 2; t <= LEN / 2; t += STEP) {
        const px = x + t, nr = plan.nearestRoad(px, z, 45);
        if (!nr || !nr.edge) continue;
        const e = nr.edge, a = plan.nodes[e.a], b = plan.nodes[e.b];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
        if (Math.abs(dx / l) < 0.8) continue;          // (the boulevard itself, not a cross street)
        // (not on a junction)
        if ([a, b].some((nd) => nd.junction && Math.hypot(nd.x - nr.x, nd.z - nr.z) < Math.max(nd.hx || 9, nd.hz || 9) + 3)) continue;
        const half = [18.4, 11.6, 6, 8, 17, 6, 8.4][e.cls] / 2, ox = -dz / l, oz = dx / l;
        for (const s of [-1, 1]) {
            // (the pavement's top is 0.18 m above the street's own line: world/roads.js)
            const sx = nr.x + ox * s * (half + 1.9), sz = nr.z + oz * s * (half + 1.9), y = plan.edgeHeight(e, Math.max(0, Math.min(1, nr.t ?? 0.5))) + 0.185;
            const rot = Math.atan2(-dz, dx);
            G.plain(sx, y, sz, 1.7, 0.02, 1.7, 0x34343a, { rot, asIs: true });
            G.plain(sx, y + 0.02, sz, 1.05, 0.015, 1.05, 0xe08a80, { rot: rot + Math.PI / 4, asIs: true });
            G.plain(sx, y + 0.035, sz, 1.05, 0.012, 1.05, 0xe08a80, { rot, asIs: true });
            G.plain(sx, y + 0.047, sz, 0.34, 0.012, 0.34, 0xd8b050, { rot, asIs: true });
            if (n % 3 === 0) { const tx = nr.x + ox * s * (half + 0.9), tz = nr.z + oz * s * (half + 0.9); if (!G.isOcc(tx, tz)) G.tree(tx, tz, G.TREE.PALM, 1.55 + 0.25 * ((n * 7 + (s > 0 ? 3 : 0)) % 5) / 5); }
        }
        n++;
    }
}
// The Chinese picture palace: a forecourt between two wings, two red columns, a tall bronze-green roof.
function chineseTheatre(ctx) {
    const F = frame(ctx), g = F.lo(0, 0, 50, 60), RED = 0xb02a20, JADE = 0x4a7a68, GREY = 0x8a8478;
    F.clear(0, -16, 50, 78);
    F.fac(0, -32, 44, 40, g, 17, FAC.CONCRETE, { bury: 4, tint: 0.95 });       // the auditorium behind
    for (const s of [-1, 1]) { F.box(s * 17, g, -2, 9, 12, 22, GREY, { collide: true }); F.box(s * 17, g + 12, -2, 10, 0.8, 23, JADE); F.cyl(s * 6.2, g, 2, 1.25, 14, RED, { collide: true }); F.cyl(s * 6.2, g + 14, 2, 1.6, 0.8, 0xd8b050); }
    F.box(0, g, -11, 25, 15, 3, GREY, { collide: true });
    F.box(0, g, -9.3, 8, 7, 0.4, RED);
    F.box(0, g + 14.8, -2, 17, 1.2, 14, 0x3a5a4c);
    F.gable(0, -3, 19, 16, g + 16, 12, JADE);
    F.box(0, g + 9, -9.2, 5, 5, 0.3, 0xd8b050);          // (the bronze dragon panel)
    // the forecourt: pale slabs, a few darker ones (the hand and foot prints)
    F.box(0, g - 0.2, 4, 25, 0.36, 14, 0xcfc8b8);
    for (let k = 0; k < 14; k++) F.box(-10 + (k % 7) * 3.3, g + 0.16, 1 + Math.floor(k / 7) * 5, 1.5, 0.02, 1.1, 0x9a9488);
    for (const s of [-1, 1]) { F.light(s * 9, g + 1, 10, 'flood'); F.light(s * 6.2, g + 15.4, 2, 'lamp', { small: true }); }
    F.mark(0, -14, 48, 70);
}
// The Egyptian picture palace: a long open court of palms leading to four fat columns.
function egyptianTheatre(ctx) {
    const F = frame(ctx), g = F.lo(0, 0, 40, 80);
    F.clear(0, -22, 42, 96);
    F.fac(0, -44, 34, 40, g, 13, FAC.STUCCO, { bury: 4, tint: 1.06 });
    F.box(0, g + 13, -44, 35, 1.4, 41, SAND);
    for (let k = 0; k < 4; k++) { const u = -9 + k * 6; F.cyl(u, g, -21.5, 1.35, 10, SAND, { collide: true }); F.cyl(u, g + 10, -21.5, 1.7, 0.9, 0xc8503a); }
    F.box(0, g + 10.9, -21.5, 26, 2.2, 4, SAND);
    F.box(0, g + 13.1, -21.5, 27, 0.5, 4.6, 0x3a7a8a);
    for (const s of [-1, 1]) { F.box(s * 13, g, 2, 1, 6.5, 44, SAND, { collide: true }); for (const v of [-10, 2, 14]) F.tree(s * 8.5, v, F.G.TREE.PALM, 1.25); }
    F.box(0, g - 0.2, 2, 25, 0.36, 44, 0xd8ceb4);
    for (const s of [-1, 1]) { F.light(s * 6, g + 1, -14, 'flood'); F.light(s * 11, g + 5, 20, 'lamp', { small: true }); }
    F.mark(0, -20, 38, 90);
}
// The Art Deco picture palace at Hollywood and Vine: a stepped front, a marquee, a tall blade sign.
function pantages(ctx) {
    const F = frame(ctx), g = F.lo(0, 0, 40, 50);
    F.clear(0, -25, 46, 60);
    F.fac(0, -26, 40, 50, g, 19, FAC.DECO, { flags: 1, bury: 4, tint: 1.0 });
    F.box(0, g + 19, -3, 26, 3.5, 4, 0xd8d0c0); F.box(0, g + 22.5, -3, 16, 3, 3.6, 0xd8d0c0); F.box(0, g + 25.5, -3, 8, 2.5, 3.2, 0xd8d0c0);
    F.box(0, g + 4.2, 1.6, 20, 1.3, 5.2, 0x2a2a30);        // the marquee
    F.box(0, g + 4.4, 4.3, 20.2, 0.9, 0.2, 0xf0d890);
    F.box(11.5, g + 5.5, 0.2, 1.3, 15.5, 2.6, 0xb02a20);        // the blade sign (round 22: on the wall and the marquee; it hung clear of both)
    F.box(11.5, g + 6.4, 1.55, 0.5, 14.2, 0.12, 0xf0d890);
    for (const u of [-7, 0, 7]) F.light(u, g + 4, 2.4, 'canopy');
    F.light(11.5, g + 21.5, 0.2, 'beacon');
    F.mark(0, -24, 42, 56);
}

// ------------------------------------------------------------------ Dodger Stadium
// A ball park cut into the hill: a horseshoe of four coloured decks round home plate, two low pavilions with
// folded roofs beyond the outfield, light towers, the field. v > 0 is towards home plate.
function stadium(ctx) {
    const F = frame(ctx);
    // (the park is cut into the hill: the field lies at the highest ground under it and everything reaches down to the rest)
    let top = -1e9; for (let a = 0; a < 24; a++) for (const r of [0, 40, 78]) top = Math.max(top, F.H(Math.cos(a / 24 * 6.283) * r, 18 + Math.sin(a / 24 * 6.283) * r));
    const g = top + 0.3, DEEP = 40;
    F.clear(0, 0, 240, 240);
    const GRASS = 0x3f8a3c, DIRT = 0xb8865a, DECKS = [0xe8c040, 0xe89a50, 0x4ab0a8, 0x6aa8d8];
    // the field: grass, the infield diamond, the warning track
    F.cyl(0, g - DEEP, 18, 92, DEEP + 0.1, 0xa07850, { collide: true });
    F.cyl(0, g + 0.1, 18, 74, 0.06, GRASS);
    F.box(0, g + 0.16, 42, 27.4, 0.05, 27.4, DIRT, { turn: Math.PI / 4 });
    F.box(0, g + 0.21, 42, 18, 0.03, 18, GRASS, { turn: Math.PI / 4 });
    F.cyl(0, g + 0.2, 42, 2.7, 0.08, DIRT);
    // the decks round home plate (home is at v = +61)
    const hv = 61;
    for (let k = 0; k < 4; k++) {
        const R = 30 + k * 13, dtop = 5 + k * 7.5, a0 = -0.42 - k * 0.05, a1 = Math.PI + 0.42 + k * 0.05, nseg = 20;
        for (let q = 0; q < nseg; q++) {
            const am = a0 + (a1 - a0) * (q + 0.5) / nseg, len = (a1 - a0) / nseg * (R + 6.5) + 0.4;
            F.box(Math.cos(am) * (R + 6.5), g - DEEP, hv - 22 + Math.sin(am) * (R + 6.5), len, dtop + DEEP, 13, DECKS[k], { turn: -am - Math.PI / 2, collide: k === 0 || k === 3 });
        }
        // the back wall and the roof over the top deck
        if (k === 3) for (let q = 0; q < nseg; q++) {
            const am = a0 + (a1 - a0) * (q + 0.5) / nseg, len = (a1 - a0) / nseg * (R + 14) + 0.4;
            F.box(Math.cos(am) * (R + 13.4), g - DEEP, hv - 22 + Math.sin(am) * (R + 13.4), len, dtop + 7 + DEEP, 1, 0xd8d4c8, { turn: -am - Math.PI / 2 });
            F.box(Math.cos(am) * (R + 9), g + dtop + 6.4, hv - 22 + Math.sin(am) * (R + 9), len, 0.5, 10, 0xe8e6e0, { turn: -am - Math.PI / 2 });
        }
    }
    // the outfield pavilions with their folded roofs, and the two six-sided scoreboards
    for (const s of [-1, 1]) {
        const cu = s * 52, cv = -50, tn = s * 0.62;
        F.box(cu, g - DEEP, cv, 62, 6 + DEEP, 14, 0x4a7ab0, { turn: tn, collide: true });
        for (let q = -3; q <= 3; q++) F.gable(cu + Math.cos(tn) * q * 8.6, cv - Math.sin(tn) * q * 8.6, 8.6, 16, g + 6, 2.2, 0xe8e6e0, tn);
        for (let q = -3; q <= 3; q += 2) 
        F.cyl(s * 70, g, -74, 0.7, 16, 0x8a8e92, { kind: 3, collide: true });
        F.box(s * 70, g + 14, -74, 15, 9, 1.2, 0x1c2028, { turn: s * 0.5 });
        F.box(s * 70, g + 23, -74, 9, 2, 1.2, 0x1c2028, { turn: s * 0.5 });
        F.box(s * 70, g + 12, -74, 9, 2, 1.2, 0x1c2028, { turn: s * 0.5 });
    }
    // the light towers
    for (let k = 0; k < 6; k++) {
        const a = -0.5 + k * (Math.PI + 1.0) / 5, R = 96, u = Math.cos(a) * R, v = hv - 22 + Math.sin(a) * R, tg = F.H(u, v);
        F.cyl(u, tg, v, 0.8, 44, 0x9a9ea2, { kind: 3, collide: true });
        F.box(u, tg + 40, v, 9, 5, 1, 0xdadada, { turn: -a - Math.PI / 2 });
        F.light(u * 0.9, tg + 42, (v - hv + 22) * 0.9 + hv - 22, 'flood');
    }
    for (const [u, v] of [[0, 20], [-30, 0], [30, 0], [0, -30], [0, 50]]) F.light(u, g + 18, v, 'flood');
    // the car parks round it
    for (const [u, v, w, d] of [[0, 165, 220, 60], [-150, 30, 60, 180], [150, 30, 60, 180]]) { try { G_pad(F, u, v, w, d); } catch (e) { /* left out */ } }
    F.mark(0, 0, 200, 200);
}

// ------------------------------------------------------------------ Union Station
// White walls and red tile: the long waiting hall, the clock tower, arcades and a palm court in front, the
// platform roofs behind. v > 0 is the front (Alameda Street).
function unionStation(ctx) {
    const F = frame(ctx), g = F.lo(0, 0, 150, 60);
    F.clear(0, 6, 166, 78); F.clear(0, -66, 158, 86);
    // the waiting hall (across) and the ticket hall (towards the street)
    F.fac(0, -6, 78, 24, g, 17, FAC.STUCCO, { bury: 4, tint: 1.16 });
    F.gable(0, -6, 80, 26, g + 17, 6.5, TILE);
    F.fac(-16, 16, 24, 40, g, 15, FAC.STUCCO, { bury: 4, tint: 1.16 });
    F.gable(-16, 16, 26, 42, g + 15, 5.5, TILE, Math.PI / 2);
    // the entrance arch
    F.box(-16, g, 36.4, 14, 12, 1, WHITE, { collide: true });
    F.box(-16, g, 36.95, 7, 9, 0.3, 0x3a3028);
    // the clock tower
    F.box(4, g, 20, 9.5, 36, 9.5, WHITE, { collide: true });
    for (const [du, dv] of [[0, 4.8], [0, -4.8], [4.8, 0], [-4.8, 0]]) F.box(4 + du, g + 27, 20 + dv, du ? 0.2 : 3.4, 3.4, dv ? 0.2 : 3.4, 0x2a2a2e);
    F.box(4, g + 36, 20, 10.6, 0.8, 10.6, WHITE);
    F.zig(4, g + 36.8, 20, 9.6, 1.2, 7, 6, TILE);
    F.light(4, g + 44.5, 20, 'beacon');
    // the arcades and the south wing
    for (const s of [-1, 1]) { F.fac(s * 58, 2, 38, 12, g, 7.5, FAC.STUCCO, { bury: 4, tint: 1.16 }); F.gable(s * 58, 2, 40, 14, g + 7.5, 3.2, TILE); }
    F.fac(34, 22, 30, 12, g, 7.5, FAC.STUCCO, { bury: 4, tint: 1.16 }); F.gable(34, 22, 32, 14, g + 7.5, 3.2, TILE);
    // the palm court
    for (const [u, v] of [[14, 40], [26, 40], [38, 40], [50, 40], [-40, 30], [-52, 30], [-64, 30], [20, 50], [44, 50]]) F.tree(u, v, F.G.TREE.PALM, 1.5);
    F.box(20, g - 0.2, 44, 70, 0.34, 22, 0xd4c8ac);
    // the platforms behind: long roofs on posts
    for (let k = 0; k < 6; k++) {
        const v = -34 - k * 13;
        F.box(0, g + 4.6, v, 150, 0.35, 6, 0xb8bcc0);
        F.box(0, g, v, 150, 0.9, 4.4, CONC);
        for (let q = -6; q <= 6; q++) F.cyl(q * 12, g, v, 0.22, 4.6, 0x5a5e62, { kind: 3 });
        for (const q of [-4, 0, 4]) F.light(q * 12, g + 4.2, v, 'canopy');
    }
    for (const [u, v] of [[-30, 42], [10, 34], [50, 30], [-60, 14], [70, 14]]) F.light(u, g + 1, v, 'flood');
    F.mark(0, 6, 160, 70);
    F.mark(0, -66, 152, 80);
}

// ------------------------------------------------------------------ the freeway stack interchange
// The four-level interchange north of Downtown: over the freeways that cross here on the ground, two more
// levels of concrete: curved ramps on round columns, and the straight top deck above them all.
function stack(ctx) {
    const F = frame(ctx, DT_YAW), { G } = ctx, plan = G.plan;
    const g = F.hi(0, 0, 120, 120);
    const clear = (wx, wz) => { const nr = plan.nearestRoad(wx, wz, 30); return !nr || nr.dist > [18.4, 11.6, 6, 8, 17, 6, 8.4][nr.edge.cls] / 2 + 2.5; };
    const column = (u, v, top) => { const wx = F.px(u, v), wz = F.pz(u, v); if (!clear(wx, wz)) return; const cg = G.H(wx, wz); F.cyl(u, cg - 1, v, 1.05, top - cg + 1, CONC, { kind: 1, collide: true }); };
    const deck = (u, y, v, len, turn) => { F.box(u, y, v, len, 1.3, 10.5, 0xbab6ac, { turn }); for (const s of [-1, 1]) F.box(u + Math.sin(turn) * s * 5, y + 1.3, v + Math.cos(turn) * s * 5, len, 0.9, 0.4, 0xcac6bc, { turn }); };
    // (each end of a deck comes down onto a block of fill, as a ramp's end does on its embankment)
    const abut = (u, v, top, turn) => { const wx = F.px(u, v), wz = F.pz(u, v); if (!clear(wx, wz)) return; const ag = G.H(wx, wz); F.box(u, ag - 2, v, 24, top - ag + 2, 11.5, 0xb0aca2, { turn, collide: true }); };
    // the curved ramps (level three)
    const ramp = (cu, cv, R, a0, a1, y) => {
        const n = Math.max(6, Math.round(Math.abs(a1 - a0) * R / 16));
        for (let k = 0; k < n; k++) {
            const am = a0 + (a1 - a0) * (k + 0.5) / n, len = Math.abs(a1 - a0) / n * R + 0.5;
            deck(cu + Math.cos(am) * R, y, cv + Math.sin(am) * R, len, -am - Math.PI / 2);
            if (k % 2 === 0) column(cu + Math.cos(am) * R, cv + Math.sin(am) * R, y);
        }
        for (const [ae, sg] of [[a0, -1], [a1, 1]]) { const aa = ae + sg * 12 / R * Math.sign(a1 - a0); abut(cu + Math.cos(aa) * R, cv + Math.sin(aa) * R, y, -aa - Math.PI / 2); }
    };
    ramp(95, 95, 95, Math.PI, Math.PI * 1.5, g + 8.5);
    ramp(-95, -95, 95, 0, Math.PI * 0.5, g + 8.5);
    ramp(95, -95, 95, Math.PI * 0.5, Math.PI, g + 8.5);
    ramp(-95, 95, 95, Math.PI * 1.5, Math.PI * 2, g + 8.5);
    // the top deck (level four), straight across
    abut(-133, 0, g + 15.5, 0); abut(133, 0, g + 15.5, 0);
    for (let k = -5; k <= 5; k++) { deck(k * 22, g + 15.5, 0, 22.2, 0); if (k % 2) column(k * 22, 7.5, g + 15.5); if (k % 2) column(k * 22, -7.5, g + 15.5); }
    for (const [u, v] of [[60, 60], [-60, 60], [60, -60], [-60, -60]]) F.light(u, g + 12, v, 'flood');
}

// ------------------------------------------------------------------ the river channel
// The Los Angeles River beside Downtown is a concrete trough: sloped banks stepped in concrete, a flat floor,
// a thin stream down the middle. Built along the water the map has there, for a kilometre and a half.
function riverChannel(ctx) {
    const { G, x, z } = ctx, plan = G.plan;
    const wet = (px, pz) => G.H(px, pz) < 0.2;
    for (let t = -900; t <= 900; t += 24) {
        const pz = z + t;
        // the water's two banks on this line across (the river runs north to south here)
        let cx = null;
        for (let d = 0; d <= 260 && cx === null; d += 8) for (const s of [1, -1]) if (wet(x + s * d, pz)) { cx = x + s * d; break; }
        if (cx === null) continue;
        let w0 = cx, w1 = cx;
        while (wet(w0 - 4, pz) && cx - w0 < 160) w0 -= 4;
        while (wet(w1 + 4, pz) && w1 - cx < 160) w1 += 4;
        if (w1 - w0 < 20) continue;
        const nr = plan.nearestRoad((w0 + w1) / 2, pz, 30);
        if (nr && nr.dist < 14) continue;          // (a bridge crosses here)
        const top = Math.min(G.H(w0 - 8, pz), G.H(w1 + 8, pz));
        // the banks: three concrete steps on each side, the floor between, the low-flow stream stays water
        for (const [edge, s] of [[w0, 1], [w1, -1]]) for (let k = 0; k < 3; k++) G.plain(edge + s * (3 + k * 6), -4, pz, 6.2, 4 + (top - 0.6) * (1 - (k + 0.5) / 3), 24.2, [0xbcb8ae, 0xb4b0a6, 0xaca89e][k], { asIs: true, collide: true });
        const fl0 = w0 + 18, fl1 = w1 - 18, mid = (fl0 + fl1) / 2;
        if (fl1 - fl0 > 16) for (const [a, b] of [[fl0, mid - 5], [mid + 5, fl1]]) G.plain((a + b) / 2, -4, pz, b - a, 4.12, 24.2, 0xa8a49a, { asIs: true, collide: true });
    }
}

// ------------------------------------------------------------------ the Downtown heliport
function heliport(ctx) {
    const F = frame(ctx), g = F.hi(0, 0, 22, 22);
    F.clear(0, 0, 28, 28);
    F.cyl(0, g - 3, 0, 11, 3.3, 0x44464c, { collide: false });
    F.cyl(0, g + 0.3, 0, 8.6, 0.03, 0xe8e8e8); F.cyl(0, g + 0.32, 0, 8.0, 0.03, 0x44464c);
    for (const u of [-2, 2]) F.box(u, g + 0.35, 0, 0.8, 0.03, 6.4, 0xf2f2f2);
    F.box(0, g + 0.35, 0, 4, 0.03, 0.8, 0xf2f2f2);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; F.light(Math.cos(a) * 10.2, g + 0.6, Math.sin(a) * 10.2, 'lamp', { small: true }); }
    F.G.prop(F.G.PROP.WINDSOCK, F.px(13, -9), F.pz(13, -9), 0);
    F.mark(0, 0, 26, 26);
}

export const LANDMARKS = { hollywoodSign, observatory, crownTower, sailTower, cityHall, concertHall, recordTower, boulevard, chineseTheatre, egyptianTheatre, pantages, stadium, unionStation, stack, riverChannel, heliport };
