// The places people know in Chicago (round 30), each an original model made of the game's own primitives at its place
// in the city's design (data/cities/chicago.js `landmarks`): facade boxes for the walls (their windows light at night),
// plain boxes and drums for the rest, the game's lamps and beacons, lettering for the names. No model, texture or logo
// comes from anywhere else, and the names are descriptive or invented.
import { tools, COL, FAC } from './kit.js';
import { ANY_ROAD, ROAD_BY_ID } from '../../plan.js';

const ccol = {
    black: 0x1a1c20, steel: 0x8a9098, white: 0xeceef0, terracotta: 0xf0ece0, limestone: 0xd8cfae, limeDark: 0xb8ae8e, granite: 0x9a8a82, pinkGranite: 0xd0a49a,
    copper: 0x5a9a86, red: 0xb8282a, gold: 0xd4a62a, green: 0x2a5a3a, ivy: 0x2f6a2e, brick: 0x9a4a36, glass: 0x24405a, mirror: 0xd4dae2, foam: 0xdcefff,
    water: 0x2a5a78, navy: 0x1c2c48, sand: 0xe0d0a8, blue: 0x2a5ab0, wood: 0x7a5a3e,
};
const TAU = Math.PI * 2;
// (a round building's whole footprint is taken, so no tree or lot is put inside it: the slabs of a round tower each
// mark only their own unturned rectangle)
const claim = (T, lx, lz, r) => { const [x, z] = T.at(lx, lz); T.G.mark(x - r, z - r, x + r, z + r, 2); };

// a row of small cubes along a straight line from (x0, y0) to (x1, y1) on a face of the local frame, at lz (or lx when
// `side`): the game has no slanted box, so a diagonal brace is laid as beads (each `s` metres)
function beads(T, ax, ay, az, bx, by, bz, s, color) {
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.round(L / (s * 0.9)));
    for (let k = 0; k <= n; k++) { const t = k / n; T.pbox(ax + (bx - ax) * t, ay + (by - ay) * t - s / 2, az + (bz - az) * t, s, s, s, color); }
}
// a ring of beads in the local x-y plane at lz (a wheel's rim seen from its side): centre (lx, y), radius R
function ringXY(T, lx, y, lz, R, n, s, color) {
    for (let k = 0; k < n; k++) { const a = k / n * TAU; T.pbox(lx + Math.cos(a) * R, y + Math.sin(a) * R - s / 2, lz, s, s, s, color); }
}

