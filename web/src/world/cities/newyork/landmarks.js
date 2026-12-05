// The places people know in New York (round 21), each an original model made of the game's own primitives at its
// real position (data/cities/newyork.js `landmarks`): facade boxes for the walls (their windows light at night),
// plain boxes and drums for the rest, the game's lights, lettering for the names. No model, texture or logo comes
// from anywhere else. Heights are the real ones, in metres.
//
// The local frame of a builder: +z is the landmark's front, +x its right (kit.js). Manhattan's grid lies 29 degrees
// off north; the hooks give each landmark's yaw (UPTOWN: the front looks up the avenues; DOWNTOWN: down them).
import { tools, COL, FAC } from './kit.js';

const STONE = 0xcfc8b6, STONE_D = 0xa89e88, STEEL = 0xb8c0c8, COPPER = 0x6aa890, GRANITE = 0x8a8478, BLUE = 0x4a6a8c, BRIDGE_STONE = 0x9c8c78, GREY = 0x7c8084;

export const landmarks = {
    // The Empire State Building: a limestone shaft stepping back from a wide base to the mast (443 m with the antenna)
    empire(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-70, -34, 70, 34, 'plaza');
        T.fbox(0, 0, 129, 57, y, 25, FAC.MODERN, { tint: 0.96, flags: 1, name: 'Empire State Building' });
        T.fbox(0, 0, 104, 50, y + 25, 65, FAC.MODERN, { tint: 0.98, collide: false });
        T.fbox(0, 0, 74, 44, y + 90, 160, FAC.MODERN, { tint: 1.0, collide: false });
        T.fbox(0, 0, 58, 38, y + 250, 70, FAC.MODERN, { tint: 1.02, collide: false });
        T.fbox(0, 0, 40, 30, y + 320, 28, FAC.MODERN, { tint: 1.04, collide: false });
        T.pbox(0, y + 348, 0, 30, 4, 24, STONE);
        T.cyl(0, y + 352, 0, 7, 22, STEEL, { kind: 1 });
        T.cyl(0, y + 374, 0, 4.5, 7, STEEL, { kind: 1 });
        T.cyl(0, y + 381, 0, 1.3, 62, STEEL, { kind: 3 });
        T.light(0, y + 443.5, 0, 'beacon');
        for (const [a, b] of [[-18, -13], [18, -13], [18, 13], [-18, 13]]) T.light(a, y + 350, b, 'flood');
        T.text('EMPIRE STATE', 0, y + 20, 28.8, 2.2, 0, 1, 60);
        for (const e of [-1, 1]) T.lamp(e * 60, 31);
    },

    // The Chrysler Building: a brick shaft, eagle heads at the corners, a crown of steel arches and a needle (319 m)
    chrysler(ctx) {
        const T = tools(ctx), y = T.Y;
        T.fbox(0, 0, 62, 62, y, 60, FAC.OFFICE, { tint: 0.94, flags: 1, name: 'Chrysler Building' });
        T.fbox(0, 0, 44, 44, y + 60, 60, FAC.OFFICE, { tint: 0.98, collide: false });
        T.fbox(0, 0, 33, 33, y + 120, 82, FAC.OFFICE, { tint: 1.02, collide: false });
        // the eagles: steel heads thrust out from the four corners
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) T.pbox(a * 17.6, y + 198, b * 17.6, 6.5, 2.2, 2.4, STEEL, { turn: Math.atan2(a, b) + Math.PI / 2 });
        T.fbox(0, 0, 28, 28, y + 202, 44, FAC.OFFICE, { tint: 1.06, collide: false });
        // the crown: seven steel tiers, each narrower, with a dark triangle of windows on each face
        for (let k = 0; k < 7; k++) {
            const w = 26 - k * 3.3, yy = y + 246 + k * 5.6;
            T.pbox(0, yy, 0, w, 5.7, w, STEEL);
            if (w > 6) for (const f of [0, 1, 2, 3]) { const a = f * Math.PI / 2; T.pbox(Math.sin(a) * (w / 2 + 0.05), yy + 1.2, Math.cos(a) * (w / 2 + 0.05), w * 0.45, 3.6, 0.2, COL.dark, { turn: a }); }
        }
        T.cyl(0, y + 285, 0, 1.4, 14, STEEL, { kind: 1 });
        T.cyl(0, y + 299, 0, 0.5, 20, STEEL, { kind: 3 });
        T.light(0, y + 319.5, 0, 'beacon');
        for (const [a, b] of [[-12, 12], [12, 12], [12, -12], [-12, -12]]) T.light(a, y + 247, b, 'flood');
        T.text('CHRYSLER BUILDING', 0, y + 9, 31.2, 1.4, 0, 1, 40);
    },

    // One World Trade Center: a glass shaft whose square foot turns into a square top set cornerwise, and a mast (541 m)
    oneworld(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-60, -60, 60, 60, 'plaza');
        T.fbox(0, 0, 61, 61, y, 56, FAC.GLASS_TEAL, { tint: 0.8, flags: 1, name: 'One World Trade Center' });
        const N = 9;
        for (let k = 0; k < N; k++) {
            const t = k / (N - 1), a = 61 - 17 * t, h = 361 / N + 0.1, yy = y + 56 + k * 361 / N;
            T.fbox(0, 0, a, a, yy, h, FAC.GLASS_BLUE, { tint: 0.96 + 0.1 * t, collide: false });
            T.fbox(0, 0, 43.2, 43.2, yy, h, FAC.GLASS_BLUE, { tint: 1.02, collide: false, turn: Math.PI / 4 });
        }
        T.pbox(0, y + 417, 0, 44, 2, 44, STEEL);
        T.cyl(0, y + 419, 0, 9, 5, STEEL, { kind: 1 });
        T.cyl(0, y + 424, 0, 2.2, 70, STEEL, { kind: 3 });
        T.cyl(0, y + 494, 0, 0.9, 47, STEEL, { kind: 3 });
        T.light(0, y + 541.5, 0, 'beacon');
        for (const [a, b] of [[-20, -20], [20, -20], [20, 20], [-20, 20]]) T.light(a, y + 420, b, 'flood');
        T.text('ONE WORLD TRADE CENTER', 0, y + 6, 30.8, 1.6, 0, 1, 50);
        // the two square pools of the memorial, south of the tower
        T.water(-55, -105, 52, 52, y - 0.2, false); T.water(40, -150, 52, 52, y - 0.2, false);
        for (const [a, b] of [[-90, -70], [-20, -70], [5, -115], [75, -115], [-55, -140], [40, -185]]) T.tree(a, b, T.G.TREE.BROAD, 1.1);
    },

    // The Flatiron Building: a wedge where Broadway crosses Fifth Avenue, its point towards uptown (87 m)
    flatiron(ctx) {
        const T = tools(ctx), y = T.Y;
        const W = [27, 23, 19, 15, 11, 7.5, 4.2];
        W.forEach((w, k) => {
            const z = -24 + k * 8.2;
            T.fbox(0, z, w, 8.3, y, 6, FAC.MODERN, { tint: 0.9, flags: 1, collide: k % 2 === 0, name: k === 0 ? 'Flatiron Building' : undefined });
            T.fbox(0, z, w, 8.3, y + 6, 76, FAC.MODERN, { tint: 0.98, collide: false });
            T.pbox(0, y + 82, z, w + 1.4, 1.6, 8.6, STONE);
            T.pbox(0, y + 83.6, z, w + 0.4, 3.4, 8.3, STONE_D);
        });
        T.text('FLATIRON', 0, y + 4.4, 29.4, 1.2, 0, 1, 6);
        T.lamp(0, 34);
    },

    // Times Square: the tower at its south end and the one at its north, wrapped in bright boards (no brands: the game's own words)
    timessquare(ctx) {
        const T = tools(ctx), y = T.Y;
        const BOARD = [0xe8322c, 0x18a0e0, 0xf2c200, 0x1fb85a, 0xe84aa0, 0xf07818, 0x7a4ae0, 0xf0f0f0];
        const tower = (lz, w, d, h, face, words) => {
            T.fbox(0, lz, w, d, y, h, FAC.DARK_GOLD, { tint: 0.7, flags: 1 });
            // boards up the front, and narrower ones on the two sides
            let yy = y + 7, k = 0;
            while (yy < y + h - 6) {
                const bh = 7 + (k * 5) % 9, col = BOARD[(k * 3 + (face ? 1 : 0)) % BOARD.length];
                T.pbox(0, yy, lz + (face ? -1 : 1) * (d / 2 + 0.35), w * 0.92, bh, 0.5, col);
                for (const e of [-1, 1]) T.pbox(e * (w / 2 + 0.35), yy + 1, lz, 0.5, bh * 0.8, d * 0.7, BOARD[(k * 3 + 4 + e) % BOARD.length]);
                const word = words[k % words.length];
                if (word) T.text(word, 0, yy + bh / 2, lz + (face ? -1 : 1) * (d / 2 + 0.7), Math.min(3.6, bh * 0.5), face ? 2 : 0, 1, w * 0.84);
                // (round 22: the board is a screen at night: it glows and throws its colour on the street, render/citynight.js)
                T.light(0, yy + bh, lz + (face ? -1 : 1) * (d / 2 + 2), 'flood', { screen: { col, w: w * 0.92, h: bh, rot: T.yaw + (face ? Math.PI : 0), off: -1.3 } });
                yy += bh + 1.6; k++;
            }
            T.cyl(0, y + h, lz, 0.4, 10, STEEL, { kind: 3 });
            T.light(0, y + h + 10.5, lz, 'beacon');
        };
        // (the south tower looks uptown over the square; the north one looks back down it)
        tower(-150, 18, 26, 111, false, ['TIMES SQUARE', 'NEW YORK', 'OPEN ALL NIGHT', 'TONIGHT 8 PM', 'THE CROSSROADS']);
        tower(150, 22, 16, 46, true, ['TIMES SQUARE', 'ON STAGE NOW', 'NEW YORK', 'TICKETS']);
        // the red steps at the north end
        for (let k = 0; k < 8; k++) T.pbox(0, y + k * 0.45, 128 - k * 1.2, 16, 0.45, 9.6 - k * 1.2, 0xc8202a, { collide: k === 0 });
        for (const z of [-90, -30, 30, 90]) for (const e of [-1, 1]) T.lamp(e * 14, z, 9);
    },

    // Grand Central Terminal: a limestone hall with three great arched windows, columns, a clock under a group of
    // figures, and a low copper roof; its front looks down Park Avenue
    grandcentral(ctx) {
        const T = tools(ctx), y = T.Y;
        // (round 22: 78 m wide, not 92: the game's Park Avenue passes on both sides, 105 m apart, and the terminal has to stand between its two roadways)
        T.fbox(0, 0, 78, 64, y, 9, FAC.MODERN, { tint: 0.92, flags: 1, name: 'Grand Central Terminal' });
        T.fbox(0, 0, 74, 60, y + 9, 23, FAC.MODERN, { tint: 0.99, collide: false });
        T.pbox(0, y + 32, 0, 79, 1.6, 65, STONE);
        T.pbox(0, y + 33.6, 0, 68, 4, 52, STONE_D);
        ctx.G.gable(...T.at(0, 0), 66, 50, y + 37.6, 7, T.yaw, COPPER);
        // the front: three arched windows between pairs of columns
        for (const e of [-1, 0, 1]) {
            T.pbox(e * 21, y + 10, 30.3, 13, 17, 0.5, COL.glass);
            T.cyl(e * 21, y + 27, 30.3, 6.5, 0.6, COL.glass, { kind: 1 });
            for (const s of [-1, 1]) T.cyl(e * 21 + s * 8.6, y + 9, 31.4, 1.2, 22, STONE, { kind: 1 });
        }
        // the clock and the figures over it
        T.pbox(0, y + 33.6, 30.6, 22, 7, 3, STONE);
        T.cyl(0, y + 35, 32.3, 3.2, 0.5, 0xe8e0c8, { kind: 1 });
        T.pbox(0, y + 40.6, 30.6, 9, 6, 2.6, STONE_D); T.pbox(-9, y + 40.6, 30.6, 5, 3.4, 2.4, STONE_D); T.pbox(9, y + 40.6, 30.6, 5, 3.4, 2.4, STONE_D);
        T.text('GRAND CENTRAL TERMINAL', 0, y + 30.4, 30.5, 1.5, 0, 1, 70);
        for (const e of [-1, 1]) { T.lamp(e * 34, 36); T.light(e * 21, y + 30, 33, 'flood'); }
    },

    // The towers of a bridge of the map (def.bridge: its name): stone gate towers with two pointed arches (Brooklyn), or
    // steel portals (Manhattan, Williamsburg), a third of the way in from each shore, astride the deck the game built
    bridgeTowers(ctx) {
        const { G, def } = ctx, plan = G.plan;
        const E = (plan.bridgeEdges || []).filter((e) => e.name === def.bridge);
        if (!E.length) return;
        // the bridge's pieces in order along its own length
        const A0 = plan.nodes[E[0].a], ax = Math.abs(plan.nodes[E[E.length - 1].b].x - A0.x) > Math.abs(plan.nodes[E[E.length - 1].b].z - A0.z);
        const mid = (e) => { const a = plan.nodes[e.a], b = plan.nodes[e.b]; return ax ? (a.x + b.x) / 2 : (a.z + b.z) / 2; };
        E.sort((p, q) => mid(p) - mid(q));
        const total = E.reduce((s, e) => s + e.len, 0), stone = def.stone !== false, col = stone ? BRIDGE_STONE : def.color || BLUE, top = def.height || 84;
        for (const f of [0.3, 0.7]) {
            let s = f * total, e = E[0];
            for (const q of E) { e = q; if (s <= q.len) break; s -= q.len; }
            const a = plan.nodes[e.a], b = plan.nodes[e.b], t = Math.min(1, s / e.len), dx = (b.x - a.x) / e.len, dz = (b.z - a.z) / e.len;
            const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, deck = plan.edgeHeight(e, t), hw = (e.deckW || 11) / 2;
            const T = tools({ G, x, z, y: deck, yaw: Math.atan2(dx, dz) });
            if (stone) {
                // three piers and two pointed arches over the roadway
                for (const lx of [-hw - 3.5, 0, hw + 3.5]) T.pbox(lx, -8, 0, lx === 0 ? 3 : 5.5, top + 8, 9, col, { collide: lx !== 0 });
                T.pbox(0, deck + 26, 0, 2 * hw + 12, top - deck - 26, 9, col);
                for (const e2 of [-1, 1]) { T.pbox(e2 * (hw / 2 + 0.8), deck + 20, 0, hw * 0.55, 6.2, 9, col); T.pbox(e2 * (hw / 2 + 0.8), deck + 14.5, 0, hw * 0.28, 5.6, 9.1, 0x1a1c20); }
                T.pbox(0, top, 0, 2 * hw + 14, 2.2, 10.4, STONE_D);
            } else {
                for (const e2 of [-1, 1]) { T.pbox(e2 * (hw + 2.4), -8, 0, 3.4, top + 8, 5, col, { collide: true }); T.cyl(e2 * (hw + 2.4), top, 0, 1.4, 5, col, { kind: 1 }); }
                for (const yy of [deck + 9, deck + 9 + (top - deck - 9) * 0.5, top - 4]) T.pbox(0, yy, 0, 2 * hw + 8, 3, 4.4, col);
            }
            T.light(0, top + 3, 0, 'beacon');
            // the main cables: two lines of short straight pieces from the tower's top down towards the deck on either hand
            for (const dir of [-1, 1]) for (const e2 of [-1, 1]) for (let k = 0; k < 9; k++) {
                const u0 = k / 9, u1 = (k + 1) / 9, L = total * 0.27, y0 = top - (top - deck - 2) * (1 - (1 - u0) * (1 - u0)), y1 = top - (top - deck - 2) * (1 - (1 - u1) * (1 - u1));
                const zc = dir * L * (u0 + u1) / 2, len = Math.hypot(L / 9, y1 - y0);
                T.pbox(e2 * (hw + 1.2), (y0 + y1) / 2 - 0.25, zc, 0.5, 0.5 + Math.abs(y1 - y0), L / 9 + 0.2, stone ? GREY : col);
                void len;
            }
        }
    },

    // The Statue of Liberty on her island in the bay (brought nearer than she stands, so that she is seen from the
    // Battery): a granite star of a fort, a pedestal, and the copper figure with her torch raised (93 m to the flame)
    liberty(ctx) {
        const T = tools(ctx), y = 2.6;
        T.pbox(0, -10, 0, 150, 12.6, 110, 0x7a8a6a, { collide: true });
        T.cyl(0, -10, 0, 78, 12.4, 0x7a8a6a, { collide: true });
        T.pbox(0, y, 0, 64, 7, 64, GRANITE, { collide: true }); T.pbox(0, y, 0, 64, 7, 64, GRANITE, { turn: Math.PI / 4 });
        T.pbox(0, y + 7, 0, 30, 9, 30, STONE_D, { collide: true });
        T.pbox(0, y + 16, 0, 22, 20, 22, STONE);
        T.pbox(0, y + 36, 0, 26, 2, 26, STONE_D);
        T.pbox(0, y + 38, 0, 17, 7, 17, STONE);
        // the figure: robe, shoulders, head and crown, the tablet in the left arm, the right arm and the torch
        T.cyl(0, y + 45, 0, 5.2, 16, COPPER, { kind: 1 });
        T.cyl(0, y + 61, 0, 4.2, 12, COPPER, { kind: 1 });
        T.pbox(0, y + 71, 0, 10.5, 4.2, 5, COPPER);
        T.cyl(0, y + 75.2, 0, 1.5, 2, COPPER, { kind: 1 });
        T.cyl(0, y + 77.2, 0, 2.3, 4.4, COPPER, { kind: 1 });
        for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.42; T.pbox(Math.sin(a) * 3.3, y + 81.2 + Math.cos(a) * 1.4, 0.6, 0.45, 3.2, 0.45, COPPER, { turn: 0 }); }
        T.pbox(-5.6, y + 62, 2.2, 3, 7, 1.2, COPPER, { turn: 0.3 });
        T.cyl(5.4, y + 73, 0.4, 1.15, 14, COPPER, { kind: 1 });
        T.cyl(5.4, y + 87, 0.4, 1.9, 1.2, COPPER, { kind: 1 });
        T.cyl(5.4, y + 88.2, 0.4, 1.0, 2.6, 0xe8b830, { kind: 1 });
        T.light(5.4, y + 91.4, 0.4, 'beacon');
        for (const [a, b] of [[-20, 20], [20, 20], [20, -20], [-20, -20]]) T.light(a, y + 9, b, 'flood');
        for (const [a, b] of [[-55, 30], [55, 30], [-50, -30], [50, -30], [0, 45]]) T.tree(a, b, T.G.TREE.BROAD, 1.0);
    },

    // The Pond at the south end of Central Park, with its stone bridge and the trees round it
    pond(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-120, -90, 120, 60, 'grass');
        T.water(0, 0, 150, 58, y - 0.6, true);
        // the bridge across its narrow end
        T.pbox(52, y - 0.8, 0, 7, 1.2, 36, STONE_D, { collide: true });
        T.pbox(52, y + 0.4, 0, 8, 0.9, 30, STONE);
        for (const e of [-1, 1]) T.pbox(52 + e * 3.6, y + 1.3, 0, 0.5, 0.9, 30, STONE_D);
        for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2, r = 0.9 + 0.25 * Math.sin(k * 2.3); T.tree(Math.cos(a) * 95 * r, Math.sin(a) * 48 * r - 4, T.G.TREE.BROAD, 0.9 + 0.5 * ((k * 7) % 5) / 5); }
        for (const [a, b] of [[-70, 44], [10, 46], [80, 40]]) T.lamp(a, b, 5);
        T.text('CENTRAL PARK', 0, y + 2.4, 58, 1.0, 0, 2);
    },
};
