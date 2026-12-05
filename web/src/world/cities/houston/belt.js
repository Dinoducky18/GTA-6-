// Houston's places brought near (round 23): the Galleria with its tower and the waterwall in Uptown, the Ship
// Channel's wharves and tank farm, and the stadium park with the old dome. They stand in the belt (data/cities/
// houston.js `belt.<side>.parts`): land the game's own rules lay out in a lattice of streets and lots. Each builder
// finds, by rule, the block of lots nearest its hook that has no street through it and is big enough (`freeBlock`),
// keeps the rules from building on those lots (they become a paved plaza), and builds there, sized to the block.
// Where the block is smaller than the real thing the build is scaled down to fit (said in the round's report).
import { tools, COL, FAC } from './kit.js';
import { GRID } from '../../plan.js';

const hcol = { orange: 0xe0702a, navy: 0x1c2c58, steel: 0x8a9098, white: 0xeceef0, tank: 0xe4e2dc, tankDark: 0xb8b6ae, water: 0x5ab0e0, foam: 0xdcefff, red: 0xb83a2a, blue: 0x2a5ab0 };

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
        // the block: flood over sides with no road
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
        // the biggest full rectangle of these cells is their bounding box only when they fill it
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
// where a builder put its place: kept beside the hook's own entry, as '<id>_at', for the map and the tests
const built = (G, ctx, x, z) => { G.C.landmarks[(ctx.def.id || ctx.def.build) + '_at'] = { x, z, y: G.H(x, z), name: ctx.def.name, city: true }; };
const frame = (G, b, yaw = 0) => tools({ G, x: b.cx, z: b.cz, y: G.H(b.cx, b.cz), yaw });

