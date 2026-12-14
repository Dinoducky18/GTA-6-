// The places people know in New Orleans (round 30), each an original model made of the game's own primitives on the
// plot the map's layout leaves for it (data/cities/neworleans.js `landmarks`): facade boxes for the walls (their windows
// light at night), plain boxes and drums for the rest, pitched roofs, the game's lamps and beacons, neon, lettering for
// the names. No model, texture or logo comes from anywhere else, and the names are descriptive or invented.
//
// Most plots are whole blocks of the fan of streets by the river, turned with it: the hook's `yaw` turns the model's front
// (local +z) to the river. The rest are laid by rule on the map's own ground: the streetcar rails along the avenue the
// hook names, the tombs' chapels and gates in the cemetery grounds, the drum circle in Congo Square (each at the spot of
// its ground furthest from the streets).
import { tools, COL, FAC } from './kit.js';
import { toGame } from '../../miami/consts.js';      // (world/region.js re-exports with a form the game's bundler does not take)
import { ANY_ROAD, ROAD_BY_ID } from '../../plan.js';
import { chainOf, NOLA_SITES } from './sites.js';

const SLATE = 0x2e3238, WHITE = 0xf2f0ea, IRON = COL.iron, GREEN_CAR = COL.streetcar;

// the zone of a hook (def.zone: two corners as [lat, lon]) in the game: { x0, z0, x1, z1 }
function zoneOf(def) {
    const a = toGame(def.zone[0][0], def.zone[0][1]), b = toGame(def.zone[1][0], def.zone[1][1]);
    return { x0: Math.min(a[0], b[0]), z0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), z1: Math.max(a[1], b[1]) };
}
// how far a point is from the nearest roadway's kerb and pavement (negative: on it)
function roomAt(plan, x, z) {
    const nr = plan.nearestRoad(x, z, 120, ANY_ROAD);
    if (!nr) return 120;
    const c = ROAD_BY_ID[nr.edge.cls];
    return nr.dist - c.width / 2 - c.walk;
}
// the point of a zone furthest from every street (on land, a 6 m search), and how much room it has
function freeSpot(G, Z) {
    let best = null, br = -1e9;
    for (let z = Z.z0 + 6; z < Z.z1 - 6; z += 6) for (let x = Z.x0 + 6; x < Z.x1 - 6; x += 6) {
        if (G.plan.heightAt(x, z) < 0.3) continue;
        const r = Math.min(roomAt(G.plan, x, z), x - Z.x0, Z.x1 - x, z - Z.z0, Z.z1 - z);
        if (r > br) { br = r; best = { x, z, r }; }
    }
    return best;
}

// a bronze horseman on a tall pedestal (an original figure, no one in particular): the square's middle
function horseman(T, lx, lz, y, face = 0) {
    const B = COL.bronze, c = Math.cos(face), s = Math.sin(face);
    const p = (ax, az) => [lx + ax * c + az * s, lz - ax * s + az * c];
    T.pbox(lx, y, lz, 4.6, 0.6, 6.2, COL.granite, { collide: true });
    T.pbox(lx, y + 0.6, lz, 3.0, 4.2, 4.6, 0xd8d2c4, { collide: true });
    T.pbox(lx, y + 4.8, lz, 3.4, 0.4, 5.0, COL.granite);
    const top = y + 5.2;
    for (const [ax, az] of [[-0.45, -1.1], [0.45, -1.1], [-0.45, 1.0], [0.45, 1.0]]) { const [x, z] = p(ax, az); T.pbox(x, top, z, 0.28, 1.5, 0.28, B, { turn: face }); }
    { const [x, z] = p(0, 0); T.pbox(x, top + 1.5, z, 1.0, 1.1, 2.9, B, { turn: face }); }
    { const [x, z] = p(0, 1.7); T.pbox(x, top + 2.1, z, 0.55, 1.2, 0.8, B, { turn: face }); }
    { const [x, z] = p(0, 2.2); T.pbox(x, top + 3.0, z, 0.45, 0.5, 1.0, B, { turn: face }); }
    { const [x, z] = p(0, -1.6); T.pbox(x, top + 1.2, z, 0.25, 1.3, 0.3, B, { turn: face }); }
    // the rider: legs astride, the body, the head and a raised hat
    for (const ax of [-0.6, 0.6]) { const [x, z] = p(ax, 0.1); T.pbox(x, top + 1.6, z, 0.25, 0.9, 0.5, B, { turn: face }); }
    { const [x, z] = p(0, 0.1); T.pbox(x, top + 2.55, z, 0.75, 1.1, 0.5, B, { turn: face }); T.pbox(x, top + 3.65, z, 0.36, 0.42, 0.36, B, { turn: face }); }
    { const [x, z] = p(0.55, 0.2); T.pbox(x, top + 3.2, z, 0.18, 1.1, 0.18, B, { turn: face }); T.pbox(x, top + 4.3, z, 0.6, 0.18, 0.6, B, { turn: face }); }
}

// a simple streetcar standing still (the barn's): a green body with its band of windows, the roof, the trolley pole
function streetcar(T, lx, lz, y, alongX, color = GREEN_CAR) {
    const L = 14.2, W = 2.5, turn = alongX ? 0 : Math.PI / 2;
    T.pbox(lx, y, lz, alongX ? L - 1 : 1.0, 0.9, alongX ? 1.0 : L - 1, 0x1a1a1a);
    T.pbox(lx, y + 0.9, lz, alongX ? L : W, 1.3, alongX ? W : L, color, { collide: true });
    T.pbox(lx, y + 2.2, lz, alongX ? L - 0.2 : W - 0.06, 1.0, alongX ? W - 0.06 : L - 0.2, 0x26343a);
    T.pbox(lx, y + 3.2, lz, alongX ? L : W, 0.25, alongX ? W : L, color);
    T.pbox(lx, y + 3.45, lz, alongX ? L - 2 : W - 0.5, 0.3, alongX ? W - 0.5 : L - 2, 0x8a2a24);
    T.pbox(lx, y + 3.75, lz, alongX ? 5 : 0.08, 0.08, alongX ? 0.08 : 5, IRON);
    void turn;
}

