// The places people know in Seattle's middle and south (round 30), each an original model made of the game's own
// primitives at its hook (data/cities/seattle.js `landmarks`): facade boxes for the walls (their windows light at night),
// plain boxes and drums for the rest, the game's lamps and beacons, lettering for the names. No model, texture or logo
// comes from anywhere else, and the names are descriptive or invented. (./north.js: the canal, the lake and the hills.)
import { tools, COL, FAC } from './kit.js';
import { SEA_SITES } from './sites.js';

const scol = {
    white: 0xeceef0, needle: 0xf2f0e8, roof: 0xd89a3a, glass: 0x2a4050, sea: 0x2a8a6a, navy: 0x1c2c48, steel: 0x8a9098, iron: 0x24342c,
    orange: 0xe0702a, brick: 0x8a3a2a, roofDark: 0x3e3a36, neon: 0xd83a2a, ice: 0xe4f0f4, fish: 0xb8c0c8, wood: 0x7a5a3e, pile: 0x4a3a2c,
    turf: 0x3f8a3a, dirt: 0xb08050, black: 0x15171c, foam: 0xdcefff, concrete: 0xb8b4ac,
};
const TAU = Math.PI * 2;
// the needle tower's six legs: [which of the three pairs, which side of the pair]
const NEEDLE_LEGS = [[0, -1], [0, 1], [1, -1], [1, 1], [2, -1], [2, 1]];

// a long pitched roof over a box: ridge along local x (length L), w across, its eaves at height y, h high
function ridge(T, lx, lz, L, w, y, h, color) { T.G.gable(...T.at(lx, lz), w, L, y, h, T.yaw + Math.PI / 2, color); }

