// Chicago's place brought near (round 30): the ivy-walled ballpark of the north side. It stands in the belt north of
// the map (data/cities/chicago.js `belt.n`, Lakeview): land the game's own rules lay out in a lattice of streets and
// lots. Its builder finds, by rule, the block of lots nearest its hook that has no street through it and is big enough
// (`freeBlock`, the same rule as Houston's places brought near), keeps the rules from building on those lots, and
// builds there, sized to the block.
import { tools, COL, FAC } from './kit.js';
import { GRID } from '../../plan.js';

const bcol = { ivy: 0x2f6a2e, ivyDark: 0x24552a, board: 0x1f4a2c, red: 0xb8282a, navy: 0x1c2c58, white: 0xeceef0, steel: 0x8a9098, field: 0x3f8a3a, dirt: 0xb08050 };

// The block of lots round the lattice cell nearest (x, z) that no street crosses: cells joined by sides without a
// road, up to `max` cells each way, none taken by another place. The best of the blocks within `reach` metres (the
// one that holds w x d best, then the nearest) is reserved and returned as { x0, z0, x1, z1, cx, cz, w, d }.
function freeBlock(G, x, z, w, d, reach = 520, max = 7) {
    const P = GRID.pitch, ci = Math.round((x - GRID.x0) / P - 0.5), cj = Math.round((z - GRID.z0) / P - 0.5);
    const seen = new Set();
    let best = null, bestScore = -1e9;
    const R = Math.ceil(reach / P);
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
        const c0 = G.cellAt(ci + di, cj + dj);
        if (!c0 || seen.has(c0.lot) || G.special.has(c0.lot) || !G.cellLand(c0)) continue;
        const cells = [c0], q = [c0]; seen.add(c0.lot);
        while (q.length) {
            const c = q.pop();
            for (const [e, a, b] of [[c.N, 0, -1], [c.S, 0, 1], [c.W, -1, 0], [c.E, 1, 0]]) {
                if (e) continue;
                const n = G.cellAt(c.i + a, c.j + b);
                if (!n || seen.has(n.lot) || G.special.has(n.lot) || !G.cellLand(n) || Math.abs(n.i - c0.i) >= max || Math.abs(n.j - c0.j) >= max) continue;
                seen.add(n.lot); cells.push(n); q.push(n);
            }
        }
        let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9;
        for (const c of cells) { i0 = Math.min(i0, c.i); i1 = Math.max(i1, c.i); j0 = Math.min(j0, c.j); j1 = Math.max(j1, c.j); }
        if (cells.length !== (i1 - i0 + 1) * (j1 - j0 + 1)) continue;
        const x0 = Math.min(...cells.map((c) => c.x0)), x1 = Math.max(...cells.map((c) => c.x1)), z0 = Math.min(...cells.map((c) => c.z0)), z1 = Math.max(...cells.map((c) => c.z1));
        const bw = x1 - x0, bd = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        const fit = Math.min(1, bw / w) * Math.min(1, bd / d), dist = Math.hypot(cx - x, cz - z);
        const score = fit * 1000 - dist * 0.5;
        if (score > bestScore) { bestScore = score; best = { x0, z0, x1, z1, cx, cz, w: bw, d: bd, cells }; }
    }
    if (!best) return null;
    for (const c of best.cells) G.special.set(c.lot, 'stadium-part');
    return best;
}

