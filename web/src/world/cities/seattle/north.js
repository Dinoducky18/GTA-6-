// The places people know in Seattle's north and on its hills (round 30): the locks on the ship canal, the troll under
// the bridge, the rocket, the rusting towers of the gasworks, the houseboats on the lake, the lookout on Queen Anne, the
// water tower and the glass house in Volunteer Park. Original models of the game's own primitives, as ./landmarks.js.
// The ones by the water find it by rule from their hook (the first water south or west of it), so they follow the
// design's banks wherever they are.
import { tools, COL, FAC } from './kit.js';

const ncol = {
    concrete: 0xa8a49a, wallTop: 0xc8c4b8, gate: 0x3a3e44, rail: 0xd8d8d0, rust: 0x7a4a2a, rustDark: 0x5a3422, brick: 0x8a4a36, troll: 0x8a8a84,
    trollDark: 0x5a5a56, car: 0x3a5a8a, hubcap: 0xc8ccd0, rocketBody: 0xd8d8d2, rocketDark: 0x2a2a2e, wood: 0x7a5a3e, pile: 0x4a3a2c, glass: 0xcfe4dc,
    frame: 0xf2f2ee, bed: 0x5a8a3a, flowers: [0xd83a5a, 0xe8b830, 0xb85ac8, 0xf2f2ee], roofGreen: 0x3a5a4a, steel: 0x8a9098,
};
const TAU = Math.PI * 2;
// the first wet point walking from the hook in a local direction (dx, dz), and where the water ends again
function waterAlong(T, dx, dz, reach = 220) {
    let a = null;
    for (let d = 0; d < reach; d += 2) if (T.H(dx * d, dz * d) < 0) { a = d; break; }
    if (a === null) return null;
    let b = a; while (b < a + 400 && T.H(dx * (b + 2), dz * (b + 2)) < 0) b += 2;
    return [a, b + 2];
}