export const landmarks = {
    // Ninefold Tower: the tallest in the city, nine square tubes of black glass bundled three by three and stopping at
    // four heights, so the top steps back as it climbs; dark bands at the plant floors; two white antennas (527 m)
    ninefold(ctx) {
        const T = tools(ctx), y = T.Y, s = 22.4;
        T.ground(-48, -48, 48, 48, 'plaza');
        const H = [[205, 270, 205], [368, 442, 442], [368, 368, 270]];
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
            const lx = (i - 1) * s, lz = (j - 1) * s, h = H[j][i];
            T.fbox(lx, lz, s + 0.05, s + 0.05, y, h, FAC.DARK_GOLD, { tint: 0.32, name: i === 1 && j === 2 ? 'Ninefold Tower' : undefined, flags: i === 1 && j === 2 ? 1 : 0, collide: true });
            // the plant floors: a band of dark louvres every hundred metres or so, and a cap
            for (const b of [104, 204, 268, 366]) if (b < h - 4) T.pbox(lx, y + b, lz, s + 0.4, 4, s + 0.4, ccol.black);
            T.pbox(lx, y + h, lz, s + 0.3, 1.2, s + 0.3, 0x2a2c30);
        }
        // the two antennas on the top tubes, a red light on each
        for (const [ax, az] of [[-4, -6], [s - 4, -6]]) {
            T.cyl(ax, y + 443, az, 1.6, 10, ccol.white, { kind: 3 });
            T.cyl(ax, y + 453, az, 0.9, 62, ccol.white, { kind: 3 });
            T.cyl(ax, y + 515, az, 0.45, 12, ccol.white, { kind: 3 });
            T.light(ax, y + 527, az, 'beacon');
        }
        // the entrance canopy
        T.pbox(0, y + 5, s * 1.5 + 2.5, 20, 0.6, 5, ccol.steel);
        for (const [a, b] of [[-42, 42], [42, 42], [-42, -42], [42, -42]]) T.lamp(a, b);
        T.text('NINEFOLD TOWER', 0, y + 7.4, s * 1.5 + 0.3, 1.4, 0, 1, 40);
    },

    // The Crossbrace: a dark tower that tapers all the way up, with great X braces on every face, a white band at its
    // top floors and two antennas (344 m, 449 with them)
    xtower(ctx) {
        const T = tools(ctx), y = T.Y, H = 344, W0 = 50, D0 = 32, W1 = 30, D1 = 19, n = 22;
        T.ground(-42, -42, 42, 42, 'plaza');
        const wAt = (h) => W0 + (W1 - W0) * h / H, dAt = (h) => D0 + (D1 - D0) * h / H;
        for (let k = 0; k < n; k++) {
            const h0 = k * H / n, h1 = (k + 1) * H / n, hm = (h0 + h1) / 2;
            T.fbox(0, 0, wAt(hm), dAt(hm), y + h0, h1 - h0 + 0.05, FAC.DARK_GOLD, { tint: 0.26, name: k === 0 ? 'The Crossbrace' : undefined, flags: k === 0 ? 1 : 0, collide: k === 0 });
        }
        ctx.G.C.cols.push({ t: 'box', x: ctx.x, z: ctx.z, hx: W1 / 2, hz: D1 / 2, y0: y, y1: y + H });
        // the X braces: five storeys of X on the wide faces, four on the narrow ones; the corners' posts
        const tiers = [0, 66, 136, 202, 266, 330];
        for (let t = 0; t + 1 < tiers.length; t++) {
            const ha = tiers[t], hb = tiers[t + 1];
            for (const e of [-1, 1]) {
                // (the wide faces, at lz = +-d/2; the narrow ones at lx = +-w/2)
                beads(T, -wAt(ha) / 2, y + ha, e * (dAt(ha) / 2 + 0.4), wAt(hb) / 2, y + hb, e * (dAt(hb) / 2 + 0.4), 1.3, ccol.black);
                beads(T, wAt(ha) / 2, y + ha, e * (dAt(ha) / 2 + 0.4), -wAt(hb) / 2, y + hb, e * (dAt(hb) / 2 + 0.4), 1.3, ccol.black);
                beads(T, e * (wAt(ha) / 2 + 0.4), y + ha, -dAt(ha) / 2, e * (wAt(hb) / 2 + 0.4), y + hb, dAt(hb) / 2, 1.3, ccol.black);
                beads(T, e * (wAt(ha) / 2 + 0.4), y + ha, dAt(ha) / 2, e * (wAt(hb) / 2 + 0.4), y + hb, -dAt(hb) / 2, 1.3, ccol.black);
                T.pbox(0, y + hb - 1, e * (dAt(hb) / 2 + 0.4), wAt(hb) + 1, 2, 1, ccol.black);
            }
        }
        // the white band of the top floors, the roof and the antennas
        T.pbox(0, y + H - 14, 0, wAt(H - 7) + 0.6, 10, dAt(H - 7) + 0.6, 0xd8dce0);
        for (const e of [-1, 1]) {
            T.cyl(e * 7, y + H, 0, 0.9, 58, ccol.white, { kind: 3 });
            T.cyl(e * 7, y + H + 58, 0, 0.4, 44, 0xb02a2a, { kind: 3 });
            T.light(e * 7, y + H + 103, 0, 'beacon');
        }
        for (const [a, b] of [[-36, 36], [36, 36], [-36, -36], [36, -36]]) T.lamp(a, b);
        T.text('THE CROSSBRACE', 0, y + 7, D0 / 2 + 0.6, 1.3, 0, 1, 34);
    },

    // The Terracotta Clock: a white tower of glazed terracotta on the river's north bank, a clock face on each side of its
    // tower, a round lantern and a spire on top, and a lower wing beside it, floodlit at night
    clocktower(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-28, -22, 28, 22, 'plaza');
        T.fbox(6, 0, 30, 24, y, 52, FAC.MODERN, { tint: 1.12, name: 'The Terracotta Clock', flags: 1 });
        T.fbox(-18, 2, 16, 20, y, 40, FAC.MODERN, { tint: 1.1 });
        for (const [w, d, h0] of [[30.6, 24.6, 52], [16.6, 20.6, 40]]) T.pbox(w > 20 ? 6 : -18, y + h0, w > 20 ? 0 : 2, w, 1.2, d, ccol.terracotta);
        // the tower: a square shaft, a clock on each face, a drum of columns, a lantern and the spire
        T.fbox(6, 0, 14, 14, y + 53, 30, FAC.MODERN, { tint: 1.14 });
        for (const [fx, fz, face] of [[0, 7.15, 0], [7.15, 0, 1], [0, -7.15, 2], [-7.15, 0, 3]]) {
            const cx = 6 + fx, cz = fz;
            T.pbox(cx, y + 72, cz, face % 2 ? 0.2 : 8, 8, face % 2 ? 8 : 0.2, 0xf4f0e2);
            T.pbox(cx + (face % 2 ? fx * 0.02 : 0), y + 74.6, cz + (face % 2 ? 0 : fz * 0.02), face % 2 ? 0.25 : 0.4, 3.2, face % 2 ? 0.4 : 0.25, ccol.black);
            T.pbox(cx + (face % 2 ? fx * 0.02 : 1.2), y + 75.6, cz + (face % 2 ? 1.2 : fz * 0.02), face % 2 ? 0.25 : 2.6, 0.35, face % 2 ? 2.6 : 0.25, ccol.black);
        }
        T.pbox(6, y + 83, 0, 15, 1, 15, ccol.terracotta);
        for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; T.cyl(6 + Math.cos(a) * 5, y + 84, Math.sin(a) * 5, 0.5, 7, ccol.terracotta, { kind: 1 }); }
        T.cyl(6, y + 84, 0, 4, 7, 0xd8d2c0);
        T.cyl(6, y + 91, 0, 5.8, 1, ccol.terracotta);
        T.dome(6, y + 92, 0, 4.2, 3, ccol.terracotta, 6);
        T.cyl(6, y + 95, 0, 1.2, 4, ccol.terracotta);
        T.cyl(6, y + 99, 0, 0.35, 8, ccol.terracotta, { kind: 3 });
        T.light(6, y + 107.5, 0, 'beacon');
        for (const [a, b] of [[-24, 18], [24, 18], [-24, -18], [24, -18]]) T.lamp(a, b, 6);
        T.text('THE TERRACOTTA CLOCK', 6, y + 6, 12.4, 1.1, 0, 1, 28);
    },

    // Twin Cob Towers: two round towers of flats on the river like a pair of corn cobs, a scalloped balcony round every
    // floor above a spiral of parking floors, a low block and a little marina between their feet (179 m)
    corncobs(ctx) {
        const T = tools(ctx), y = T.Y, R = 14.5, H = 178;
        T.ground(-38, -26, 38, 26, 'plaza');
        T.fbox(0, -12, 30, 18, y, 9, FAC.CONCRETE, { tint: 0.95, name: 'Twin Cob Towers', flags: 1 });
        for (const e of [-1, 1]) {
            const cx = e * 19;
            // the core: dark glass, round
            T.round(cx, 0, R - 3.2, y, H, FAC.GLASS_TEAL, 8, { tint: 0.5 });
            claim(T, cx, 0, R + 1);
            // the parking floors: dark slabs and the cars' spiral (every other floor), then the balconies' petals
            for (let k = 0; k < 19; k++) T.cyl(cx, y + 2.6 + k * 2.8, 0, R - (k % 2 ? 0.6 : 0), 0.5, k % 2 ? 0x8a8a86 : 0xa8a8a2);
            for (let k = 0; k < 40; k++) T.cyl(cx, y + 56 + k * 3.05, 0, R + 0.4, 0.42, 0xe8e6e0);
            // the scallops: a ring of round bays round the shaft's middle height (seen as the cob's kernels)
            for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; T.cyl(cx + Math.cos(a) * (R - 1.2), y + 56, Math.sin(a) * (R - 1.2), 1.6, H - 58, 0xd8d6d0); }
            T.cyl(cx, y + H, 0, R - 2, 2.4, 0x6a6a6a);
            T.light(cx, y + H + 3, 0, 'beacon');
        }
        // the marina's water at the riverside, and its little boats
        for (let k = 0; k < 4; k++) T.pbox(-10 + k * 7, y - 0.1, 22, 2.4, 0.9, 6, k % 2 ? ccol.white : 0x2a4a6a);
        for (const [a, b] of [[-34, -22], [34, -22]]) T.lamp(a, b);
        T.text('TWIN COB TOWERS', 0, y + 7, -21.2, 1.2, 2, 1, 26);
    },

    // The Old Water Tower: a little castle of yellow limestone that came through the great fire, an octagonal shaft
    // with turrets at its feet and a lantern on top, in a square of lawn and benches
    watertower(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-30, -30, 30, 30, 'lawn');
        T.ground(-12, -12, 12, 12, 'plaza');
        T.pbox(0, y, 0, 14, 12, 14, ccol.limestone, { collide: true });
        for (const [a, b] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) {
            T.cyl(a, y, b, 1.7, 15, ccol.limestone, { kind: 1, collide: true });
            T.cyl(a, y + 15, b, 2.0, 0.8, ccol.limeDark);
            T.cyl(a, y + 15.8, b, 1.2, 1.6, ccol.limestone);
            T.cyl(a, y + 17.4, b, 0.4, 2, ccol.limeDark, { kind: 3 });
        }
        // the battlements along the top of the base
        for (let k = 0; k < 6; k++) for (const e of [-1, 1]) { T.pbox(-5 + k * 2, y + 12, e * 6.6, 1.1, 1.2, 0.8, ccol.limestone); T.pbox(e * 6.6, y + 12, -5 + k * 2, 0.8, 1.2, 1.1, ccol.limestone); }
        // the doors: a dark arch in each face
        for (const [fx, fz] of [[0, 7.05], [0, -7.05], [7.05, 0], [-7.05, 0]]) T.pbox(fx, y, fz, fx ? 0.2 : 2.6, 4.2, fx ? 2.6 : 0.2, 0x2a2420);
        // the shaft, narrowing in three steps, with bands
        T.round(0, 0, 4.6, y + 12, 16, FAC.CONCRETE, 4, { tint: 1.08 });
        claim(T, 0, 0, 9);
        T.cyl(0, y + 28, 0, 5.2, 1, ccol.limeDark);
        T.cyl(0, y + 29, 0, 4.0, 12, ccol.limestone);
        T.cyl(0, y + 41, 0, 4.6, 0.8, ccol.limeDark);
        T.cyl(0, y + 41.8, 0, 3.0, 4, ccol.limestone);
        for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; T.cyl(Math.cos(a) * 3.2, y + 42, Math.sin(a) * 3.2, 0.35, 3.6, ccol.limeDark, { kind: 1 }); }
        T.cyl(0, y + 45.8, 0, 3.4, 0.6, ccol.limeDark);
        for (let k = 0; k < 5; k++) T.cyl(0, y + 46.4 + k * 1.2, 0, 2.6 - k * 0.5, 1.2, k % 2 ? ccol.copper : 0x4a8a76);
        T.cyl(0, y + 52.4, 0, 0.2, 3, ccol.black, { kind: 3 });
        for (const [a, b] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) { T.tree(a, b, ctx.G.TREE.BROAD, 1.1); }
        for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.785; ctx.G.prop(ctx.G.PROP.BENCH, ...T.at(Math.cos(a) * 14, Math.sin(a) * 14), -a + Math.PI / 2 + T.yaw); }
        for (const [a, b] of [[-13, 0], [13, 0], [0, 13], [0, -13]]) T.lamp(a, b, 5);
        T.text('THE OLD WATER TOWER', 0, y + 9, 7.15, 0.9, 0, 1, 12);
    },

    // The Mirror Bean: a great polished steel bean on a granite plaza, with an arch under its middle to walk through,
    // the towers and the sky bent across its skin
    bean(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-36, -26, 36, 26, 'plaza');
        // seven lobes along x, the middle ones lifted to leave the arch under them
        const lobes = [[-8.4, 3.2, 3.6], [-5.8, 4.4, 4.6], [-2.8, 5.3, 5.2], [0, 5.6, 5.4], [2.8, 5.3, 5.2], [5.8, 4.4, 4.6], [8.4, 3.2, 3.6]];
        for (const [lx, cy, r] of lobes) {
            const n = 7;
            for (let k = 0; k < n; k++) {
                // (a sphere of radius r round (lx, y + cy): drums from its bottom to its top, cut off at the ground)
                const a0 = -Math.PI / 2 + k / n * Math.PI, a1 = -Math.PI / 2 + (k + 1) / n * Math.PI;
                let y0 = cy + Math.sin(a0) * r, y1 = cy + Math.sin(a1) * r; const rr = Math.cos((a0 + a1) / 2) * r * 1.0;
                const lift = Math.abs(lx) < 4 ? 3.0 - Math.abs(lx) * 0.4 : 0;      // (the arch: the lobes over it start higher)
                if (y1 < lift) continue; y0 = Math.max(y0, lift);
                T.cyl(lx, y + y0, 0, rr, y1 - y0 + 0.02, ccol.mirror);
            }
        }
        ctx.G.C.cols.push({ t: 'box', x: ctx.x, z: ctx.z, hx: 2, hz: 5, y0: y + 3, y1: y + 10 });
        for (const e of [-1, 1]) ctx.G.C.cols.push({ t: 'circle', ...(([x, z]) => ({ x, z }))(T.at(e * 7, 0)), r: 3.6, y0: y, y1: y + 8 });
        for (let k = 0; k < 6; k++) T.lamp(-30 + k * 12, 22, 5);
        for (let k = 0; k < 5; k++) ctx.G.prop(ctx.G.PROP.BENCH, ...T.at(-24 + k * 12, -20), T.yaw);
        for (const [a, b] of [[-32, -10], [32, -10], [-32, 12], [32, 12]]) T.tree(a, b, ctx.G.TREE.BROAD, 1.0);
        T.text('THE MIRROR BEAN', 0, y + 0.6, 14, 0.5, 0, 2);
    },

    // The Lakefront Bandshell: a stage under a burst of steel ribbons that curl up and out, and a trellis of steel pipes
    // over the great lawn in front of it that carries the speakers
    bandshell(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-70, -48, 70, 48, 'lawn');
        // the stage at the west end (local -x), facing the lawn to the east
        T.pbox(-52, y, 0, 18, 1.6, 30, 0xb8b4ac, { collide: true });
        T.fbox(-64, 0, 8, 34, y, 12, FAC.CONCRETE, { tint: 0.9, name: 'The Lakefront Bandshell' });
        // the ribbons: fins of steel fanning out round the stage's mouth, tallest at the back
        for (let k = 0; k < 13; k++) {
            const a = (k - 6) / 6 * 1.2, h = 22 - Math.abs(k - 6) * 1.5, r = 13 + Math.abs(k - 6) * 0.6;
            T.pbox(-60 + Math.cos(a) * 3, y + 1.6, Math.sin(a) * r, 1.2, h, 6.5, ccol.mirror, { turn: -a });
            T.pbox(-58 + Math.cos(a) * 6, y + h - 2, Math.sin(a) * (r + 2), 1, 5, 4, 0xc8ccd2, { turn: -a + 0.5 });
        }
        // the trellis: posts and a grid of pipes 14 m over the lawn
        for (const [a, b] of [[-30, -34], [-30, 34], [30, -34], [30, 34], [60, 0]]) T.cyl(a, y, b, 0.6, 16, ccol.steel, { kind: 3, collide: true });
        for (let k = 0; k < 7; k++) T.pbox(-36 + k * 16, y + 15.4, 0, 0.5, 0.5, 72, 0xb8bcc4);
        for (let k = 0; k < 6; k++) T.pbox(12, y + 15.4, -30 + k * 12, 96, 0.5, 0.5, 0xb8bcc4);
        // the fixed seats near the stage, then the open lawn
        for (let r = 0; r < 8; r++) T.pbox(-36 + r * 2.4, y, 0, 1.2, 0.8, 34 - r * 0.4, ccol.navy);
        for (let k = 0; k < 6; k++) T.light(-44, y + 14, -15 + k * 6, 'flood');
        for (const [a, b] of [[-66, -42], [-66, 42], [66, -42], [66, 42], [40, -44], [40, 44]]) T.tree(a, b, ctx.G.TREE.BROAD, 1.2);
        T.text('LAKEFRONT BANDSHELL', -59.5, y + 13, 0, 1.4, 1, 1, 26);
    },

    // The Great Tiered Fountain: a basin of pink granite the size of a square, three tiers of bowls rising from it and a
    // jet in the middle as tall as the trees, four groups of bronze sea creatures round the edge; lit in colours at night
    fountain(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-44, -44, 44, 44, 'plaza');
        T.cyl(0, y, 0, 29.5, 0.7, ccol.pinkGranite, { kind: 1, collide: true });
        T.water(0, 0, 57, 57, y + 0.75, true);
        T.cyl(0, y + 0.7, 0, 13, 2.2, ccol.pinkGranite, { kind: 1, collide: true });
        T.cyl(0, y + 2.9, 0, 14.2, 0.5, ccol.pinkGranite);
        T.cyl(0, y + 3.4, 0, 6, 3, ccol.pinkGranite, { kind: 1 });
        T.cyl(0, y + 6.4, 0, 8.6, 0.5, ccol.pinkGranite);
        T.cyl(0, y + 6.9, 0, 3.2, 2.6, ccol.pinkGranite, { kind: 1 });
        T.cyl(0, y + 9.5, 0, 4.8, 0.45, ccol.pinkGranite);
        // the falling water round each bowl, the jets
        for (const [r, y0, h] of [[14.4, 0.8, 2.1], [8.8, 3.5, 2.9], [5.0, 7.0, 2.5]]) T.cyl(0, y + y0, 0, r, h, ccol.foam);
        T.cyl(0, y + 9.9, 0, 0.6, 14, ccol.foam);
        for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; T.cyl(Math.cos(a) * 22, y + 0.7, Math.sin(a) * 22, 0.22, 2.5 + (k % 2) * 2, ccol.foam); }
        // the sea creatures: four bronze groups at the corners of the basin
        for (let k = 0; k < 4; k++) {
            const a = k / 4 * TAU + 0.785, cx = Math.cos(a) * 25, cz = Math.sin(a) * 25;
            T.pbox(cx, y + 0.7, cz, 2.6, 1.2, 2.6, 0x4a3a2a);
            T.pbox(cx, y + 1.9, cz, 1.4, 2.4, 3.2, 0x3a3020, { turn: -a });
            T.pbox(cx + Math.cos(a) * 1.2, y + 3.6, cz + Math.sin(a) * 1.2, 0.8, 1.6, 1.0, 0x3a3020, { turn: -a });
        }
        for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.2; T.lamp(Math.cos(a) * 36, Math.sin(a) * 36, 5); }
        for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; T.light(Math.cos(a) * 12, y + 3.2, Math.sin(a) * 12, 'flood'); }
        T.text('THE GREAT TIERED FOUNTAIN', 0, y + 1.0, 30.2, 0.8, 0, 2);
    },

    // Festival Pier: a kilometre of pier into the lake. Along its south side the halls (a big arched shed at the shore
    // end, long two-storey halls, a domed ballroom at the tip); along its north side the big wheel, a carousel, a beer
    // garden and the boats' landing. The promenade road runs down its middle (the hook stands on it)
    pier(ctx) {
        const G = ctx.G, T = tools(ctx), y = T.Y;
        // the halls on the south side (local +z): from the shore end out
        T.fbox(-330, 30, 120, 30, y, 18, FAC.BRICK_BROWN, { tint: 0.92, name: 'Festival Pier', flags: 1 });
        for (let k = 0; k < 6; k++) T.pbox(-330, y + 18 + k * 1.1, 30, 120 - k * 6, 1.1, 30 - k * 4.6, k % 2 ? 0x8a8e94 : 0xa8acb2);
        T.text('FESTIVAL PIER', -330, y + 14, 14.8, 2.4, 2, 1, 80);
        T.fbox(-140, 32, 220, 26, y, 11, FAC.BRICK_RED, { tint: 0.9 });
        T.fbox(120, 32, 260, 26, y, 11, FAC.BRICK_RED, { tint: 0.88 });
        for (const lx of [-140, 120]) T.pbox(lx, y + 11, 32, lx < 0 ? 221 : 261, 0.8, 27, 0x6a4a3a);
        // the ballroom at the tip: a round hall under a shallow dome
        T.round(485, 0, 21, y, 14, FAC.BRICK_BROWN, 10, { tint: 0.94 });
        claim(T, 485, 0, 22);
        T.dome(485, y + 14, 0, 21.5, 7, 0x8a9aa0, 8);
        T.cyl(485, y + 21, 0, 2.2, 3, ccol.white);
        T.cyl(485, y + 24, 0, 0.2, 10, ccol.white, { kind: 3 });
        T.light(485, y + 34, 0, 'beacon');
        // the big wheel on the north side (local -z): an original wheel, its rim and spokes laid as beads in the plane of
        // the pier, its gondolas hanging under the rim, two lattice legs each side
        const wx = 150, wz = -28, R = 29, hub = R + 5;
        for (const e of [-1, 1]) for (const lean of [-1, 1]) beads(T, wx + lean * 14, y, wz + e * 3.6, wx, y + hub, wz + e * 1.4, 0.9, 0xf2f2f0);
        T.cyl(wx, y + hub - 1.2, wz, 1.4, 2.4, 0x9aa0a8);
        T.pbox(wx, y + hub - 0.7, wz, 1.6, 1.4, 7.4, 0x9aa0a8);
        for (const e of [-1, 1]) ringXY(T, wx, y + hub, wz + e * 1.2, R, 64, 0.9, 0xf2f2f0);
        // (sixteen spokes: the four upright and level ones are single bars, the slanted ones beads)
        T.pbox(wx, y + hub - 0.25, wz, R * 2, 0.5, 0.5, 0xe4e6ea);
        T.pbox(wx, y + hub - R, wz, 0.5, R * 2, 0.5, 0xe4e6ea);
        for (let k = 0; k < 16; k++) { if (k % 4 === 0) continue; const a = k / 16 * TAU; beads(T, wx + Math.cos(a) * 2, y + hub + Math.sin(a) * 2, wz, wx + Math.cos(a) * R, y + hub + Math.sin(a) * R, wz, 0.7, 0xe4e6ea); }
        for (let k = 0; k < 24; k++) {
            const a = k / 24 * TAU, gx = wx + Math.cos(a) * R, gy = y + hub + Math.sin(a) * R;
            T.pbox(gx, gy - 3.6, wz, 2.2, 2.6, 2.4, [0xd8384a, 0x2a8ad8, 0xf2c230, 0x3ab86a][k % 4]);
            T.pbox(gx, gy - 1.0, wz, 0.15, 1.0, 0.15, 0x9aa0a8);
        }
        T.pbox(wx, y, wz, 30, 0.4, 12, 0x8a8e94);
        // the carousel, the beer garden's umbrellas and tables, the landing's posts and the lamps along both sides
        T.cyl(60, y, -28, 8, 0.8, 0xe8d8b0);
        T.cyl(60, y + 0.8, -28, 0.6, 5.4, ccol.gold, { kind: 3 });
        T.cyl(60, y + 5.4, -28, 8.6, 0.6, 0xc8282a);
        for (let k = 0; k < 4; k++) T.cyl(60, y + 6 + k * 0.6, -28, 7.4 - k * 2, 0.6, k % 2 ? 0xf2f2ee : 0xc8282a);
        for (let k = 0; k < 8; k++) G.prop(G.PROP.UMBRELLA, ...T.at(-60 + (k % 4) * 12, -22 - Math.floor(k / 4) * 10), T.yaw);
        for (let k = 0; k < 8; k++) G.prop(G.PROP.CAFESET, ...T.at(-54 + (k % 4) * 12, -22 - Math.floor(k / 4) * 10), T.yaw);
        for (let k = 0; k < 12; k++) T.cyl(-240 + k * 20, y - 2, -49, 0.3, 3, ccol.wood, { kind: 3 });
        for (let k = 0; k < 18; k++) for (const e of [-1, 1]) T.lamp(-390 + k * 46, e * 11);
        // the landmark's sights: the wheel and the end of the pier (game/citygames/sights.js)
        const sights = G.C.citySights || (G.C.citySights = []);
        const [ex, ez] = T.at(452, -14), [wxx, wzz] = T.at(wx + 22, -14);
        sights.push(
            { key: 'chi_pier_end', x: ex, z: ez, name: 'The end of Festival Pier', text: 'A kilometre out into the lake: the whole skyline behind you, and nothing ahead but water to the edge of the sky.' },
            { key: 'chi_wheel', x: wxx, z: wzz, name: 'The pier\'s big wheel', text: 'Sixty metres of wheel at the end of the city, lit in colours at night so the whole shore can watch it turn.' },
        );
    },

    // Sands Beach House: a white beach house shaped like a steamer run aground, two decks, blue rails and two round
    // "funnels" for its lifeguard towers, on the sand by the trail
    beachhouse(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-10, -26, 10, 26, 'sand');
        T.pbox(0, y, 0, 10, 3.4, 34, ccol.white, { collide: true });
        T.pbox(0, y + 3.4, 0, 8, 2.8, 26, ccol.white, { collide: true });
        for (const e of [-1, 1]) { T.pbox(e * 5.1, y + 3.4, 0, 0.12, 1.0, 34, ccol.blue); T.pbox(e * 4.1, y + 6.2, 0, 0.12, 1.0, 26, ccol.blue); T.pbox(e * 5.06, y + 1.2, 0, 0.1, 1.0, 30, 0x2a4a6a); }
        for (const lz of [-8, 8]) { T.cyl(0, y + 6.2, lz, 2, 3.6, ccol.white); T.cyl(0, y + 9.8, lz, 2.3, 0.4, ccol.blue); }
        T.cyl(0, y + 10.2, -8, 0.12, 6, ccol.white, { kind: 3 });
        T.pbox(0, y, 18, 6, 2.2, 4, ccol.white, { collide: true });
        T.text('SANDS BEACH HOUSE', 5.2, y + 2.4, 0, 0.9, 1, 1, 22);
        for (let k = 0; k < 4; k++) ctx.G.prop(ctx.G.PROP.UMBRELLA, ...T.at(8 + (k % 2) * 3, -18 + k * 12), 0);
    },

    // The Lakeshore Museum of Natural History: a long white marble hall in the classical manner on the museum point, its
    // portico of columns and pediment to the north, a raised central hall, and a long-necked dinosaur on the lawn
    museum(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-82, -66, 82, 52, 'lawn');
        T.ground(-24, -66, 24, -40, 'plaza');
        T.fbox(0, 0, 150, 70, y, 22, FAC.MODERN, { tint: 1.04, name: 'Lakeshore Museum of Natural History', flags: 1 });
        T.fbox(0, 0, 54, 40, y + 22, 12, FAC.MODERN, { tint: 1.06 });
        T.pbox(0, y + 34, 0, 56, 1.2, 42, 0xc8c4b8);
        for (const e of [-1, 1]) T.fbox(e * 68, 0, 20, 78, y, 25, FAC.MODERN, { tint: 1.02 });
        // the portico (local -z: north): steps, ten columns, the entablature and the pediment
        for (let k = 0; k < 4; k++) T.pbox(0, y, -36 - 1.2 - k * 1.2, 50 - k * 2, 2.4 - k * 0.6, 1.2, ccol.limestone, { collide: true });
        for (let k = 0; k < 10; k++) T.cyl(-20.25 + k * 4.5, y + 2.4, -38.5, 1.0, 15, ccol.white, { kind: 1, collide: true });
        T.pbox(0, y + 17.4, -38.5, 48, 2.4, 5, ccol.white);
        ctx.G.gable(...T.at(0, -38.5), 48, 5.2, y + 19.8, 5.5, T.yaw + Math.PI / 2, ccol.white);
        T.text('MUSEUM OF NATURAL HISTORY', 0, y + 18.6, -41.2, 1.3, 2, 1, 44);
        // the dinosaur on the north lawn: body, legs, the long neck and tail in steps
        const dz = -56, dx = 46;
        T.pbox(dx, y + 3.4, dz, 3, 3, 9, 0x8a7a62, { collide: true });
        for (const [a, b] of [[-1, -3], [1, -3], [-1, 3], [1, 3]]) T.pbox(dx + a, y, dz + b, 0.9, 3.4, 0.9, 0x7a6a52);
        for (let k = 0; k < 8; k++) T.pbox(dx, y + 5.4 + k * 1.1, dz - 5 - k * 0.8, 1.0 - k * 0.04, 1.2, 1.2, 0x8a7a62);
        T.pbox(dx, y + 14.2, dz - 11.8, 1.1, 1.0, 2.2, 0x8a7a62);
        for (let k = 0; k < 8; k++) T.pbox(dx, y + 4.6 - k * 0.4, dz + 5 + k * 1.2, 0.9 - k * 0.08, 0.8, 1.4, 0x8a7a62);
        for (const [a, b] of [[-76, -58], [76, -58], [-76, 46], [76, 46], [-40, 46], [40, 46]]) T.tree(a, b, ctx.G.TREE.BROAD, 1.3);
        for (const [a, b] of [[-28, -60], [28, -60]]) T.lamp(a, b, 6);
    },

    // The Inland Sea Aquarium: an octagonal hall of white marble with a copper-green dome in the middle, a portico to the
    // west and a low glass hall for the whales and dolphins on the lake side
    aquarium(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-40, -32, 48, 32, 'plaza');
        T.round(0, 0, 22, y, 15, FAC.MODERN, 4, { tint: 1.05 });
        claim(T, 0, 0, 23);
        ctx.G.C.boxes[ctx.G.C.boxes.length - 4].name = 'The Inland Sea Aquarium';
        T.round(0, 0, 12, y + 15, 6, FAC.MODERN, 4, { tint: 1.06 });
        T.dome(0, y + 21, 0, 11, 6, ccol.copper, 8);
        T.cyl(0, y + 27, 0, 1.6, 2.5, ccol.copper);
        for (let k = 0; k < 6; k++) T.cyl(-24, y, -10 + k * 4, 0.8, 11, ccol.white, { kind: 1, collide: true });
        T.pbox(-24, y + 11, 0, 4, 2, 24, ccol.white);
        T.fbox(36, 0, 22, 50, y, 9, FAC.GLASS_TEAL, { tint: 0.95 });
        T.pbox(36, y + 9, 0, 23, 0.6, 51, ccol.white);
        T.text('THE INLAND SEA AQUARIUM', -26.2, y + 12, 0, 1.0, 3, 1, 24);
        for (const [a, b] of [[-36, -28], [-36, 28]]) T.lamp(a, b, 6);
    },

    // Colonnade Field: the old stadium of the lake front, its stands inside walls of concrete, two long rows of
    // classical columns along its sides, and the newer bowl of glass and steel rising over the stands inside them
    stadium(ctx) {
        const T = tools(ctx), y = T.Y, W = 138, D = 186;
        T.ground(-W / 2 - 8, -D / 2 - 8, W / 2 + 8, D / 2 + 8, 'plaza');
        // the outer walls: the long sides (east and west) and the curved-off ends
        for (const e of [-1, 1]) T.fbox(e * (W / 2 - 9), 0, 18, D - 24, y, 20, FAC.CONCRETE, { tint: 1.0, name: e < 0 ? 'Colonnade Field' : undefined, flags: e < 0 ? 1 : 0 });
        for (const e of [-1, 1]) T.fbox(0, e * (D / 2 - 9), W - 36, 18, y, 16, FAC.CONCRETE, { tint: 0.96 });
        // the colonnades on top of the long walls: a double row of columns and their beam
        for (const e of [-1, 1]) {
            for (let k = 0; k < 18; k++) for (const r of [-3, 3]) T.cyl(e * (W / 2 - 9) + r, y + 20, -D / 2 + 22 + k * (D - 44) / 17, 1.0, 13, ccol.white, { kind: 1 });
            T.pbox(e * (W / 2 - 9), y + 33, 0, 10, 2.4, D - 40, ccol.white);
        }
        // the new bowl: glass and steel, higher than the colonnades, set inside them and leaning out over the field
        for (const e of [-1, 1]) { T.fbox(e * (W / 2 - 26), 0, 14, D - 60, y + 8, 34, FAC.GLASS_BLUE, { tint: 0.85 }); T.pbox(e * (W / 2 - 24), y + 42, 0, 20, 1.6, D - 56, 0xb8bcc4); }
        // the field and the stands
        T.pbox(0, y + 0.1, 0, W - 64, 0.2, D - 60, 0x3f8a3a);
        for (let k = 0; k <= 10; k++) T.pbox(0, y + 0.32, -50 + k * 10, W - 70, 0.04, 0.3, COL.white);
        for (let k = 0; k < 3; k++) for (const e of [-1, 1]) T.pbox(e * (W / 2 - 38 - k * 3), y + 1 + k * 4, 0, 3, 4, D - 70, k === 2 ? 0xd8d8dc : ccol.navy);
        for (const [a, b] of [[-W / 2 + 4, -D / 2 + 4], [W / 2 - 4, -D / 2 + 4], [-W / 2 + 4, D / 2 - 4], [W / 2 - 4, D / 2 - 4]]) { T.cyl(a, y, b, 0.7, 46, COL.steel, { kind: 3, collide: true }); T.light(a, y + 46, b, 'flood'); }
        T.text('COLONNADE FIELD', -W / 2 - 0.3, y + 16, 0, 4, 3, 1, D * 0.5);
        T.text('HOME OF THE LAKEFRONT GALES', W / 2 + 0.3, y + 16, 0, 3, 1, 1, D * 0.5);
        for (let k = 0; k < 6; k++) T.lamp(-W / 2 - 5, -D / 2 + k * D / 5, 8);
    },

    // The Chinatown Gate: a red gate over the street with green-tiled roofs in three tiers, gold lettering in the
    // middle and a stone lion at each foot (the street passes under it; its posts stand on the pavements)
    gate(ctx) {
        const G = ctx.G, plan = G.plan, nr = plan.nearestRoad(ctx.x, ctx.z, 40, ANY_ROAD);
        if (!nr) throw new Error('no street for the gate');
        const A = plan.nodes[nr.edge.a], B = plan.nodes[nr.edge.b], R = ROAD_BY_ID[nr.edge.cls];
        // (the gate's frame: local x across the street, local z along it)
        const T = tools({ G, x: nr.x, z: nr.z, y: G.H(nr.x, nr.z), yaw: Math.atan2(B.x - A.x, B.z - A.z) }), y = T.Y;
        const half = R.width / 2 + Math.min(1.6, R.walk * 0.5), span = half * 2;
        for (const e of [-1, 1]) {
            T.cyl(e * half, y, 0, 0.75, 9.5, ccol.red, { kind: 1, collide: true });
            T.pbox(e * half, y, 0, 2, 0.8, 2, ccol.granite);
            // the small side roofs over the posts
            G.gable(...T.at(e * half, 0), 4.2, 3.2, y + 9.5, 1.4, T.yaw + Math.PI / 2, ccol.green);
            // the lions
            T.pbox(e * (half + 1.6), y, 2.2, 1.0, 1.0, 1.6, ccol.granite);
            T.pbox(e * (half + 1.6), y + 1.0, 2.6, 0.9, 0.9, 0.9, ccol.granite);
        }
        T.pbox(0, y + 7.4, 0, span + 1.4, 0.9, 1.0, ccol.red);
        T.pbox(0, y + 8.3, 0, span * 0.4, 1.8, 0.3, ccol.gold);
        T.text('CHINATOWN', 0, y + 9.2, 0.2, 0.9, 0, 1, span * 0.38);
        T.text('CHINATOWN', 0, y + 9.2, -0.2, 0.9, 2, 1, span * 0.38);
        T.pbox(0, y + 10.1, 0, span + 1.6, 0.5, 1.6, ccol.red);
        G.gable(...T.at(0, 0), span + 3, 3.6, y + 10.6, 1.6, T.yaw + Math.PI / 2, ccol.green);
        T.pbox(0, y + 12.2, 0, span * 0.45, 0.6, 1.4, ccol.red);
        G.gable(...T.at(0, 0), span * 0.55, 3, y + 12.8, 1.4, T.yaw + Math.PI / 2, ccol.green);
        for (const e of [-1, 1]) T.light(e * half, y + 7, 0.8, 'lamp', { gy: y });
    },

    // A bridge tender's house at each end of a bascule bridge over the river: a little two-storey house of limestone at
    // the corner where the bridge meets the bank (on opposite banks, opposite sides), with windows all round and a
    // copper roof, from where the bridge was raised for the boats. Found by rule: the street that crosses the river
    // nearest the hook, and the first dry ground along it each way. Returns where the first house stands
    bridgehouse(ctx) {
        const G = ctx.G, plan = G.plan, nr = plan.nearestRoad(ctx.x, ctx.z, 80, ANY_ROAD);
        if (!nr) throw new Error('no bridge near the hook');
        const A = plan.nodes[nr.edge.a], B = plan.nodes[nr.edge.b], L = Math.hypot(B.x - A.x, B.z - A.z) || 1, ux = (B.x - A.x) / L, uz = (B.z - A.z) / L;
        const R = ROAD_BY_ID[nr.edge.cls], off = R.width / 2 + R.walk + 4.5;
        const wet = (x, z) => plan.heightAt(x, z) < 0.2;
        let n = 0, first = null;
        for (const s of [-1, 1]) {
            // walk along the street from the river each way until the house's spot is dry and a little beyond the bank
            let hx = null, hz = null;
            for (let t = 4; t < 140; t += 2) {
                const x = nr.x + ux * t * s - uz * off * s, z = nr.z + uz * t * s + ux * off * s;
                if (!wet(x, z) && !wet(x - ux * s * 5, z - uz * s * 5) && !wet(x + ux * s * 5, z + uz * s * 5)) { hx = x + ux * s * 3; hz = z + uz * s * 3; break; }
            }
            if (hx === null) continue;
            const T = tools({ G, x: hx, z: hz, y: G.H(hx, hz), yaw: Math.atan2(ux, uz) }), y = T.Y;
            T.pbox(0, y - 0.4, 0, 6.4, 4.4, 6.4, ccol.limestone, { collide: true });
            T.pbox(0, y + 4.0, 0, 6.8, 0.4, 6.8, ccol.limeDark);
            T.pbox(0, y + 4.4, 0, 6.0, 2.8, 6.0, ccol.limestone, { collide: true });
            T.pbox(0, y + 5.0, 0, 6.08, 1.4, 6.08, 0x2a3440);
            T.pbox(0, y + 7.2, 0, 6.6, 0.35, 6.6, ccol.limeDark);
            G.gable(hx, hz, 6.6, 6.6, y + 7.55, 2.2, T.yaw, ccol.copper);
            T.pbox(0, y, 3.25 * -s, 1.4, 2.4, 0.12, 0x3a2a20);
            T.light(0, y + 3, -3.6 * s, 'lamp', { gy: y });
            if (!first) first = { x: hx, z: hz };
            n++;
        }
        if (!n) throw new Error('no dry bank by the bridge');
        // (the landmark is recorded at the first house, on the bank, not in the middle of the river)
        return first;
    },
};