export const belt = {
    // Ivy Wall Park: the old ballpark of the north side, brick outside and ivy on the outfield wall, a hand-turned green
    // scoreboard over centre field, a red marquee over the main gate, the grandstand round home plate and the lights on
    // the roof (in the real city about 170 m across; here sized to its block)
    ballpark(ctx) {
        const G = ctx.G, b = freeBlock(G, ctx.x, ctx.z, 170, 160, 700); if (!b) throw new Error('no free block');
        const T = tools({ G, x: b.cx, z: b.cz, y: G.H(b.cx, b.cz), yaw: 0 }), y = T.Y;
        const W = Math.min(168, b.w - 10), D = Math.min(158, b.d - 10), s = Math.min(W / 168, D / 158);
        T.ground(-b.w / 2, -b.d / 2, b.w / 2, b.d / 2, 'plaza');
        // home plate in the south-west corner (local -x, +z); the outfield to the north-east. The brick walls all round:
        // the grandstand's high walls behind home plate, lower walls round the outfield
        T.fbox(-W / 2 + 9, 6, 18, D - 12, y, 22, FAC.BRICK_RED, { tint: 0.95, name: 'Ivy Wall Park', flags: 1 });
        T.fbox(-4, D / 2 - 9, W - 26, 18, y, 22, FAC.BRICK_RED, { tint: 0.93 });
        T.fbox(W / 2 - 5, -8, 10, D - 36, y, 12, FAC.BRICK_BROWN, { tint: 0.9 });
        T.fbox(0, -D / 2 + 5, W - 30, 10, y, 12, FAC.BRICK_BROWN, { tint: 0.9 });
        // the field: grass, the infield's dirt, the bases, the ivy on the inside of the outfield walls
        T.pbox(4, y + 0.1, -4, W - 34, 0.2, D - 34, bcol.field);
        T.pbox(-W / 2 + 46 * s, y + 0.32, D / 2 - 46 * s, 34 * s, 0.06, 34 * s, bcol.dirt, { turn: Math.PI / 4 });
        T.pbox(W / 2 - 10.6, y, -8, 1.0, 11, D - 40, bcol.ivy);
        T.pbox(0, y, -D / 2 + 10.6, W - 34, 11, 1.0, bcol.ivyDark);
        // the grandstand's rows inside, and its roof
        for (let k = 0; k < 4; k++) { T.pbox(-W / 2 + 20 + k * 3, y + 1 + k * 4, 6, 3, 4, D - 30, k === 3 ? 0xd8d8dc : bcol.navy); T.pbox(-4, y + 1 + k * 4, D / 2 - 20 - k * 3, W - 40, 4, 3, k === 3 ? 0xd8d8dc : bcol.navy); }
        T.pbox(-W / 2 + 14, y + 22, 6, 30, 1.2, D - 14, 0x6a6e74);
        T.pbox(-4, y + 22, D / 2 - 14, W - 30, 1.2, 30, 0x6a6e74);
        // the bleachers in the outfield, on top of the low walls
        for (let k = 0; k < 3; k++) { T.pbox(W / 2 - 14 + k * 3, y + 12 - k * 0 + k * 2.2, -8, 3, 2.2, D - 50, 0x3a5a3a); T.pbox(0, y + 12 + k * 2.2, -D / 2 + 14 - k * 3, W - 50, 2.2, 3, 0x3a5a3a); }
        // the scoreboard over centre field (the north-east corner): a green board on legs, white squares for the numbers
        T.pbox(W / 2 - 26, y + 12, -D / 2 + 26, 30, 12, 3, bcol.board, { turn: -Math.PI / 4 });
        for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) T.pbox(W / 2 - 26 + (c - 4) * 2.4 * 0.707 + 1.2 * 0.707, y + 14.5 + r * 3, -D / 2 + 26 + (c - 4) * 2.4 * 0.707 + 1.2 * 0.707, 1.2, 1.8, 0.2, bcol.white, { turn: -Math.PI / 4 });
        T.cyl(W / 2 - 26, y + 24, -D / 2 + 26, 0.3, 8, bcol.white, { kind: 3 });
        // the light towers on the roof
        for (const [a, c] of [[-W / 2 + 14, -10], [-W / 2 + 14, 30], [-20, D / 2 - 14], [20, D / 2 - 14], [W / 2 - 6, 10], [10, -D / 2 + 6]]) { T.cyl(a, y + 22, c, 0.5, 14, COL.steel, { kind: 3 }); T.pbox(a, y + 36, c, 5, 3, 1, 0xd8dce0); T.light(a, y + 37, c, 'flood'); }
        // the red marquee over the main gate (on the outer wall behind home plate, facing the street corner)
        const mx = -W / 2 - 1.6, mz = D / 2 - 30;
        T.cyl(mx - 2, y, mz - 6, 0.35, 7, bcol.red, { kind: 3, collide: true });
        T.cyl(mx - 2, y, mz + 6, 0.35, 7, bcol.red, { kind: 3, collide: true });
        T.pbox(mx - 2, y + 7, mz, 1.2, 5, 16, bcol.red);
        T.text('IVY WALL PARK', mx - 2.7, y + 10.2, mz, 1.3, 3, 1, 15);
        T.text('HOME OF THE NORTHSIDERS', mx - 2.7, y + 8.2, mz, 0.8, 3, 1, 15);
        for (let k = 0; k < 6; k++) T.lamp(-W / 2 - 6, -D / 2 + 10 + k * (D - 20) / 5, 8);
        // where it stands: kept beside the hook's own entry, as '<id>_at', and returned (the landmark is recorded there)
        G.C.landmarks[(ctx.def.id || ctx.def.build) + '_at'] = { x: b.cx, z: b.cz, y: G.H(b.cx, b.cz), name: ctx.def.name, city: true };
        return { x: b.cx, z: b.cz };
    },
};