export const landmarks = {
    // Cathedral Square: the garden behind an iron fence on the old parade ground, its paths crossing at a bronze horseman,
    // magnolias and palms in the four lawns, benches, gas lamps, painters' easels along the river side; paved all round
    square(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.slab(0, 0, 84, 64, y, COL.flag);
        const GW = 60, GD = 42;
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) T.slab(a * (GW / 4 + 1.1), b * (GD / 4 + 1.1), GW / 2 - 2.2, GD / 2 - 2.2, y + 0.06, COL.lawn, 0.05);
        T.slab(0, 0, 4.2, GD, y + 0.06, COL.paving, 0.04); T.slab(0, 0, GW, 4.2, y + 0.06, COL.paving, 0.04);
        T.cyl(0, y, 0, 7.5, 0.12, COL.paving);
        // the fence round the garden, a gate in the middle of each side
        T.fence(-GW / 2, -GD / 2, GW / 2, -GD / 2, y, 1.7, 5); T.fence(-GW / 2, GD / 2, GW / 2, GD / 2, y, 1.7, 5);
        T.fence(-GW / 2, -GD / 2, -GW / 2, GD / 2, y, 1.7, 5); T.fence(GW / 2, -GD / 2, GW / 2, GD / 2, y, 1.7, 5);
        horseman(T, 0, 0, y + 0.12, 0);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            T.tree(a * 21, b * 13, G.TREE.BROAD, 1.25); T.tree(a * 9, b * 14, G.TREE.SABAL, 1.0); T.tree(a * 24, b * 4.5, G.TREE.SABAL, 0.9);
            T.lamp(a * (GW / 2 + 1.6), b * (GD / 2 + 1.6), 4.4);
        }
        for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) T.lamp(a * (GW / 2 + 1.6) + (b ? 3.4 : 0), b * (GD / 2 + 1.6) + (a ? 3.4 : 0), 4.4);
        for (const s of [-1, 1]) for (const k of [-1, 1]) {
            const [bx, bz] = T.at(s * 2.9, k * 10); G.prop(G.PROP.BENCH, bx, bz, T.yaw + (s > 0 ? -Math.PI / 2 : Math.PI / 2));
            const [cx, cz] = T.at(k * 14, s * 2.9); G.prop(G.PROP.BENCH, cx, cz, T.yaw + (s > 0 ? Math.PI : 0));
        }
        // the painters' easels along the fence on the river side
        for (let k = 0; k < 6; k++) { const lx = -24 + k * 9.5; T.pbox(lx, y, GD / 2 + 3.2, 0.9, 1.6, 0.12, COL.wood); T.pbox(lx, y + 1.0, GD / 2 + 3.12, 0.8, 0.6, 0.05, [0xd84a3a, 0x3a8ad8, 0xf2c230, 0x3ab86a, 0xa05ad8, 0xf28a3a][k]); }
        T.roadSign('CATHEDRAL SQUARE', -34, 28, 0, 3.4, 0.7);
    },

    // The cathedral: a white front with three slate spires, the tall one in the middle over the clock, the nave behind
    // under a slate roof, steps down to the square
    cathedral(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.slab(0, 0, 76, 60, y, COL.flag);
        T.fbox(0, -6, 26, 44, y, 17, FAC.STUCCO, { tint: 1.18, name: 'Cathedral of the Three Spires', flags: 0 });
        T.gable(0, -6, 45, 27.4, y + 17, 8, SLATE, false);
        // the front: a block of the towers' width, the middle tower and the two side towers
        T.fbox(0, 19, 32, 8, y, 21, FAC.STUCCO, { tint: 1.22 });
        T.fbox(0, 19, 8.4, 8.4, y + 21, 11, FAC.STUCCO, { tint: 1.22 });
        T.pyramid(0, y + 32, 19, 7.6, 0.7, 26, 13, SLATE);
        T.pbox(0, y + 58, 19, 0.24, 3.4, 0.24, COL.gold); T.pbox(0, y + 60.2, 19, 1.6, 0.22, 0.24, COL.gold);
        for (const s of [-1, 1]) {
            T.fbox(s * 12.5, 19, 6.4, 6.4, y + 21, 6, FAC.STUCCO, { tint: 1.22 });
            T.pyramid(s * 12.5, y + 27, 19, 5.8, 0.5, 15, 9, SLATE);
            T.pbox(s * 12.5, y + 42, 19, 0.18, 2.2, 0.18, COL.gold); T.pbox(s * 12.5, y + 43.4, 19, 1.0, 0.16, 0.18, COL.gold);
            // (the pilasters up the front)
            T.pbox(s * 6.4, y, 23.05, 1.0, 21, 0.3, WHITE);
        }
        // the clock face, the doors, the steps
        T.pbox(0, y + 23.4, 23.25, 3.0, 3.0, 0.12, WHITE); T.pbox(0, y + 24.8, 23.35, 0.16, 1.2, 0.05, IRON); T.pbox(0.4, y + 24.85, 23.35, 0.9, 0.14, 0.05, IRON);
        for (const s of [-1, 0, 1]) T.pbox(s * 7.5, y + 0.4, 23.1, s ? 2.4 : 3.4, s ? 4.4 : 5.6, 0.12, 0x3a2418);
        T.pbox(0, y, 25.2, 22, 0.35, 4.2, COL.paving, { collide: true }); T.pbox(0, y + 0.35, 24.4, 20, 0.3, 2.4, COL.paving);
        T.text('CATHEDRAL OF THE THREE SPIRES', 0, y + 19.2, 23.3, 0.7, 0, 1, 26);
        // the garden behind, with an oak either side
        for (const s of [-1, 1]) { T.tree(s * 26, -10, G.TREE.LIVEOAK, 1.4); T.tree(s * 24, 16, G.TREE.BROAD, 1.0); T.lamp(s * 13, 27.5, 4.4); }
        T.light(0, y + 57, 19, 'beacon');
    },

    // The old market: a long open arcade of iron columns under a slate roof with stalls of produce, a closed brick hall
    // behind with its shops, the cafe for beignets and chicory coffee under a striped awning between
    market(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.slab(0, 0, 86, 66, y, COL.flag);
        // the arcade (along the river): columns every 5 m, a roof on them
        const AL = 76, AD = 15, az = 14;
        for (let k = 0; k <= AL / 5; k++) for (const s of [-1, 1]) T.cyl(-AL / 2 + k * 5, y, az + s * (AD / 2 - 0.4), 0.22, 5.2, 0x3a4a3c, { kind: 3, collide: true });
        T.pbox(0, y + 5.2, az, AL + 1.4, 0.5, AD + 1.4, 0x5a4a3a);
        T.gable(0, az, AL + 1.4, AD + 1.6, y + 5.7, 3.4, SLATE, true);
        // the stalls: tables of fruit, vegetables, peppers, flowers
        const PRODUCE = [0xd8402a, 0xf2a020, 0x5aa83a, 0xe8d040, 0xa83a7a, 0x3a8a3a];
        for (let k = 0; k < 12; k++) {
            const lx = -AL / 2 + 3.5 + k * 6.2;
            for (const s of [-1, 1]) { T.pbox(lx, y, az + s * 3.3, 4.4, 0.85, 1.8, COL.wood, { collide: true }); T.pbox(lx, y + 0.85, az + s * 3.3, 4.2, 0.22, 1.6, PRODUCE[(k * 2 + (s > 0 ? 1 : 0)) % PRODUCE.length]); }
        }
        for (const s of [-1, 1]) T.text('THE OLD MARKET', s * 22, y + 4.6, az + AD / 2 + 0.75, 0.8, 0, 1, 16);
        // the closed hall behind: brick, shops below
        T.fbox(0, -16, 70, 16, y, 8, FAC.BRICK_RED, { tint: 0.95, flags: 1, name: 'The Old Market Arcades' });
        T.gable(0, -16, 70.4, 16.4, y + 8, 3.4, SLATE, true);
        // the beignet cafe at the arcade's end: green and white stripes, tables under the awning
        T.fbox(AL / 2 - 2, -1.5, 12, 8, y, 4.4, FAC.STUCCO, { tint: 1.15, flags: 1 });
        for (let k = 0; k < 8; k++) T.pbox(AL / 2 - 2 - 6 + k * 1.5 + 0.75, y + 3.4, 4.2, 1.5, 0.12, 3.6, k % 2 ? WHITE : 0x2a6a3a);
        T.text('BEIGNETS & CHICORY', AL / 2 - 2, y + 3.9, 2.55, 0.6, 0, 1, 11);
        for (let k = 0; k < 4; k++) { const [px, pz] = T.at(AL / 2 - 6.5 + k * 3, 6.2); G.prop(G.PROP.CAFESET, px, pz, T.yaw); }
        for (const [a, b] of [[-40, 31], [40, 31], [-40, -29], [40, -29], [0, 31]]) T.lamp(a, b, 4.4);
        for (const a of [-30, -10, 10]) T.tree(a, 29, G.TREE.SABAL, 0.95);
    },

    // The riverboat moored at the levee: a white three-decker with railings, twin black stacks and a red paddle wheel at
    // the stern, a floating stage and a gangway down from the levee walk (the hook stands on the walk; the boat lies off
    // the bank in the river, its keel in the water)
    riverboat(ctx) {
        const T = tools(ctx), G = ctx.G, y = T.Y;
        // where the water is: the first point out from the walk that is water, then the boat's middle 12 m beyond it
        let edge = 30; for (let lz = 8; lz < 120; lz += 2) { if (T.H(0, lz) < -0.2) { edge = lz; break; } }
        const bz = edge + 13, W0 = 0.0, L = 78, B = 15;
        // the stage (a pontoon) and the gangway
        T.pbox(0, W0 - 0.6, edge + 1.5, 12, 1.4, 6, 0x5a5a56);
        T.pbox(0, Math.max(W0 + 0.8, y - 0.25), (edge - 12 + 3) / 2, 3, 0.25, Math.max(2, edge + 3 - 0), COL.wood);
        for (const s of [-1, 1]) T.pbox(s * 1.45, Math.max(W0 + 0.8, y - 0.25) + 0.25, (edge - 12 + 3) / 2, 0.08, 1.0, Math.max(2, edge + 3), IRON);
        // the hull and the decks
        T.pbox(0, W0 - 1.6, bz, L, 3.8, B, WHITE);
        T.pbox(0, W0 + 2.2, bz, L - 6, 0.3, B + 1.6, 0xd8d0c0);
        T.pbox(0, W0 + 2.5, bz, L - 14, 3.0, B - 2, 0xf6f4ee);
        T.pbox(0, W0 + 3.0, bz, L - 13.9, 1.5, B - 1.9, 0x2a3440);
        T.pbox(0, W0 + 5.5, bz, L - 12, 0.3, B + 0.4, 0xd8d0c0);
        T.pbox(-3, W0 + 5.8, bz, L - 26, 2.8, B - 3, 0xf6f4ee);
        T.pbox(-3, W0 + 6.3, bz, L - 25.9, 1.3, B - 2.9, 0x2a3440);
        T.pbox(-3, W0 + 8.6, bz, L - 22, 0.3, B - 1, 0xd8d0c0);
        T.pbox(8, W0 + 8.9, bz, 8, 2.6, 6.5, 0xf6f4ee); T.pbox(8, W0 + 9.6, bz, 8.1, 1.0, 6.6, 0x2a3440); T.pbox(8, W0 + 11.5, bz, 9, 0.3, 7.4, 0x8a2a24);
        // railings round each deck (white): a top rail along both sides
        for (const [yy, l, b] of [[W0 + 3.4, L - 6, B + 1.6], [W0 + 6.6, L - 12, B + 0.4], [W0 + 9.6, L - 22, B - 1]]) for (const s of [-1, 1]) T.pbox(yy === W0 + 9.6 ? -3 : 0, yy, bz + s * (b / 2 - 0.05), l, 0.08, 0.08, WHITE);
        // the twin stacks with their crowns, forward
        for (const s of [-1, 1]) { T.cyl(20, W0 + 8.9, bz + s * 2.6, 0.75, 12, 0x15161a); T.cyl(20, W0 + 20.9, bz + s * 2.6, 1.15, 0.6, 0xd4a62a); }
        // the paddle wheel at the stern: red boards round the axle, the housing's frames either side
        const wx = -L / 2 - 4.6, wy = W0 + 3.2, R = 4.2;
        for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; T.pbox(wx + Math.cos(a) * R, wy + Math.sin(a) * R - 0.4, bz, 0.35, 0.8, B - 3, 0xb02a24); }
        for (const s of [-1, 1]) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; T.pbox(wx + Math.cos(a) * (R + 0.2), wy + Math.sin(a) * (R + 0.2) - 0.2, bz + s * (B / 2 - 1.2), 1.7, 0.4, 0.2, 0x7a1a14); }
        for (const s of [-1, 1]) T.pbox(-L / 2 - 2.2, W0 + 2.2, bz + s * (B / 2 - 1.2), 4.4, 0.4, 0.4, 0x7a1a14);
        T.text('MAGNOLIA BELLE', 6, W0 + 4.6, bz - B / 2 - 0.12, 1.3, 2, 1, 26);
        T.text('MAGNOLIA BELLE', 6, W0 + 4.6, bz + B / 2 + 0.12, 1.3, 0, 1, 26);
        // the strings of lights along the decks, lamps on the stage
        for (let k = 0; k < 8; k++) for (const s of [-1, 1]) T.light(-30 + k * 8.5, W0 + 5.3, bz + s * (B / 2 + 0.2), 'lamp', { small: true, gy: W0 + 2.5 });
        T.lamp(-5, Math.max(4, edge - 10), 4.2); T.lamp(5, Math.max(4, edge - 10), 4.2);
        T.roadSign('RIVERBOAT', -6, Math.max(2, edge - 14), 2, 2.8, 0.6);
        void G;
    },

    // A ferry landing: the waiting hall on the levee, a covered walk down to the stage, and the ferry at the stage
    // (a low double-ended boat with a car deck and a little wheelhouse)
    ferry(ctx) {
        const T = tools(ctx), y = T.Y, W0 = 0;
        let edge = 30; for (let lz = 8; lz < 120; lz += 2) { if (T.H(0, lz) < -0.2) { edge = lz; break; } }
        T.slab(0, -2, 26, 14, y, COL.paving);
        T.fbox(0, -3, 18, 9, y, 4.6, FAC.GLASS_TEAL, { tint: 1.05, name: ctx.def.name, flags: 1 });
        T.pbox(0, y + 4.6, -3, 19, 0.4, 10, 0x2a6a5a);
        T.text(ctx.def.name.toUpperCase(), 0, y + 3.8, 1.65, 0.55, 0, 1, 16);
        // the covered walk (a roof on posts) and the stage
        const z0 = 2, z1 = edge + 2, mid = (z0 + z1) / 2, len = z1 - z0;
        T.pbox(0, Math.max(W0 + 0.9, y - 0.3), mid, 3.6, 0.3, len, COL.concrete);
        T.pbox(0, Math.max(W0 + 0.9, y - 0.3) + 3.3, mid, 4.2, 0.2, len, 0x2a6a5a);
        for (let t = 0; t <= len; t += 5) for (const s of [-1, 1]) T.pbox(s * 1.9, Math.max(W0 + 0.9, y - 0.3), z0 + t, 0.15, 3.3, 0.15, 0x2a6a5a);
        T.pbox(0, W0 - 0.6, edge + 4, 14, 1.5, 6, 0x5a5a56);
        // the ferry lying at the stage
        const fz = edge + 13, FL = 40, FB = 13;
        T.pbox(0, W0 - 1.2, fz, FL, 2.6, FB, 0x1d3048);
        T.pbox(0, W0 + 1.4, fz, FL - 2, 0.25, FB - 0.4, 0x6a6e70);
        for (const s of [-1, 1]) T.pbox(0, W0 + 1.65, fz + s * (FB / 2 - 0.4), FL - 4, 1.1, 0.25, WHITE);
        T.pbox(0, W0 + 1.65, fz + FB / 2 - 1.8, FL - 12, 2.8, 2.4, WHITE);
        T.pbox(0, W0 + 4.45, fz + FB / 2 - 1.8, 6, 2.2, 3, WHITE); T.pbox(0, W0 + 5.0, fz + FB / 2 - 1.8, 6.1, 0.9, 3.1, 0x22384a);
        T.cyl(4, W0 + 4.45, fz + FB / 2 - 1.8, 0.4, 3.4, 0x2a8a7a);
        T.light(0, W0 + 7.2, fz + FB / 2 - 1.8, 'beacon');
        T.lamp(-8, -9, 4.4); T.lamp(8, -9, 4.4); T.lamp(-3, edge - 2, 3.6);
    },

    // The jazz hall: a worn two-storey brick house with a gallery on iron posts over the door, a hand-painted sign and a
    // neon horn, a courtyard behind with a fountain and banana trees
    jazzhall(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.slab(0, 0, 30, 34, y, COL.flag);
        T.fbox(0, 2, 18, 20, y, 8.2, FAC.BRICK_BROWN, { tint: 0.86, flags: 1, name: 'Old Rampart Jazz Hall' });
        T.gable(0, 2, 18.4, 20.4, y + 8.2, 2.4, 0x5a3a2a, true);
        // the gallery: a balcony on iron posts along the front, its railing
        T.pbox(0, y + 3.8, 13.2, 18, 0.22, 2.4, 0x3a2a20);
        for (let k = 0; k <= 6; k++) T.pbox(-9 + k * 3, y, 14.3, 0.14, 3.8, 0.14, IRON, { collide: true });
        T.pbox(0, y + 4.95, 14.35, 18, 0.07, 0.07, IRON);
        for (let k = 0; k < 36; k++) T.pbox(-8.75 + k * 0.5, y + 4.02, 14.35, 0.03, 0.95, 0.03, IRON);
        T.pbox(0, y + 7.0, 14.3, 18, 0.2, 2.6, 0x3a2a20);
        T.text('OLD RAMPART JAZZ HALL', 0, y + 6.2, 12.15, 0.75, 0, 1, 14);
        T.neon(4.5, y + 2.6, 12.3, 2.4, 1.2, 0, 'club');
        // the courtyard: a little round fountain, banana trees, two tables
        T.cyl(0, y, -12, 2.2, 0.6, COL.granite, { collide: true }); T.water(0, -12, 3.6, 3.6, y + 0.55, true);
        for (const [a, b] of [[-8, -14], [8, -13], [-9, -9]]) T.tree(a, b, G.TREE.BROAD, 0.7);
        for (const a of [-4, 4]) { const [px, pz] = T.at(a, -7.5); G.prop(G.PROP.CAFESET, px, pz, T.yaw); }
        T.lamp(-10.5, 15.2, 3.8); T.lamp(10.5, 15.2, 3.8);
    },

    // The music street: a block of little clubs in pastel stucco and brick, two and three storeys, each with its neon
    // and a balcony over the door, round a courtyard of the art market under strings of lights
    frenchmen(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        const NAMES = ['THE BLUE PELICAN', 'CRESCENT MOON CLUB', 'THE MARIGNY ROOM', 'BRASS AND BONE', 'SECOND LINE SOCIAL', 'THE GOLDEN GATOR', 'BLUE BAYOU ROOM', 'SATCHEL HOUSE'];
        const STY = [FAC.STUCCO, FAC.DECO, FAC.BRICK_RED, FAC.STUCCO, FAC.HOTEL, FAC.DECO, FAC.BRICK_BROWN, FAC.STUCCO];
        T.slab(0, 0, 40, 30, y, COL.flag);
        // four clubs on each long side, facing out to the street (local +z and -z)
        for (let i = 0; i < 8; i++) {
            const side = i < 4 ? 1 : -1, k = i % 4, lx = -30 + k * 20, h = 6.6 + (i % 3) * 3.3, lz = side * 23;
            T.fbox(lx, lz, 16, 14, y, h, STY[i], { tint: 0.95 + (i % 4) * 0.07, flags: 1, name: i === 0 ? 'Frenchmen Street Clubs' : undefined });
            const fz = lz + side * 7.0;
            T.pbox(lx, y + 3.9, fz + side * 1.1, 14, 0.2, 2.2, 0x3a2a20);
            T.pbox(lx, y + 4.95, fz + side * 2.15, 14, 0.07, 0.07, IRON);
            for (let b = 0; b < 26; b++) T.pbox(lx - 6.5 + b * 0.52, y + 4.1, fz + side * 2.15, 0.03, 0.85, 0.03, IRON);
            for (const e of [-1, 1]) T.pbox(lx + e * 6.8, y + 3.3, fz + side * 1.1, 0.12, 0.6, 2.0, IRON);
            T.neon(lx + 3.5, y + 2.8, fz + side * 0.15, 3.2, 1.4, side > 0 ? 0 : 2, i % 2 ? 'bar' : 'club');
            T.text(NAMES[i], lx - 1.5, y + 3.4, fz + side * 0.12, 0.5, side > 0 ? 0 : 2, 1, 10);
            T.light(lx - 5, y + 3.6, fz + side * 0.5, 'neon', { col: [[1, 0.2, 0.7], [0.2, 0.85, 1], [1, 0.75, 0.2], [0.6, 0.3, 1]][i % 4], r: 6, gy: y });
        }
        // the art market in the middle: stalls under strings of bulbs
        for (let k = 0; k < 6; k++) { const lx = -25 + k * 10; T.pbox(lx, y, 0, 3.2, 0.9, 1.6, COL.wood, { collide: true }); T.pbox(lx, y + 2.2, 0, 3.6, 0.1, 2.4, [0xd84a3a, 0x3a8ad8, 0xf2c230, 0x3ab86a, 0xa05ad8, 0xf28a3a][k]); for (const e of [-1, 1]) T.pbox(lx + e * 1.7, y, 0, 0.08, 2.2, 0.08, IRON); }
        for (let k = 0; k < 9; k++) T.light(-32 + k * 8, y + 4.2, (k % 2 ? 6 : -6), 'lamp', { small: true, gy: y });
        for (const a of [-36, 36]) for (const b of [-8, 8]) T.tree(a, b, G.TREE.BROAD, 0.9);
    },

    // Congo Square: a round paved place under live oaks where the drummers gather on Sundays: a ring of benches, a
    // circle of drums, gas lamps and a bronze marker; at the spot of the square's ground furthest from its streets
    congo(ctx) {
        const G = ctx.G, Z = zoneOf(ctx.def), sp = freeSpot(G, Z);
        if (!sp || sp.r < 12) throw new Error('no room in the square');
        const R = Math.min(16, sp.r - 4), T = tools({ G, x: sp.x, z: sp.z, y: G.H(sp.x, sp.z), yaw: 0 }), y = T.Y;
        T.cyl(0, y - 0.04, 0, R, 0.1, COL.paving);
        G.mark(sp.x - R, sp.z - R, sp.x + R, sp.z + R, 1);
        T.cyl(0, y, 0, 3, 0.35, COL.granite, { collide: true });
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; T.cyl(Math.cos(a) * 5.5, y, Math.sin(a) * 5.5, 0.32, 0.75, [0x8a4a2a, 0x6a3a22, 0xa86a3a][k % 3], { collide: false }); }
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2, [bx, bz] = T.at(Math.cos(a) * (R - 2.5), Math.sin(a) * (R - 2.5)); G.prop(G.PROP.BENCH, bx, bz, Math.atan2(-Math.cos(a), -Math.sin(a))); }
        for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; T.lamp(Math.cos(a) * (R - 0.8), Math.sin(a) * (R - 0.8), 4.2); }
        for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + 0.4, r = R + 7; if (roomAt(G.plan, sp.x + Math.cos(a) * r, sp.z + Math.sin(a) * r) > 4) T.tree(Math.cos(a) * r, Math.sin(a) * r, G.TREE.LIVEOAK, 1.5); }
        T.pbox(0, y, R - 1.2, 1.2, 1.1, 0.3, COL.bronze, { collide: true });
        T.text('CONGO SQUARE', 0, y + 0.85, R - 1.02, 0.22, 0, 1, 1.1);
        return { x: sp.x, z: sp.z };
    },

    // A cemetery's gate and its chapel (the tombs themselves are laid row by row in the chunks, ./tombs.js): an arch of
    // white plaster over the gate, a little chapel with a pediment and a cross, at the ground's freest spot
    tombs(ctx) {
        const G = ctx.G, Z = zoneOf(ctx.def), sp = freeSpot(G, Z);
        if (!sp || sp.r < 6) throw new Error('no room in the cemetery');
        const T = tools({ G, x: sp.x, z: sp.z, y: G.H(sp.x, sp.z), yaw: 0 }), y = T.Y;
        G.mark(sp.x - 9, sp.z - 9, sp.x + 9, sp.z + 9, 2);
        if (ctx.def.chapel && sp.r >= 9) {
            T.pbox(0, y, 0, 8, 0.4, 10, COL.tombGrey, { collide: true });
            T.pbox(0, y + 0.4, -0.8, 6.4, 6, 7.6, COL.tomb, { collide: true });
            T.gable(0, -0.8, 8, 7.0, y + 6.4, 2.6, COL.tombGrey, false);
            for (const s of [-1, 1]) T.cyl(s * 2.4, y + 0.4, 3.6, 0.32, 5.6, COL.tomb, { kind: 1 });
            T.pbox(0, y + 6.0, 3.6, 6.4, 0.5, 1.2, COL.tomb);
            T.gable(0, 3.1, 2.2, 6.6, y + 6.5, 1.4, COL.tombGrey, false);
            T.pbox(0, y + 0.4, 2.85, 1.8, 3.0, 0.1, 0x2a2a2a);
            T.pbox(0, y + 8.9, 1.5, 0.2, 2.0, 0.2, COL.tombGrey); T.pbox(0, y + 9.6, 1.5, 1.0, 0.2, 0.2, COL.tombGrey);
        } else {
            // a gate arch: two piers and a lintel with a cross on it
            for (const s of [-1, 1]) T.pbox(s * 2.6, y, 0, 1.2, 4.2, 1.2, COL.tomb, { collide: true });
            T.pbox(0, y + 4.2, 0, 6.4, 0.9, 1.4, COL.tomb);
            T.pbox(0, y + 5.1, 0, 0.18, 1.4, 0.18, COL.tombGrey); T.pbox(0, y + 5.6, 0, 0.8, 0.16, 0.18, COL.tombGrey);
        }
        T.text(ctx.def.name.toUpperCase(), 0, y + (ctx.def.chapel && sp.r >= 9 ? 5.4 : 4.6), ctx.def.chapel && sp.r >= 9 ? 4.25 : 0.72, 0.35, 0, 1, 5.6);
        return { x: sp.x, z: sp.z };
    },

    // The great dome by the business district: a white drum ringed with gold under a low dome of ribs, four entrance
    // ramps, a plaza round it with floodlights and palms
    dome(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G, R = 78;
        T.cyl(0, y - 0.05, 0, 118, 0.11, COL.paving);
        G.mark(T.X - 112, T.Z - 112, T.X + 112, T.Z + 112, 1);
        T.round(0, 0, R, y, 24, FAC.CONCRETE, 14, { tint: 1.18, name: 'The Crescent Dome' });
        T.cyl(0, y + 22, 0, R + 0.4, 2.2, COL.gold);
        T.cyl(0, y + 24.2, 0, R + 1.2, 0.8, 0xe8e4dc);
        T.dome(0, y + 25, 0, R, 20, 0xeae6dc, 10);
        // the ribs: dark lines on the dome every 30 degrees (thin boxes up its curve, a few steps each)
        for (let k = 0; k < 12; k++) {
            const a = k / 12 * Math.PI * 2;
            for (let i = 0; i < 6; i++) { const t0 = i / 6, r = R * Math.cos(t0 * Math.PI / 2) - 1.2, yy = y + 25 + Math.sin(t0 * Math.PI / 2) * 20; T.pbox(Math.cos(a) * r, yy, Math.sin(a) * r, 1.0, 1.6, 1.0, 0x9a9488, { turn: -a }); }
        }
        T.cyl(0, y + 44.6, 0, 6, 1.2, 0xd8d4ca);
        // the entrance ramps on four sides
        for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
            T.pbox(c * (R + 8), y, s * (R + 8), 16, 6, 10, COL.concrete, { turn: -a, collide: true });
            T.pbox(c * (R + 20), y, s * (R + 20), 12, 3, 8, COL.concrete, { turn: -a, collide: true });
        }
        T.text('THE CRESCENT DOME', 0, y + 20, R + 0.5, 4, 0, 1, 80);
        T.text('THE CRESCENT DOME', 0, y + 20, -R - 0.5, 4, 2, 1, 80);
        T.text('HOME OF THE KINGS', R + 0.5, y + 14, 0, 2.4, 1, 1, 60);
        T.text('CRESCENT CITY KINGS', -R - 0.5, y + 14, 0, 2.4, 3, 1, 60);
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2; T.cyl(Math.cos(a) * 104, y, Math.sin(a) * 104, 0.5, 26, COL.steel, { kind: 3, collide: true }); T.light(Math.cos(a) * 104, y + 26, Math.sin(a) * 104, 'flood'); }
        for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2 + 0.1; T.tree(Math.cos(a) * 96, Math.sin(a) * 96, G.TREE.SABAL, 1.1); }
        T.light(0, y + 46, 0, 'beacon');
    },

    // The Crescent Span: the map's own bridge road carries the deck; its steel cantilever trusses are drawn by the city's
    // running pieces (./runtime.js), which read the bridge's line from the plan. Here: the line, kept for them
    span(ctx) {
        const G = ctx.G, line = chainOf(G.plan, ctx.def.road || 'Crescent Span');
        if (!line) throw new Error('no bridge road');
        NOLA_SITES.lines.span = line;
        // (the landmark is kept at the bridge's north foot, on the business district's side: where a mission or a
        // sight card stands, on land)
        const a = line[0], b = line[line.length - 1], foot = a.z < b.z ? a : b;
        return { x: foot.x, z: foot.z };
    },

    // A streetcar line along an avenue of the map (the hook names it): two rails down the middle of the roadway, the
    // poles of the overhead wire at the kerb with their arms over the street, the wire, and a stop with its sign every
    // 400 m or so. The cars themselves run in ./runtime.js on the same line (NOLA_SITES.lines[def.line]).
    streetcar(ctx) {
        const G = ctx.G, plan = G.plan, def = ctx.def;
        const line = chainOf(plan, def.road, def.reach ? { x: ctx.x, z: ctx.z } : null, def.reach || 0);
        if (!line) throw new Error('no avenue for the line');
        const key = def.line || def.id, stops = [];
        NOLA_SITES.lines[key] = line; NOLA_SITES.stops[key] = stops;
        const half = 9.2;
        let acc = 0, stopAcc = 250, n = 0, run = 0;
        for (let i = 1; i < line.length; i++) {
            const a = line[i - 1], b = line[i], L = Math.hypot(b.x - a.x, b.z - a.z); run += L; if (L < 1) continue;
            const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, rot = Math.atan2(-uz, ux), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
            const g = b.e ? plan.edgeHeight(b.e, 0.5) : G.H(mx, mz);
            // the rails (flush with the road), 1.44 m apart
            for (const s of [-0.72, 0.72]) G.plain(mx - uz * s, g + 0.005, mz + ux * s, L + 0.1, 0.035, 0.09, 0x6a6c70, { rot, asIs: true });
            // the poles every 45 m or so, kept away from the junctions; their arms reach over the middle
            for (let t = 22 - acc; t < L - 12; t += 45) {
                if (t < 14) continue;
                const px = a.x + ux * t, pz = a.z + uz * t, side = (n++ & 1) ? 1 : -1;
                const qx = px - uz * side * (half + 0.55), qz = pz + ux * side * (half + 0.55), gq = G.H(qx, qz);
                if (G.isOcc(qx, qz) >= 2) continue;
                G.cyl(qx, gq, qz, 0.14, 7.0, 0x2a3a2e, { collide: true, kind: 3 });
                G.plain(px - uz * side * (half / 2 + 0.3), g + 6.6, pz + ux * side * (half / 2 + 0.3), 0.1, 0.1, half + 0.6, 0x2a3a2e, { rot, asIs: true });
            }
            acc = (acc + L) % 45;
            // the wire over the rails (thin: it hangs on purpose)
            G.plain(mx, g + 6.1, mz, L, 0.05, 0.05, 0x1a1a1a, { rot, asIs: true });
            // a stop: a shelter with its sign on the pavement by the middle of the piece
            stopAcc += L;
            if (stopAcc > 420 && L > 60) {
                const side = (Math.floor(stopAcc) & 1) ? 1 : -1, sx = mx - uz * side * (half + 1.7), sz = mz + ux * side * (half + 1.7);
                if (G.isOcc(sx, sz) < 2) {
                    G.prop(G.PROP.BUSSTOP, sx, sz, Math.atan2(uz * side, -ux * side) + Math.PI / 2);
                    stops.push(run - L / 2);
                    stopAcc = 0;
                }
            }
        }
    },

    // The car barn at the head of the line: a long brick shed with three tall doors, tracks out of each to the avenue,
    // green streetcars standing in front waiting their turn
    carbarn(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.slab(0, 0, 82, 62, y, 0x8a8a84);
        T.fbox(0, -14, 64, 30, y, 9, FAC.BRICK_RED, { tint: 0.92, name: 'Carrollton Car Barn' });
        T.gable(0, -14, 64.4, 30.4, y + 9, 4.2, SLATE, true);
        for (const lx of [-18, 0, 18]) {
            T.pbox(lx, y, 1.08, 7, 6.4, 0.12, 0x2a2a28);
            for (const s of [-0.72, 0.72]) T.pbox(lx + s, y + 0.02, 16, 0.09, 0.04, 30, 0x6a6c70);
        }
        streetcar(T, -18, 12, y + 0.06, false); streetcar(T, 0, 16, y + 0.06, false); streetcar(T, 18, 10, y + 0.06, false, COL.streetcarRed);
        T.text('CARROLLTON CAR BARN', 0, y + 7.6, 1.1, 1.0, 0, 1, 30);
        T.fence(-40, 30, -25, 30, y, 1.8); T.fence(25, 30, 40, 30, y, 1.8);
        for (const [a, b] of [[-38, 27], [38, 27]]) T.lamp(a, b, 5);
        T.tree(-36, -36 + 10, G.TREE.LIVEOAK, 1.2); T.tree(36, -26, G.TREE.LIVEOAK, 1.2);
    },

    // The oak alley in City Park: a long gravel walk between two rows of live oaks, gas lamps and benches, a round
    // fountain at its far end; it leads to the museum's steps
    oakalley(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        const z0 = -150, z1 = 240;
        for (let lz = z0; lz < z1; lz += 30) T.slab(0, lz + 15, 7, 30.2, T.H(0, lz + 15), COL.paving, 0.05);
        for (let lz = z0 + 20; lz < z1 - 6; lz += 14) for (const s of [-1, 1]) { T.tree(s * 9, lz, G.TREE.LIVEOAK, 1.5 + ((lz / 14) % 3) * 0.1); }
        for (let lz = z0 + 27; lz < z1; lz += 28) for (const s of [-1, 1]) { T.lamp(s * 4.6, lz, 4.2); const [bx, bz] = T.at(s * 4.4, lz + 7); G.prop(G.PROP.BENCH, bx, bz, T.yaw + (s > 0 ? -Math.PI / 2 : Math.PI / 2)); }
        // the fountain: a round basin with a bowl and a jet
        const fz = z0 - 14, gy = T.H(0, fz);
        T.cyl(0, gy, fz, 12, 0.6, COL.granite, { collide: true, kind: 1 });
        T.water(0, fz, 22, 22, gy + 0.55, true);
        T.cyl(0, gy + 0.5, fz, 1.2, 2.2, COL.granite, { kind: 1 }); T.cyl(0, gy + 2.7, fz, 3, 0.4, COL.granite, { kind: 1 });
        T.cyl(0, gy + 3.1, fz, 0.35, 4.5, 0xdcefff);
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; T.cyl(Math.cos(a) * 7, gy + 0.5, fz + Math.sin(a) * 7, 0.18, 2.4, 0xdcefff); }
        T.roadSign('OAK ALLEY', 6, z0 + 6, 0, 2.8, 0.6);
    },

    // The art museum in the park: a white hall with a portico of eight columns under a pediment, broad steps, a sculpture
    // garden of plain shapes beside it
    museum(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.slab(0, 8, 80, 66, y, COL.paving);
        T.fbox(0, -6, 62, 36, y, 15, FAC.MODERN, { tint: 1.12, name: 'City Park Museum of Art' });
        T.fbox(0, -6, 24, 20, y + 15, 6, FAC.MODERN, { tint: 1.12 });
        for (let k = 0; k < 8; k++) T.cyl(-14 + k * 4, y + 1.2, 16, 0.85, 12.6, WHITE, { kind: 1, collide: true });
        T.pbox(0, y + 13.8, 16, 32, 1.4, 4.4, WHITE);
        T.gable(0, 14, 6.4, 33, y + 15.2, 4.2, WHITE, false);
        for (let k = 0; k < 4; k++) T.pbox(0, y + k * 0.3, 20 - k * 0.9, 34, 0.3, 3.6 + k * 0.9, 0xe0dcd0, { collide: k === 0 });
        T.text('CITY PARK MUSEUM OF ART', 0, y + 14.4, 18.25, 0.9, 0, 1, 28);
        // the sculpture garden: a red arch, a bronze sphere, a steel ring, white blocks
        T.pbox(44, y, -10, 1.2, 6, 1.2, 0xc0302a); T.pbox(50, y, -10, 1.2, 6, 1.2, 0xc0302a); T.pbox(47, y + 6, -10, 7.2, 1.2, 1.2, 0xc0302a);
        T.cyl(44, y, 6, 1.6, 3.2, COL.bronze); T.cyl(52, y, 0, 0.3, 5, COL.steel); T.pbox(50, y, 12, 2, 2, 2, WHITE); T.pbox(51, y + 2, 12.5, 1, 1, 1, WHITE);
        for (const [a, b] of [[-40, -30], [40, -30], [-40, 34], [44, 30]]) T.tree(a, b, G.TREE.LIVEOAK, 1.4);
        for (const [a, b] of [[-18, 28], [18, 28]]) T.lamp(a, b, 4.6);
    },

    // A Garden District mansion: a white house of two storeys with galleries all round on slim columns, iron railings
    // on the upper gallery, a hipped roof, behind an iron fence with a gate, oaks and a magnolia, a fountain in the lawn
    mansion(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.slab(0, 0, 62, 54, y, COL.lawn, 0.04);
        T.fbox(0, -4, 22, 15, y + 0.6, 8.4, FAC.HOUSE, { tint: 1.2, name: 'The Colonnade House' });
        const GW = 28, GD = 21;
        T.pbox(0, y, -4, GW, 0.6, GD, 0xd8d2c4, { collide: true });
        T.pbox(0, y + 4.5, -4, GW, 0.25, GD, WHITE);
        T.pbox(0, y + 9.0, -4, GW + 0.6, 0.3, GD + 0.6, WHITE);
        T.gable(0, -4, GW + 0.6, GD + 0.6, y + 9.3, 4.4, SLATE, true);
        for (let k = 0; k <= 7; k++) for (const s of [-1, 1]) T.cyl(-GW / 2 + 0.3 + k * (GW - 0.6) / 7, y + 0.6, -4 + s * (GD / 2 - 0.3), 0.24, 8.4, WHITE, { kind: 1, collide: k === 0 || k === 7 });
        for (let k = 1; k < 5; k++) for (const s of [-1, 1]) T.cyl(s * (GW / 2 - 0.3), y + 0.6, -4 - GD / 2 + 0.3 + k * (GD - 0.6) / 5, 0.24, 8.4, WHITE, { kind: 1 });
        // the upper gallery's railings: a top rail and bars on the front
        T.pbox(0, y + 5.6, -4 + GD / 2 - 0.3, GW - 0.6, 0.07, 0.07, IRON);
        for (let k = 0; k < 54; k++) T.pbox(-GW / 2 + 0.6 + k * 0.5, y + 4.75, -4 + GD / 2 - 0.3, 0.03, 0.85, 0.03, IRON);
        T.pbox(0, y, -4 + GD / 2 + 1.4, 5, 0.3, 2.8, 0xd8d2c4); T.pbox(0, y + 0.6, -4 + GD / 2 + 0.02, 1.6, 3, 0.1, 0x3a2a20);
        // the fence and the gate, the walk to the door, trees, the fountain
        T.fence(-30, 26, -3, 26, y, 1.5); T.fence(3, 26, 30, 26, y, 1.5);
        T.slab(0, 17, 3, 18, y + 0.04, COL.paving, 0.04);
        T.cyl(14, y, 16, 3, 0.5, COL.granite, { collide: true }); T.water(14, 16, 5, 5, y + 0.45, true); T.cyl(14, y + 0.5, 16, 0.3, 1.8, COL.granite);
        T.tree(-20, 14, G.TREE.LIVEOAK, 1.6); T.tree(22, -20, G.TREE.LIVEOAK, 1.5); T.tree(-22, -22, G.TREE.BROAD, 1.1);
        T.lamp(-4.5, 27, 3.4); T.lamp(4.5, 27, 3.4);
    },

    // The sno-ball stand on the corner: a little painted hut with a hatch, a striped awning and the syrups in a row,
    // two umbrellas and a bench, its sign
    snoball(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.slab(0, 0, 9, 8, y, COL.paving, 0.05);
        T.pbox(0, y, -1, 3.4, 2.6, 2.8, 0x7ac8d8, { collide: true });
        T.pbox(0, y + 2.6, -1, 3.8, 0.2, 3.2, WHITE);
        T.pbox(0, y + 1.0, 0.42, 2.4, 1.1, 0.05, 0x2a2a30);
        for (let k = 0; k < 6; k++) T.pbox(-1.5 + k * 0.6 + 0.3, y + 2.3, 1.2, 0.6, 0.08, 1.4, k % 2 ? WHITE : 0xe8506a);
        for (let k = 0; k < 8; k++) T.pbox(-1.05 + k * 0.3, y + 1.0, 0.25, 0.12, 0.3, 0.12, [0xe8202a, 0x2a6ae8, 0x3ac83a, 0xf2c230, 0xa03ad8, 0xff8a2a, 0xe86aa0, 0x2ac8c0][k]);
        T.text('SNO-BALLS', 0, y + 2.75, 0.62, 0.42, 0, 1, 3.4);
        for (const a of [-2.8, 2.8]) { const [ux, uz] = T.at(a, 2.6); G.prop(G.PROP.UMBRELLA, ux, uz, T.yaw); }
        { const [bx, bz] = T.at(0, 3.4); G.prop(G.PROP.BENCH, bx, bz, T.yaw + Math.PI); }
        T.light(0, y + 2.5, 1.0, 'lamp', { small: true, gy: y });
    },
};