export const north = {
    // The locks where the ship canal steps down to the sound: concrete walls along both banks and down the middle (a big
    // chamber and a small one), the gates folded open against the walls at both ends, the lock-keeper's house on the north
    // bank, and the fish ladder's pools climbing the south bank. The canal is found south of the hook.
    locks(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        const w = waterAlong(T, 0, 1); if (!w) throw new Error('no canal south of the locks');
        const n = w[0], s = w[1], width = s - n; if (width < 60) throw new Error('the canal is too narrow for the locks');
        const L = 140, top = 2.2, bed = (lx, lz) => Math.min(T.H(lx, lz), -1) - 0.6;
        const wall = (lz, thick) => { const b = Math.min(bed(-L / 2, lz), bed(0, lz), bed(L / 2, lz)); T.pbox(0, b, lz, L, top - b, thick, ncol.concrete, { collide: true }); T.pbox(0, top, lz, L, 0.25, thick + 0.3, ncol.wallTop); };
        const mid = s - 34;
        wall(n + 1.5, 3); wall(s - 1.5, 3); wall(mid, 6);
        // the gates, open: two leaves at each end of each chamber, folded flat against the walls
        for (const e of [-1, 1]) for (const lz of [n + 3.6, mid - 3.8, mid + 3.8, s - 3.6]) { const b = bed(e * (L / 2 - 9), lz); T.pbox(e * (L / 2 - 9), b, lz, 16, top + 1 - b, 1.1, ncol.gate); }
        // the gate machinery houses on the middle wall's ends, railings along it
        for (const e of [-1, 1]) { T.pbox(e * (L / 2 - 4), top, mid, 6, 3, 5, ncol.wallTop); T.pbox(e * (L / 2 - 4), top + 3, mid, 6.6, 0.4, 5.6, ncol.roofGreen); }
        for (const side of [-1, 1]) T.pbox(0, top + 0.9, mid + side * 2.8, L - 16, 0.08, 0.08, ncol.rail);
        for (let k = 0; k < 8; k++) { const lx = -L / 2 + 14 + k * 16; T.cyl(lx, top, mid, 0.1, 4.6, COL.dark, { kind: 3 }); T.light(lx, top + 4.6, mid, 'lamp', { gy: top }); }
        // the lock-keeper's house on the north bank
        T.fbox(-30, n - 14, 18, 11, y, 6, FAC.BRICK_RED, { tint: 0.95, name: 'Ballard Locks' });
        T.G.gable(...T.at(-30, n - 14), 11.6, 18.6, y + 6, 3.4, T.yaw, ncol.roofGreen);
        T.fbox(-10, n - 12, 6, 6, y, 12, FAC.BRICK_RED, { tint: 0.95 });
        T.pyramid(-10, y + 12, n - 12, 6.4, 1, 4, 4, ncol.roofGreen);
        // the fish ladder: pools stepping up the south bank beside the locks
        for (let k = 0; k < 8; k++) { const lx = L / 2 + 10 + k * 5, lz = s + 6, g = T.H(lx, lz); if (g < 0.2) continue; T.pbox(lx, g - 0.3, lz, 5.2, 0.9 + k * 0.1, 6, ncol.concrete); T.water(lx, lz, 4, 4.6, g + 0.5 + k * 0.1, false); }
        T.text('BALLARD LOCKS', -30, y + 4.5, n - 8.4, 0.9, 0, 1, 16);
        for (const [a, b] of [[-50, n - 6], [10, n - 6], [50, n - 6]]) T.lamp(a, b, 5);
        void G;
    },

    // The troll under the bridge: a giant concrete figure crouching in the dirt with one eye glinting, his hair hanging
    // over his face, one hand closed on a real car. A roof of concrete over him stands for the bridge's approach
    troll(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-10, -10, 10, 10, 'dirt');
        // the body, a low mound of stacked drums, and the head rising from it
        T.dome(0, y, -2, 6.5, 4.2, ncol.troll, 7);
        T.cyl(0, y, 1.5, 3.2, 3.4, ncol.troll, { collide: true });
        T.dome(0, y + 3.3, 1.5, 3.4, 3.2, ncol.troll, 6);
        // the hair hanging down over the brow, the nose, the one eye (a hubcap), the shut one
        for (let k = 0; k < 7; k++) T.pbox(-2.4 + k * 0.8, y + 4.4 - (k % 2) * 0.4, 3.9, 0.7, 2.4, 1.2, ncol.trollDark);
        T.pbox(0, y + 3.1, 4.6, 1.0, 1.2, 1.4, ncol.troll);
        T.pbox(0.9, y + 3.4, 4.35, 1.0, 1.0, 0.3, ncol.hubcap);
        T.pbox(-0.9, y + 3.8, 4.35, 0.9, 0.2, 0.3, ncol.trollDark);
        // the arm and the hand closed on a car
        T.pbox(-3.6, y, 3.6, 1.8, 1.6, 4.4, ncol.troll, { collide: true });
        T.pbox(-3.8, y, 6.6, 2.6, 1.9, 2.4, ncol.troll);
        T.pbox(-3.6, y, 9.2, 1.9, 1.3, 4.2, ncol.car, { collide: true });
        T.pbox(-3.6, y + 1.3, 9.6, 1.6, 0.6, 2.2, 0x9ab0c0);
        // the bridge's approach over him
        for (const e of [-1, 1]) T.pbox(e * 9, y, 0, 1.4, 9, 18, ncol.concrete, { collide: true });
        T.pbox(0, y + 9, 0, 19.4, 1.4, 18, ncol.concrete);
        T.text('THE BRIDGE TROLL', 0, y + 0.5, 10.4, 0.5, 0, 2);
    },

    // The rocket: a Cold-War rocket's body standing on its tail fins on top of a corner shop, its nose to the sky
    rocket(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-8, -8, 8, 8, 'plaza');
        T.fbox(0, 0, 11, 9, y, 5, FAC.BRICK_RED, { tint: 0.95, name: 'The Fremont Rocket' });
        const b = y + 5;
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; T.pbox(Math.cos(a) * 1.6, b, Math.sin(a) * 1.6, 0.25, 3.6, 2.2, ncol.rocketDark, { turn: a }); }
        T.cyl(0, b, 0, 1.15, 11, ncol.rocketBody);
        for (let k = 0; k < 3; k++) T.cyl(0, b + 2.4 + k * 3.2, 0, 1.2, 0.45, ncol.rocketDark);
        for (let k = 0; k < 5; k++) T.cyl(0, b + 11 + k * 0.9, 0, 1.1 - k * 0.21, 0.95, k > 2 ? 0xc83a3a : ncol.rocketBody);
        T.light(0, b + 15.6, 0, 'beacon');
        T.text('FREMONT', 0, y + 3.6, 4.65, 0.9, 0, 1, 9);
    },

    // The gasworks on the lake shore: the old plant's rusting towers in their cage of girders, pipes running between
    // them, the boiler house open as a picnic barn, lawns round about
    gasworks(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.ground(-44, -44, 44, 44, 'lawn');
        const towers = [[-14, -6, 3.6, 24], [-4, -12, 4, 28], [6, -6, 3.4, 22], [-6, 2, 3.0, 18], [12, 4, 2.6, 15]];
        for (const [lx, lz, r, h] of towers) {
            T.cyl(lx, y, lz, r, h, ncol.rust, { collide: true });
            for (let k = 1; k * 5 < h; k++) T.cyl(lx, y + k * 5, lz, r + 0.35, 0.4, ncol.rustDark);
            for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; T.cyl(lx + Math.cos(a) * (r + 0.6), y, lz + Math.sin(a) * (r + 0.6), 0.2, h + 2, ncol.rustDark, { kind: 3 }); }
            T.cyl(lx, y + h, lz, r * 0.5, 2.5, ncol.rustDark);
        }
        // the pipes between the towers, at two heights
        T.pbox(-9, y + 14, -9, 12, 1.0, 1.0, ncol.rustDark, { turn: 0.55 });
        T.pbox(1, y + 9, -9, 12, 1.0, 1.0, ncol.rustDark, { turn: -0.55 });
        T.pbox(-10, y + 7, -2, 9, 0.8, 0.8, ncol.rustDark, { turn: 0.9 });
        // the boiler house, open on its sides: a roof on brick piers, picnic tables under it
        for (let k = 0; k < 5; k++) for (const e of [-1, 1]) T.pbox(-20 + k * 8, y, 26 + e * 7, 1.2, 6, 1.2, ncol.brick, { collide: true });
        T.pbox(-4, y + 6, 26, 36, 0.6, 16, ncol.rustDark);
        T.G.gable(...T.at(-4, 26), 16.4, 36.4, y + 6.6, 3, T.yaw + Math.PI / 2, ncol.roofGreen);
        for (let k = 0; k < 4; k++) G.prop(G.PROP.CAFESET, ...T.at(-16 + k * 8, 26), T.yaw);
        for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; T.cyl(Math.cos(a) * 24, y, Math.sin(a) * 20 - 6, 0.08, 1.4, COL.dark, { kind: 3 }); }
        for (const [a, b] of [[-36, -30], [34, -34], [36, 30], [-36, 34]]) T.tree(a, b, G.TREE.PINE, 1.4);
        T.text('GAS WORKS PARK', 0, y + 0.6, 40, 0.6, 0, 2);
        for (const [a, b] of [[-30, 14], [30, 14], [0, 40]]) T.lamp(a, b, 5);
    },

    // The houseboats of Eastlake: three timber docks on piles running out into the lake from the shore west of the hook,
    // and the little floating houses moored along them, each on its float, with a pitched roof and a deck
    houseboats(ctx) {
        const T = tools(ctx), G = ctx.G;
        const w = waterAlong(T, -1, 0, 120); if (!w) throw new Error('no lake west of the houseboats');
        const x0 = -w[0] + 2, len = 64;
        const HOUSE = [0x5a7a8a, 0xb85a3a, 0xe8d8a8, 0x3a5a4a, 0x8a6aa0, 0xd8a040, 0xf2f2ee];
        let n = 0;
        for (const dz of [-40, 0, 40]) {
            if (T.H(x0 - len, dz) > -0.5) continue;
            // the dock on its piles, and the walk from the shore to it
            T.pbox(x0 - len / 2, -0.4, dz, len, 1.0, 3.2, ncol.wood);
            for (let k = 0; k <= 8; k++) { const lx = x0 - k * 8, b = Math.min(T.H(lx, dz + 1.8), -1); T.cyl(lx, b - 0.3, dz + 1.8, 0.22, 1.5 - b, ncol.pile); }
            T.pbox(x0 + 4, -0.4, dz, 9, T.H(x0 + 8, dz) + 0.6, 3.2, ncol.wood);
            // the houses either side
            for (let k = 0; k < 4; k++) for (const e of [-1, 1]) {
                const lx = x0 - 9 - k * 14, lz = dz + e * 8;
                if (T.H(lx, lz) > -0.6) continue;
                const c = HOUSE[(n + k * 2 + (e > 0 ? 3 : 0)) % HOUSE.length];
                T.pbox(lx, -0.5, lz, 10, 1.0, 11, ncol.wood);
                T.fbox(lx, lz, 7.4, 7.4, 0.5, 3.4 + ((k + n) % 2) * 2.6, FAC.WOOD, { tint: 1.0 });
                T.G.gable(...T.at(lx, lz), 7.8, 7.8, 3.9 + ((k + n) % 2) * 2.6, 2.2, T.yaw, c);
                n++;
            }
        }
        if (!n) throw new Error('no room for the houseboats');
        for (const dz of [-20, 20]) T.lamp(6, dz, 5);
        T.pbox(8, T.Y, 0, 0.3, 3.2, 6.4, ncol.wood, { collide: true });
        T.text('EASTLAKE MOORINGS', 7.8, T.Y + 2.4, 0, 0.6, 3, 2, 6);
        void G;
    },

    // The lookout on Queen Anne: a terrace on the brow of the hill facing south over downtown and the bay, a stone
    // balustrade, a sculpture of steel rings to frame the view, benches and coin telescopes
    lookout(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.ground(-30, -22, 30, 24, 'plaza');
        T.pbox(0, y - 0.6, 20, 56, 1.6, 1.4, ncol.concrete, { collide: true });
        for (let k = 0; k < 15; k++) T.pbox(-26 + k * 3.7, y + 1.0, 20, 0.4, 0.6, 0.6, ncol.wallTop);
        T.pbox(0, y + 1.6, 20, 56, 0.25, 1.0, ncol.wallTop);
        // the sculpture: three steel rings of boxes standing in a row, each turned a little more
        for (let r = 0; r < 3; r++) {
            const cx = -6 + r * 6, R = 3.4 - r * 0.5;
            for (let k = 0; k < 12; k++) {
                const a = k / 12 * TAU, a1 = (k + 1) / 12 * TAU, yb = y + R + 0.6 + Math.min(Math.sin(a), Math.sin(a1)) * R - 0.45;
                T.pbox(cx + (Math.cos(a) + Math.cos(a1)) / 2 * R, yb, 6 + r * 0.6, Math.abs(Math.cos(a1) - Math.cos(a)) * R + 0.5, Math.abs(Math.sin(a1) - Math.sin(a)) * R + 0.9, 0.5, 0x3a3e44);
            }
            T.pbox(cx, y, 6 + r * 0.6, 1.2, 0.5, 1.2, ncol.concrete);
        }
        for (const lx of [-18, 18]) { T.cyl(lx, y, 17, 0.12, 1.2, COL.dark, { kind: 3 }); T.pbox(lx, y + 1.2, 17, 0.4, 0.4, 0.8, 0x2a2e34); }
        for (let k = 0; k < 4; k++) G.prop(G.PROP.BENCH, ...T.at(-21 + k * 14, 14), T.yaw + Math.PI);
        for (const [a, b] of [[-26, -18], [26, -18]]) T.tree(a, b, G.TREE.BROAD, 1.3);
        for (const [a, b] of [[-28, 10], [28, 10]]) T.lamp(a, b, 4.5);
        T.text('QUEEN ANNE LOOKOUT', 0, y + 0.4, 20.75, 0.6, 0, 2);
    },

    // The water tower in Volunteer Park: a round brick tower with arched windows climbing to a viewing room under the
    // roof, a stair turret beside it
    watertower(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-14, -14, 14, 14, 'plaza');
        T.round(0, 0, 7, y, 30, FAC.BRICK_BROWN, 8, { name: 'Volunteer Park Water Tower', tint: 0.95 });
        T.cyl(0, y + 30, 0, 7.6, 1.2, ncol.wallTop);
        T.round(0, 0, 6.4, y + 31.2, 4, FAC.BRICK_BROWN, 8, { tint: 1.0 });
        T.dome(0, y + 35.2, 0, 7.4, 3.4, ncol.roofGreen, 5);
        T.cyl(0, y + 38.4, 0, 0.3, 3, ncol.roofGreen, { kind: 3 });
        T.text('WATER TOWER', 0, y + 3.2, 7.3, 0.8, 0, 1, 10);
        for (const [a, b] of [[-11, 11], [11, 11]]) T.lamp(a, b, 4.5);
    },

    // The glass conservatory: a domed glass pavilion in the middle and two long glass houses either side, white iron
    // frames, flower beds in front
    conservatory(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.ground(-34, -24, 34, 28, 'lawn');
        T.pbox(0, y, 0, 64, 0.6, 16, ncol.wallTop, { collide: true });
        for (const e of [-1, 1]) {
            T.pbox(e * 18, y + 0.6, 0, 22, 5, 12, ncol.glass, { collide: true });
            T.G.gable(...T.at(e * 18, 0), 12.4, 22.4, y + 5.6, 3.4, T.yaw + Math.PI / 2, ncol.glass);
            for (let k = 0; k < 6; k++) T.pbox(e * 18 - 10 + k * 4, y + 0.6, 0, 0.18, 5.2, 12.3, ncol.frame);
        }
        T.cyl(0, y + 0.6, 0, 7, 7, ncol.glass, { collide: true });
        T.dome(0, y + 7.6, 0, 7.2, 6, ncol.glass, 7);
        for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; T.cyl(Math.cos(a) * 7.05, y + 0.6, Math.sin(a) * 7.05, 0.14, 7.2, ncol.frame, { kind: 3 }); }
        T.cyl(0, y + 13.4, 0, 0.6, 1.6, ncol.frame);
        for (let k = 0; k < 6; k++) T.pbox(-25 + k * 10, y, 16, 7, 0.45, 3, ncol.flowers[k % 4]);
        for (const [a, b] of [[-30, -18], [30, -18], [-30, 22], [30, 22]]) T.tree(a, b, G.TREE.CYPRESS, 1.3);
        T.text('THE GLASS CONSERVATORY', 0, y + 0.9, 10.2, 0.6, 0, 2);
        for (const [a, b] of [[-14, 12], [14, 12]]) T.lamp(a, b, 4.5);
    },
};