export const belt = {
    // The Galleria's tower: a slim shaft of mirror glass stepping in at the top like an old skyscraper, under a
    // turning beacon seen from across the city (275 m; 40 m square at the foot)
    galtower(ctx) {
        const G = ctx.G, b = freeBlock(G, ctx.x, ctx.z, 60, 60); if (!b) throw new Error('no free block');
        const T = frame(G, b), y = T.Y, s = Math.min(1, (Math.min(b.w, b.d) - 6) / 46);
        built(G, ctx, b.cx, b.cz);
        T.ground(-b.w / 2, -b.d / 2, b.w / 2, b.d / 2, 'plaza');
        T.fbox(0, 0, 46 * s, 46 * s, y, 12, FAC.CONCRETE, { flags: 1, name: 'Galleria Tower', tint: 0.9 });
        T.fbox(0, 0, 40 * s, 40 * s, y + 12, 196, FAC.GLASS_BLUE, { tint: 0.7, collide: false });
        T.fbox(0, 0, 34 * s, 34 * s, y + 208, 34, FAC.GLASS_BLUE, { tint: 0.72, collide: false });
        T.fbox(0, 0, 27 * s, 27 * s, y + 242, 18, FAC.GLASS_BLUE, { tint: 0.75, collide: false });
        T.pyramid(0, y + 260, 0, 24 * s, 6 * s, 12, 6, 0x7a8a9a);
        T.cyl(0, y + 272, 0, 0.6, 3, COL.white, { kind: 3 });
        T.light(0, y + 275.5, 0, 'beacon');
        for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) T.light(a * 20 * s, y + 210, c * 20 * s, 'flood');
        T.text('GALLERIA TOWER', 0, y + 9.6, 23 * s + 0.2, 1.3, 0, 1, 40 * s);
        for (const [a, c] of [[-1, 1], [1, 1]]) T.lamp(a * (b.w / 2 - 3), c * (b.d / 2 - 3));
        return { x: b.cx, z: b.cz };
    },

    // The waterwall: a horseshoe wall six storeys high with water sheeting down both its faces into a pool, a
    // triple arch at the head of the lawn and rows of live oaks along it (an original take on the tower's fountain)
    waterwall(ctx) {
        const G = ctx.G, b = freeBlock(G, ctx.x, ctx.z, 90, 80); if (!b) throw new Error('no free block');
        const T = frame(G, b, Math.PI), y = T.Y, R = Math.min(19, Math.min(b.w, b.d) / 2 - 18);
        built(G, ctx, b.cx, b.cz);
        T.ground(-b.w / 2, -b.d / 2, b.w / 2, b.d / 2, 'lawn');
        const N = 14;
        for (let k = 0; k <= N; k++) {
            // (the horseshoe opens toward the front; each panel: a concrete core with water on both faces)
            const a = Math.PI * (k / N) - Math.PI, cx = Math.cos(a) * R, cz = Math.sin(a) * R * 0.85 - R * 0.2, seg = Math.PI * R / N + 0.6;
            T.pbox(cx, y + 0.5, cz, seg, 19.5, 1.2, COL.concrete, { turn: -a + Math.PI / 2, collide: true });
            for (const off of [-0.75, 0.75]) T.pbox(cx + Math.cos(a) * off, y + 0.6, cz + Math.sin(a) * off, seg, 19.2, 0.18, hcol.foam, { turn: -a + Math.PI / 2 });
        }
        T.water(0, -R * 0.3, R * 1.7, R * 1.3, y + 0.45, true);
        T.cyl(0, y, -R * 0.3, R * 0.98, 0.42, COL.granite, { kind: 1 });
        // the triple arch at the other end of the lawn
        const az = R + 14;
        for (let k = -1; k <= 1; k++) { T.pbox(k * 9 - 4.2, y, az, 1.6, 8, 1.6, COL.limestone, { collide: true }); T.pbox(k * 9 + 4.2, y, az, 1.6, 8, 1.6, COL.limestone, { collide: true }); T.pbox(k * 9, y + 8, az, 10, 1.8, 1.8, COL.limestone); }
        for (let k = 0; k < 5; k++) for (const e of [-1, 1]) T.tree(e * (R + 6), -R + k * 9, G.TREE.LIVEOAK, 1.3);
        for (let k = 0; k < 6; k++) T.light(-15 + k * 6, y + 0.5, -R * 0.3 + 6, 'flood');
        T.text('THE WATERWALL', 0, y + 9.4, az + 1, 0.9, 0, 1, 26);
        return { x: b.cx, z: b.cz };
    },

    // The Galleria: a long mall under a glass barrel vault, department stores at its ends, a skating rink under the
    // middle of the vault (sized to its block)
    galleria(ctx) {
        const G = ctx.G, b = freeBlock(G, ctx.x, ctx.z, 260, 130, 700); if (!b) throw new Error('no free block');
        const along = b.w >= b.d, L = Math.min(260, (along ? b.w : b.d) - 10), Wd = Math.min(110, (along ? b.d : b.w) - 10);
        const T = frame(G, b, along ? 0 : Math.PI / 2), y = T.Y;
        built(G, ctx, b.cx, b.cz);
        T.ground(-b.w / 2, -b.d / 2, b.w / 2, b.d / 2, 'concrete');
        T.fbox(0, 0, L - 40, Wd * 0.5, y, 16, FAC.SHOP2, { tint: 0.95, flags: 1, name: 'The Galleria' });
        for (const e of [-1, 1]) T.fbox(e * (L / 2 - 20), 0, 40, Wd, y, 22, FAC.MODERN, { tint: 0.9 });
        // the barrel vault: arcs of glass ribs over the middle
        const vr = Wd * 0.25, n = 7;
        for (let k = 0; k < n; k++) { const a0 = (k / n) * Math.PI, a1 = ((k + 1) / n) * Math.PI, am = (a0 + a1) / 2; T.pbox(0, y + 16 + Math.sin(am) * vr * 0.6, Math.cos(am) * vr, L - 42, 0.4, vr * (a1 - a0) + 0.4, 0x9ac0d8, { turn: 0 }); }
        for (let k = 0; k < 12; k++) T.pbox(-(L - 42) / 2 + k * (L - 42) / 11, y + 16, 0, 0.5, vr * 0.62, Wd * 0.5, COL.white);
        T.pbox(0, y + 0.2, 0, 30, 0.1, 14, 0xe8f4fa);
        for (const e of [-1, 1]) { T.text('THE GALLERIA', e * (L / 2 - 20), y + 18, Wd / 2 + 0.2, 2.2, 0, 1, 36); }
        for (let k = 0; k < 8; k++) T.lamp(-L / 2 + 10 + k * (L - 20) / 7, Wd / 2 + 4, 7);
        return { x: b.cx, z: b.cz };
    },

    // The wharves at the turning basin: three gantry cranes on the quay with their booms over the channel, and the
    // stacks of containers behind them
    cranes(ctx) {
        const G = ctx.G, plan = G.plan;
        // the channel: the nearest water north or south of the hook
        let wz = null;
        for (let d = 0; d < 600 && wz === null; d += 6) for (const s of [-1, 1]) if (plan.heightAt(ctx.x, ctx.z + s * d) < -0.5) { wz = ctx.z + s * d; break; }
        if (wz === null) throw new Error('no water near the wharves');
        const b = freeBlock(G, ctx.x, wz + (wz > ctx.z ? -90 : 90), 140, 60, 360); if (!b) throw new Error('no free block');
        const toWater = wz < b.cz ? -1 : 1, T = frame(G, b, toWater < 0 ? Math.PI : 0), y = T.Y, half = (toWater < 0 ? b.d : b.d) / 2;
        built(G, ctx, b.cx, b.cz);
        T.ground(-b.w / 2, -b.d / 2, b.w / 2, b.d / 2, 'concrete');
        const nC = Math.max(1, Math.min(3, Math.floor((b.w - 10) / 40)));
        for (let k = 0; k < nC; k++) {
            const cx = (k - (nC - 1) / 2) * 40, fz = half - 4, bz = fz - 16;
            for (const lx of [-8, 8]) for (const lz of [fz, bz]) T.pbox(cx + lx, T.H(cx + lx, lz) - 0.4, lz, 1.6, 38 + y - T.H(cx + lx, lz) + 0.4, 1.6, k % 2 ? hcol.blue : hcol.red, { collide: true });
            for (const lz of [fz, bz]) T.pbox(cx, y + 38, lz, 18, 2, 2, k % 2 ? hcol.blue : hcol.red);
            for (const lx of [-8, 8]) T.pbox(cx + lx, y + 38, (fz + bz) / 2, 2, 2, 18, k % 2 ? hcol.blue : hcol.red);
            // the boom over the water and its back stay
            T.pbox(cx, y + 40, fz + 22, 4, 2.4, 60, k % 2 ? hcol.blue : hcol.red);
            T.pbox(cx, y + 40, bz - 8, 4, 2.4, 14, k % 2 ? hcol.blue : hcol.red);
            T.pbox(cx, y + 40, fz - 6, 6, 5, 8, hcol.white);
            T.cyl(cx, y + 40, (fz + bz) / 2, 0.6, 14, hcol.steel);
            T.light(cx, y + 54.5, (fz + bz) / 2, 'beacon'); T.light(cx, y + 42, fz + 50, 'beacon');
            T.light(cx, y + 37, fz - 2, 'flood');
        }
        // the container stacks behind the cranes
        if (G.containerYard) G.containerYard(b.cx - b.w / 2 + 6, b.cz - b.d / 2 + 6, b.cx + b.w / 2 - 6, b.cz + (toWater < 0 ? b.d / 2 : -b.d / 2) * -0.1 + (toWater < 0 ? 0 : 0), y);
        T.text('TURNING BASIN WHARVES', 0, y + 3, -half + 1, 1.4, 2, 2, 40);
        return { x: b.cx, z: b.cz };
    },

    // The tank farm: rows of round white storage tanks with stairs winding up their sides, a flare stack beyond
    tanks(ctx) {
        const G = ctx.G, b = freeBlock(G, ctx.x, ctx.z, 200, 160); if (!b) throw new Error('no free block');
        const T = frame(G, b), y = T.Y;
        built(G, ctx, b.cx, b.cz);
        T.ground(-b.w / 2, -b.d / 2, b.w / 2, b.d / 2, 'gravel');
        const R = 14, gap = 34, nx = Math.max(1, Math.floor((b.w - 10) / gap)), nz = Math.max(1, Math.floor((b.d - 10) / gap));
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
            const lx = (i - (nx - 1) / 2) * gap, lz = (j - (nz - 1) / 2) * gap, h = 12 + ((i + j) % 3) * 3, y = T.H(lx, lz) - 0.3;
            T.cyl(lx, y, lz, R, h, (i + j) % 4 ? hcol.tank : hcol.tankDark, { kind: 2, collide: true });
            T.cyl(lx, y + h, lz, R - 0.6, 0.6, hcol.tankDark);
            T.pbox(lx + R + 0.1, T.H(lx + R + 0.1, lz) - 0.3, lz, 0.6, h + y - T.H(lx + R + 0.1, lz) + 0.3, 1.2, hcol.steel);
            T.light(lx, y + h + 1, lz, 'lamp', { gy: y });
        }
        for (let k = 0; k < 4; k++) T.pbox(0, y + 2 + k * 0.2, -b.d / 2 + 4 + k * 1.4, b.w - 8, 0.6, 0.6, 0x9a9890);
        T.cyl(b.w / 2 - 6, y, b.d / 2 - 6, 1.2, 46, hcol.steel, { kind: 3, collide: true });
        T.light(b.w / 2 - 6, y + 47, b.d / 2 - 6, 'beacon');
        T.text('CHANNEL TANK FARM', 0, y + 2, b.d / 2 - 1, 1.2, 0, 2, 40);
        return { x: b.cx, z: b.cz };
    },

    // The big stadium: a rectangle of pale walls and glass under a roof of two panels that slide apart on a
    // white truss (sized to its block)
    stadium(ctx) {
        const G = ctx.G, b = freeBlock(G, ctx.x, ctx.z, 300, 240, 700); if (!b) throw new Error('no free block');
        const T = frame(G, b, b.w >= b.d ? 0 : Math.PI / 2), y = T.Y, W = Math.min(290, Math.max(b.w, b.d) - 12), D = Math.min(230, Math.min(b.w, b.d) - 12);
        built(G, ctx, b.cx, b.cz);
        T.ground(-b.w / 2, -b.d / 2, b.w / 2, b.d / 2, 'plaza');
        for (const [lx, lz, w, d] of [[0, D / 2 - 10, W, 20], [0, -D / 2 + 10, W, 20], [W / 2 - 10, 0, 20, D - 40], [-W / 2 + 10, 0, 20, D - 40]]) T.fbox(lx, lz, w, d, y, 52, FAC.MODERN, { tint: 0.86, name: lz > 10 ? 'Bayou City Stadium' : undefined, flags: lz > 10 ? 1 : 0 });
        T.pbox(0, y + 0.1, 0, W - 80, 0.2, D - 80, 0x3f8a3a);
        for (const e of [-1, 1]) { T.pbox(0, y + 52, e * (D / 2 - 6), W + 6, 4, 4, hcol.white); T.pbox(e * (W / 2 - 6), y + 52, 0, 4, 4, D, hcol.white); }
        for (const e of [-1, 1]) T.pbox(e * (W / 4 + 8), y + 56, 0, W / 2 - 30, 2, D - 14, 0xd8dce0);
        for (let k = 0; k < 8; k++) T.light(-W / 2 + 20 + k * (W - 40) / 7, y + 51, D / 2 - 30, 'flood');
        T.text('BAYOU CITY STADIUM', 0, y + 44, D / 2 + 0.3, 5, 0, 1, W * 0.6);
        T.text('HOME OF THE GUSHERS FOOTBALL CLUB', 0, y + 44, -D / 2 - 0.3, 3.4, 2, 1, W * 0.6);
        for (let k = 0; k < 8; k++) T.lamp(-W / 2 + k * W / 7, D / 2 + 4, 9);
        return { x: b.cx, z: b.cz };
    },

    // The old dome: the first stadium with a roof, a shallow dome of ribbed panels on a round wall of concrete
    // lattice, the ramps round it (sized to its block: in the real city it is 216 m across)
    olddome(ctx) {
        const G = ctx.G, b = freeBlock(G, ctx.x, ctx.z, 230, 230, 700); if (!b) throw new Error('no free block');
        const T = frame(G, b), y = T.Y, R = Math.min(108, Math.min(b.w, b.d) / 2 - 8);
        built(G, ctx, b.cx, b.cz);
        T.ground(-b.w / 2, -b.d / 2, b.w / 2, b.d / 2, 'plaza');
        // the round wall: a ring of lattice panels
        T.round(0, 0, R, y, 28, FAC.CONCRETE, 18, { tint: 0.95 });
        for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2; T.pbox(Math.cos(a) * (R + 0.4), y + 2, Math.sin(a) * (R + 0.4), 1, 24, 1, 0xd8d4cc, { turn: -a }); }
        // the shallow dome
        T.dome(0, y + 28, 0, R + 1, R * 0.33, 0xe2e4e6, 12);
        T.cyl(0, y + 28 + R * 0.33, 0, R * 0.16, 1.2, 0xc8ccd0);
        // the ramp towers round the wall
        for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.25; T.cyl(Math.cos(a) * (R + 9), y, Math.sin(a) * (R + 9), 7, 24, COL.concrete, { kind: 1, collide: true }); }
        for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; T.light(Math.cos(a) * (R + 2), y + 30, Math.sin(a) * (R + 2), 'flood'); }
        T.text('THE OLD DOME', 0, y + 22, R + 1.2, 4, 0, 1, R);
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.4; T.lamp(Math.cos(a) * (R + 20), Math.sin(a) * (R + 20), 8); }
        return { x: b.cx, z: b.cz };
    },
};