export const landmarks = {
    // The needle tower: a slim waisted tower of three white legs that pinch in to a ring two-fifths of the way up and
    // open again under a flying-saucer top (a ring of glass with a deck round it, a gold roof), a spire with a beacon.
    // Built as the legs' short drums stepping in and out, the saucer as stacked drums (184 m).
    needle(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-34, -34, 34, 34, 'plaza');
        // the pavilion at the foot and the lift shaft up the middle
        T.round(0, 0, 9, y, 6, FAC.GLASS_TEAL, 6, { name: 'The Needle Tower', tint: 0.95 });
        T.pbox(0, y + 6, 0, 19, 0.6, 19, scol.white);
        T.cyl(0, y + 6.4, 0, 2.4, 146, scol.white, { collide: true });
        // the three pairs of legs: sloped pieces drawn by runtime.js from here (the fixed scenery has only level
        // pieces); here only their feet, which are what a car or a player bumps into
        SEA_SITES.NEEDLE = { x: T.X, z: T.Z, y, yaw: T.yaw };
        for (const [k, f] of NEEDLE_LEGS) { const a = k * TAU / 3 + 0.5 + f * 0.17; T.cyl(Math.cos(a) * 15, y, Math.sin(a) * 15, 1.6, 3, scol.needle, { collide: true }); }
        // the waist ring, where the legs meet
        T.cyl(0, y + 57.5, 0, 6.4, 2.4, scol.needle);
        // the saucer: stepped underside, the glass ring of the restaurant, the deck, the gold roof and its halo
        T.cyl(0, y + 140, 0, 10.5, 2.2, scol.needle);
        T.cyl(0, y + 142, 0, 15, 2.2, scol.needle);
        T.cyl(0, y + 144, 0, 19, 2.2, scol.needle);
        T.cyl(0, y + 146, 0, 20.5, 5.4, scol.glass);
        T.cyl(0, y + 151.2, 0, 22.5, 1.0, scol.needle);
        T.cyl(0, y + 152, 0, 18.5, 2.2, scol.roof);
        T.cyl(0, y + 154, 0, 14, 2.2, scol.roof);
        T.cyl(0, y + 156, 0, 9, 2.2, scol.roof);
        T.cyl(0, y + 158, 0, 4.5, 2.2, scol.roof);
        // the spire and its beacon
        T.cyl(0, y + 160, 0, 0.9, 22, scol.white, { kind: 3 });
        T.light(0, y + 183, 0, 'beacon');
        for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; T.light(Math.cos(a) * 23, y + 151, Math.sin(a) * 23, 'flood'); }
        for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.26; T.lamp(Math.cos(a) * 28, Math.sin(a) * 28, 6); }
        T.pbox(0, y, 30, 14, 1.4, 1.2, COL.granite, { collide: true });
        T.text('THE NEEDLE TOWER', 0, y + 0.8, 30.65, 0.8, 0, 1, 13);
    },

    // The fairground at the foot of the tower: a carousel under a striped roof, a drop tower, a little coaster on its
    // trestles, food stalls with awnings, lamps and firs round the edge
    fair(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.ground(-48, -48, 48, 48, 'plaza');
        // the carousel
        T.cyl(-22, y, -18, 8, 0.8, scol.concrete, { collide: true });
        for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; T.cyl(-22 + Math.cos(a) * 6.8, y + 0.8, -18 + Math.sin(a) * 6.8, 0.15, 4.2, 0xd8b040, { kind: 3 }); }
        T.cyl(-22, y + 0.8, -18, 1.2, 4.4, 0xd8b040);
        for (let k = 0; k < 6; k++) T.cyl(-22, y + 5 + k * 0.7, -18, 8.4 - k * 1.35, 0.72, k % 2 ? scol.white : 0xc83a3a);
        T.cyl(-22, y + 9.2, -18, 0.2, 1.6, 0xd8b040, { kind: 3 });
        // the drop tower and its ring of seats
        T.cyl(24, y, -22, 2.6, 1.0, scol.concrete, { collide: true });
        T.cyl(24, y + 1, -22, 1.6, 54, scol.steel, { collide: true });
        T.cyl(24, y + 12, -22, 3.4, 2.2, 0x2a6ac8);
        T.cyl(24, y + 55, -22, 2.2, 1.6, 0xc83a3a);
        T.light(24, y + 57, -22, 'beacon');
        // the little coaster: a loop of track on trestles round the north-east corner, rising to the far side
        const pts = [];
        for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; pts.push([20 + Math.cos(a) * 18, 14 + Math.sin(a) * 12, 3 + 4 * (1 + Math.sin(a + 0.6))]); }
        for (let k = 0; k < pts.length; k++) {
            const [x0, z0, h0] = pts[k], [x1, z1, h1] = pts[(k + 1) % pts.length], L = Math.hypot(x1 - x0, z1 - z0), hh = (h0 + h1) / 2;
            T.cyl(x0, y, z0, 0.22, h0, scol.white, { kind: 3 });
            T.pbox((x0 + x1) / 2, y + hh - 0.1, (z0 + z1) / 2, 1.4, 0.55, L + 0.6, 0xc83a3a, { turn: Math.atan2(x1 - x0, z1 - z0) });
        }
        // the food stalls along the south side
        const AW = [0xc83a3a, 0x2a6ac8, 0xe8b830, 0x2a8a5a, 0xe86aa0];
        for (let k = 0; k < 5; k++) {
            const lx = -36 + k * 12;
            T.pbox(lx, y, 38, 6, 2.6, 4, scol.white, { collide: true });
            T.pbox(lx, y + 2.6, 36.2, 6.6, 0.3, 2.4, AW[k]);
            T.pbox(lx, y + 2.6, 38, 6.2, 0.9, 4.2, AW[(k + 2) % 5]);
        }
        for (let k = 0; k < 6; k++) G.prop(G.PROP.CAFESET, ...T.at(-34 + k * 12, 28), T.yaw);
        for (const [a, b] of [[-44, -44], [44, -44], [-44, 10], [44, 44], [-44, 44], [0, -44]]) T.lamp(a, b, 6);
        for (const [a, b] of [[-40, -30], [-40, 24], [40, -40], [-8, -42], [10, 44], [-28, 46]]) T.tree(a, b, G.TREE.PINE, 1.5);
        T.text('CENTER FAIRGROUND', -36, y + 3.7, 40.1, 0.6, 0, 0, 6);
    },

    // The dome fountain: a wide shallow bowl, a silver dome in the middle with a ring of jets round it
    fountain(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-28, -28, 28, 28, 'plaza');
        T.cyl(0, y, 0, 23, 0.4, COL.concrete, { kind: 1, collide: true });
        T.water(0, 0, 42, 42, y + 0.5, true);
        T.dome(0, y + 0.4, 0, 5.5, 3.6, scol.steel, 7);
        for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; T.cyl(Math.cos(a) * 6.4, y + 0.4, Math.sin(a) * 6.4, 0.18, 2.5 + (k % 3) * 2.2, scol.foam); }
        T.cyl(0, y + 4, 0, 0.35, 9, scol.foam);
        for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.2; T.lamp(Math.cos(a) * 26, Math.sin(a) * 26, 5); }
    },

    // The market on the bluff: a long low brick hall along the bay side of its block under a dark pitched roof, an
    // arcade along its front, the fish counter in the middle with its ice, the produce stalls under striped awnings in
    // the square in front, a newer arcade across the square, and on the corner the big sign with the clock, lit red at
    // night. The hook turns it with the grid: local x along the shore, the front (+z) inland.
    market(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.ground(-48, -38, 48, 38, 'plaza');
        // the hall (the bay side, local -z) and its roof
        T.fbox(0, -18, 94, 22, y, 8, FAC.BRICK_RED, { flags: 1, name: 'Bluff Market', tint: 0.95 });
        ridge(T, 0, -18, 94.4, 22.6, y + 8, 4.2, scol.roofDark);
        // the arcade along its front: a canopy on iron posts
        T.pbox(0, y + 3.6, -4.2, 94, 0.35, 5.6, 0x5a2a22);
        for (let k = 0; k < 13; k++) T.cyl(-45 + k * 7.5, y, -1.9, 0.16, 3.65, scol.iron, { kind: 3 });
        // the fish counter in the middle of the arcade: ice in a long tray, the catch on it, a sign over it
        T.pbox(0, y, -5.4, 16, 1.0, 2.2, scol.white, { collide: true });
        T.pbox(0, y + 1.0, -5.4, 15.4, 0.22, 1.8, scol.ice);
        for (let k = 0; k < 12; k++) T.pbox(-6.6 + k * 1.2, y + 1.22, -5.4 + (k % 2 ? 0.3 : -0.3), 0.95, 0.16, 0.3, k % 3 ? scol.fish : 0xd86a4a);
        T.text('FISH', 0, y + 4.5, -1.35, 0.8, 0, 1, 6);
        // the produce stalls in the square
        const AW = [0xc83a3a, 0x2a8a5a, 0xe8b830, 0x2a6ac8];
        for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) {
            const lx = -36 + k * 13, lz = 8 + r * 10;
            T.pbox(lx, y, lz, 5, 0.95, 2, scol.wood, { collide: true });
            for (const e of [-1, 1]) T.cyl(lx + e * 2.4, y, lz - 0.9, 0.06, 2.6, scol.iron, { kind: 3 });
            T.pbox(lx, y + 2.6, lz, 5.4, 0.18, 2.6, AW[(k + r) % 4]);
            G.prop(G.PROP.PRODUCE, ...T.at(lx, lz + 1.6), T.yaw);
        }
        // the newer arcade across the square (the inland side)
        T.fbox(14, 31, 60, 12, y, 7, FAC.BRICK_BROWN, { tint: 0.92 });
        ridge(T, 14, 31, 60.4, 12.4, y + 7, 2.6, scol.roofDark);
        // the sign on the corner: two posts, the board, the clock over it (lit red at night: data's night.glows)
        for (const e of [-1, 1]) T.cyl(-38 + e * 6.2, y, 1.5, 0.22, 13.5, scol.iron, { kind: 3, collide: true });
        T.pbox(-38, y + 8, 1.5, 13.4, 2.6, 0.3, scol.black);
        T.text('BLUFF MARKET', -38, y + 9.3, 1.72, 1.6, 0, 1, 12.4);
        T.text('BLUFF MARKET', -38, y + 9.3, 1.28, 1.6, 2, 1, 12.4);
        T.pbox(-38, y + 10.6, 1.5, 4.6, 4.6, 0.28, scol.neon);
        T.pbox(-38, y + 10.9, 1.5, 4.0, 4.0, 0.34, 0xf4f0e0);
        T.pbox(-38, y + 12.8, 1.5, 0.22, 1.7, 0.4, scol.black);
        T.pbox(-37.4, y + 12.82, 1.5, 1.2, 0.2, 0.4, scol.black);
        T.text('FARMERS  FISH  FLOWERS', -38, y + 7.3, 1.72, 0.55, 0, 0, 12);
        T.light(-38, y + 13, 3.2, 'flood');
        for (const [a, b] of [[-46, 4], [46, 4], [-20, 26], [46, 26], [-46, 34]]) T.lamp(a, b, 5.5);
        T.text('BLUFF MARKET', 0, y + 6.6, -6.95, 1.3, 0, 1, 40);
    },

    // The glass library: five floors of glass trays stacked off-centre, each a little turned and pushed out past the
    // one under it, so the whole reads as slanting planes of glass in a net of steel
    library(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-44, -36, 44, 36, 'plaza');
        const trays = [[0, 0, 62, 40, 0, 9, 0], [4, -3, 66, 42, 9, 8, 0.05], [8, 2, 60, 38, 17, 10, -0.06], [2, 6, 54, 34, 27, 9, 0.08], [-4, 2, 46, 30, 36, 12, -0.04], [-6, -2, 38, 26, 48, 7, 0.05]];
        trays.forEach(([lx, lz, w, d, y0, h, turn], k) => {
            T.fbox(lx, lz, w, d, y + y0, h, FAC.GLASS_TEAL, { tint: 0.9 + 0.03 * (k % 2), turn, name: k === 0 ? 'The Glass Library' : undefined, flags: k === 0 ? 1 : 0 });
            // the steel net: a band at each tray's lip
            T.pbox(lx, y + y0 + h - 0.4, lz, w + 0.5, 0.45, d + 0.5, scol.steel, { turn });
        });
        // the steel ribs over the front
        for (let k = 0; k < 7; k++) T.pbox(-27 + k * 9, y, 20.4, 0.35, 34, 0.35, scol.steel);
        T.pbox(-0.4, y + 34, 20.4, 55, 0.35, 0.35, scol.steel);
        for (const [a, b] of [[-38, 30], [38, 30], [-38, -30], [38, -30]]) T.lamp(a, b, 5.5);
        T.text('THE GLASS LIBRARY', 0, y + 7, 20.65, 1.2, 0, 1, 30);
    },

    // The black tower: the tallest downtown, black glass on a plan of three overlapping lobes, stepping in twice near the
    // top, with a beacon on its roof (288 m)
    blacktower(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-40, -36, 40, 36, 'plaza');
        T.fbox(0, 0, 54, 44, y, 12, FAC.CONCRETE, { flags: 1, name: 'Columbia Black Tower', tint: 0.5 });
        const stage = (w, d, y0, h) => { for (let k = 0; k < 3; k++) T.fbox(0, 0, w, d, y + y0, h, FAC.DARK_GOLD, { tint: 0.3, turn: k * Math.PI / 3 }); };
        stage(42, 26, 12, 190); stage(36, 22, 202, 52); stage(28, 17, 254, 30);
        T.pbox(0, y + 284, 0, 14, 2, 14, scol.black);
        T.cyl(0, y + 286, 0, 0.5, 3, COL.white, { kind: 3 });
        T.light(0, y + 289.5, 0, 'beacon');
        for (const [a, b] of [[-34, 30], [34, 30]]) T.lamp(a, b, 5.5);
        T.text('COLUMBIA BLACK TOWER', 0, y + 9.6, 22.2, 1.2, 0, 1, 40);
    },

    // The pergola on the old square: a long canopy of glass on iron posts with lace-like brackets, benches and maples,
    // and the old brick block behind it
    pergola(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.ground(-46, -36, 46, 36, 'cobble');
        for (let k = 0; k < 8; k++) for (const e of [-1, 1]) {
            T.cyl(-17.5 + k * 5, y, -6 + e * 3.4, 0.18, 4.2, scol.iron, { kind: 3, collide: true });
            T.pbox(-17.5 + k * 5, y + 3.7, -6 + e * 2.6, 0.2, 0.6, 1.8, scol.iron);
        }
        T.pbox(0, y + 4.2, -6, 38, 0.3, 8.6, 0x6a8a7a);
        T.pbox(0, y + 4.5, -6, 38.4, 0.25, 0.4, scol.iron);
        for (let k = 0; k < 4; k++) G.prop(G.PROP.BENCH, ...T.at(-12 + k * 8, -12), T.yaw);
        for (const [a, b] of [[-34, -26], [-30, 8], [30, 8], [34, -26], [0, -28]]) T.tree(a, b, G.TREE.BROAD, 1.2);
        T.fbox(0, 24, 88, 22, y, 22, FAC.BRICK_BROWN, { tint: 0.95, name: 'The Pioneer Block' });
        T.pbox(0, y + 22, 24, 88.6, 1.0, 22.6, scol.brick);
        for (const [a, b] of [[-24, -14], [24, -14], [-24, 2], [24, 2]]) T.lamp(a, b, 4.5);
        T.text('PIONEER SQUARE', 0, y + 0.6, -13.4, 0.5, 0, 2);
        T.text('THE PIONEER BLOCK', 0, y + 18.5, 12.8, 1.2, 0, 1, 40);
    },

    // The big wheel on the pier: the game's own turning wheel (world/landmarks.js builds and turns it), with a ticket
    // hall at its foot and a chowder house further out on the pier
    wheel(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-30, -14, 30, 14, 'plaza');
        ctx.G.C.landmarks.wheel = { x: T.X, z: T.Z, y };
        T.fbox(0, 10, 16, 6, y, 4.6, FAC.SHOP1, { flags: 1, name: 'The Pier Wheel' });
        T.text('THE PIER WHEEL', 0, y + 5.4, 13.15, 1.0, 0, 1, 14);
        T.fbox(-44, 0, 20, 16, y, 6, FAC.WOOD, { name: 'Pier Chowder House', tint: 1.0 });
        ridge(T, -44, 0, 20.4, 16.4, y + 6, 2.8, scol.sea);
        T.text('CHOWDER', -44, y + 4.6, 8.2, 0.9, 0, 1, 10);
        for (const e of [-1, 1]) T.lamp(e * 22, 12, 5);
    },

    // The ferry terminal on its pier: a long low hall of glass under a white roof, the walkway out to the slip, and the
    // slip itself in the water beside the pier (found by rule: the gap of water south of the pier, at the bulkhead),
    // with its wing walls of timber piles and the ramp the cars drive down. The ferries tie up there (runtime.js).
    ferrydock(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G, plan = G.plan;
        const wet = (lx, lz) => T.H(lx, lz) < 0;
        T.ground(-40, -16, 40, 18, 'plaza');
        T.fbox(0, 4, 64, 22, y, 10, FAC.GLASS_TEAL, { flags: 1, name: 'Bay Ferry Terminal', tint: 0.95 });
        T.pbox(0, y + 10, 4, 68, 0.8, 26, scol.white);
        T.pbox(0, y + 10.8, 4, 40, 1.6, 16, scol.white);
        T.text('BAY FERRY TERMINAL', 0, y + 8, 15.2, 1.2, 0, 1, 44);
        T.text('FERRIES', 0, y + 8, -7.2, 1.2, 2, 1, 30);
        // the gap of water to the south, and the bulkhead the ferries nose up to
        let n0 = null; for (let d = 0; d < 120 && n0 === null; d += 2) if (wet(0, -d)) n0 = -d;
        if (n0 === null) throw new Error('no water by the terminal');
        let n1 = n0; while (n1 > n0 - 260 && wet(0, n1 - 2)) n1 -= 2;
        const bz = (n0 + n1) / 2, half = (n0 - n1) / 2;
        let sx = 0; while (sx < 400 && wet(sx + 2, bz)) sx += 2;
        if (sx < 30 || half < 22) throw new Error('no room for the slip');
        // the slip's wing walls (timber piles in rows) and the ramp
        for (const e of [-1, 1]) for (let k = 0; k < 9; k++) {
            const lx = sx - 4 - k * 3.4, lz = bz + e * 15;
            T.cyl(lx, Math.min(T.H(lx, lz), -1) - 0.5, lz, 0.42, -Math.min(T.H(lx, lz), -1) + 2.5 + (k === 8 ? 1.2 : 0), scol.pile, { collide: true });
        }
        for (const e of [-1, 1]) T.pbox(sx - 17.6, -0.2, bz + e * 15, 28, 1.5, 0.7, scol.wood);
        T.pbox(sx - 2, -0.6, bz, 6, y + 0.4, 14, scol.steel);
        // the covered gangway the foot passengers walk down, beside the car ramp
        T.pbox(sx - 8, -0.5, bz + 9, 12, y + 4, 2.6, scol.white);
        for (let k = 0; k < 4; k++) T.lamp(-30 + k * 20, -12, 5.5);
        // what the ferries' running part needs: where a ferry lies in the slip (its middle 64 m out from the bulkhead)
        const [fx, fz] = T.at(sx - 64, bz), [bx] = T.at(sx, bz);
        SEA_SITES.FERRY = { x: fx, z: fz, shore: bx, half };
        // and a boat to use, tied up off the end of the pier
        if (G.C.spots && G.C.spots.boats) { const [px, pz] = T.at(-150, bz); if (plan.heightAt(px, pz) < -1) G.C.spots.boats.push({ x: px, z: pz, kind: 0 }); }
    },

    // The football stadium: long stands on both sides under two steel arches that carry their roofs, open ends, a green
    // pitch; plaza all round
    stadium(ctx) {
        const T = tools(ctx), y = T.Y, W = 220, D = 176;
        T.ground(-W / 2 - 10, -D / 2 - 10, W / 2 + 10, D / 2 + 10, 'plaza');
        for (const e of [-1, 1]) T.fbox(0, e * (D / 2 - 15), W - 30, 30, y, 30, FAC.CONCRETE, { tint: 0.88, flags: e > 0 ? 1 : 0, name: e > 0 ? 'Rainfield Stadium' : undefined });
        for (const e of [-1, 1]) T.fbox(e * (W / 2 - 12), 0, 24, D - 60, y, 16, FAC.CONCRETE, { tint: 0.84 });
        T.pbox(0, y + 0.1, 0, W - 60, 0.2, D - 70, scol.turf);
        T.pbox(0, y + 0.32, 0, 0.3, 0.04, D - 72, COL.white);
        for (const e of [-1, 1]) T.pbox(e * 52, y + 0.32, 0, 0.3, 0.04, D - 72, COL.white);
        // the stands' raked seats inside
        for (const e of [-1, 1]) for (let k = 0; k < 3; k++) T.pbox(0, y, e * (D / 2 - 30 - 6 + k * 6), W - 40, 9 + k * 7, 8, k === 2 ? 0xc8ccd0 : scol.navy);
        // the arches over the long stands, stepped boxes from end to end, and the roofs hung under them
        for (const e of [-1, 1]) {
            const z = e * (D / 2 - 15);
            for (let k = 0; k < 15; k++) {
                const t0 = k / 15, t1 = (k + 1) / 15, h0 = 30 + 34 * Math.sin(Math.PI * t0), h1 = 30 + 34 * Math.sin(Math.PI * t1), lx = -W / 2 + 10 + (W - 20) * (t0 + t1) / 2;
                T.pbox(lx, y + Math.min(h0, h1) - 0.4, z, (W - 20) / 15 + 0.6, Math.abs(h1 - h0) + 2.4, 3, scol.white);
            }
            T.pbox(0, y + 30, z - e * 6, W - 30, 1.2, 30, 0xb8bcc4);
            for (const s of [-1, 1]) T.pbox(s * (W / 2 - 10), y, z, 3, 31, 3, scol.white, { collide: true });
        }
        for (const [a, b] of [[-W / 2 + 4, -D / 2 + 4], [W / 2 - 4, -D / 2 + 4], [-W / 2 + 4, D / 2 - 4], [W / 2 - 4, D / 2 - 4]]) { T.cyl(a, y, b, 0.7, 44, COL.steel, { kind: 3, collide: true }); T.light(a, y + 44, b, 'flood'); }
        T.text('RAINFIELD STADIUM', 0, y + 26, D / 2 + 0.2, 3.2, 0, 1, 110);
        T.text('HOME OF THE EMERALD CITY LUMBERJACKS', 0, y + 26, -D / 2 - 0.2, 2.4, 2, 1, 120);
        for (let k = 0; k < 6; k++) T.lamp(-W / 2 + 10 + k * (W - 20) / 5, D / 2 + 6, 6);
    },

    // The ballpark with the roof that slides: brick and steel stands round three sides of the field, the diamond in the
    // corner, the outfield open to the east, and the three great roof panels parked over the outfield on their towers
    // (the roof is open today)
    diamond(ctx) {
        const T = tools(ctx), y = T.Y, W = 210, D = 180;
        T.ground(-W / 2 - 10, -D / 2 - 10, W / 2 + 10, D / 2 + 10, 'plaza');
        T.fbox(-W / 2 + 14, 0, 28, D - 20, y, 28, FAC.BRICK_RED, { tint: 0.95, flags: 1, name: 'Sound Diamond' });
        for (const e of [-1, 1]) T.fbox(-20, e * (D / 2 - 12), W - 90, 24, y, 24, FAC.BRICK_RED, { tint: 0.92 });
        T.pbox(10, y + 0.1, 0, W - 50, 0.2, D - 50, scol.turf);
        T.pbox(-40, y + 0.32, 0, 34, 0.06, 34, scol.dirt, { turn: Math.PI / 4 });
        for (let k = 0; k < 3; k++) T.pbox(-W / 2 + 34 + k * 7, y, 0, 8, 8 + k * 6, D - 50, k === 2 ? 0xd8d8dc : 0x2a5a4a);
        // the outfield wall and the scoreboard
        T.pbox(W / 2 - 22, y, 0, 2, 4, D - 40, scol.sea, { collide: true });
        T.pbox(W / 2 - 20, y, -40, 3, 18, 3, scol.steel, { collide: true });
        T.pbox(W / 2 - 20, y + 10, -40, 3.4, 12, 34, scol.black);
        // the roof panels, parked over the outfield on four towers (lattice legs of drums), the rails across the top
        for (const e of [-1, 1]) T.cyl(W / 2 - 6, y, e * (D / 2 - 4), 1.6, 62, scol.steel, { collide: true });
        for (const e of [-1, 1]) T.pbox(W / 2 - 6, y + 60, e * (D / 2 - 4), 10, 2.4, 3.6, scol.steel);
        T.pbox(W / 2 - 6, y + 62, 0, 8, 1.6, D, scol.steel);
        for (let k = 0; k < 3; k++) T.pbox(W / 2 - 22 - k * 12, y + 63.4 + k * 1.6, 0, 40, 1.8, D - 6, [0xb8bcc4, 0xa8acb4, 0xc4c8ce][k]);
        for (let k = 0; k < 6; k++) T.light(-W / 2 + 30 + k * 30, y + 40, D / 2 - 12, 'flood');
        for (const e of [-1, 1]) for (let k = 0; k < 3; k++) { const lx = -60 + k * 50, lz = e * (D / 2 - 12); T.cyl(lx, y + 24, lz, 0.5, 20, COL.steel, { kind: 3 }); T.light(lx, y + 44, lz, 'flood'); }
        T.text('SOUND DIAMOND', -20, y + 20, D / 2 + 0.2, 3.4, 0, 1, 100);
        T.text('HOME OF THE PUGET SOUND STEELHEADS', -20, y + 20, -D / 2 - 0.2, 2.4, 2, 1, 110);
        for (let k = 0; k < 6; k++) T.lamp(-W / 2 + 10 + k * (W - 20) / 5, D / 2 + 6, 6);
    },

    // The cranes of Harbor Island: five orange container cranes along the island's east quay, their booms out over the
    // waterway, and rows of containers stacked behind them. One crane stands at the hook; the others a block and two
    // blocks up and down the quay (each at the middle of its block, by the grid's own spacing)
    cranes(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        const BOX = [0xc83a2a, 0x2a5a8a, 0x2a8a5a, 0xd8a020, 0x8a8a8a, 0x6a2a6a, 0xe07818];
        let n = 0;
        for (const dz of [-420, -315, 0, 105, 210]) {
            if (T.H(0, dz) < 0.5 || T.H(16, dz) < 0.5) continue;
            const g = Math.min(T.H(-8, dz - 7), T.H(8, dz - 7), T.H(-8, dz + 7), T.H(8, dz + 7));
            // the legs, the sills and the portal
            for (const sx of [-8, 8]) for (const sz of [-7, 7]) T.pbox(sx, g - 0.3, dz + sz, 1.6, 42.3, 1.6, scol.orange, { collide: true });
            for (const sx of [-8, 8]) T.pbox(sx, g + 5, dz, 1.4, 1.6, 15.6, scol.orange);
            for (const sz of [-7, 7]) T.pbox(0, g + 40, dz + sz, 17.6, 2.4, 1.8, scol.orange);
            T.pbox(0, g + 40, dz, 3, 2.4, 15.6, scol.orange);
            // the boom, out over the water and back over the quay, its A-frame and its machinery house
            T.pbox(24, g + 42, dz, 80, 2.6, 3, scol.orange);
            T.pbox(-6, g + 44.6, dz, 2, 14, 2, scol.orange);
            T.pbox(14, g + 57.4, dz, 46, 0.5, 0.5, scol.orange);
            T.pbox(-14, g + 44.6, dz, 8, 4, 6, scol.white);
            T.pbox(44, g + 39.2, dz, 4, 2.8, 4, scol.white);
            T.cyl(44, g + 18, dz, 0.06, 21.2, 0x222222);
            T.light(62, g + 45, dz, 'beacon');
            // the containers stacked behind the crane, in two rows along the quay
            for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
                const lx = -34 + r * 3, lz = dz - 30 + k * 30, hgt = 1 + ((n + k + r) % 3);
                if (T.H(lx, lz) < 0.5) continue;
                for (let s = 0; s < hgt; s++) T.pbox(lx, T.H(lx, lz) + s * 2.6, lz, 2.44, 2.6, 12.2, BOX[(n * 3 + k + r * 2 + s) % BOX.length], { collide: s === 0 });
            }
            // a light mast on the quay
            T.cyl(-20, g, dz + 18, 0.4, 30, COL.steel, { kind: 3 });
            T.light(-20, g + 30, dz + 18, 'flood');
            n++;
        }
        if (!n) throw new Error('no quay for the cranes');
        void G;
    },
};
