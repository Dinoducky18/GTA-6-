// Las Vegas (round 21): the two "builders" its landmark descriptions (defs.js) are run with.
//
// A landmark is described once, in its own frame (x to its right, z to its front, y up from the ground at
// its place), as calls on a builder B: solid parts (box, cyl, beam, tris), what a player bumps into (col,
// colc), lamps, pools, trees, ground. The description is run twice:
//   - staticBuilder: while the world's static content is made (world/lots.js calls the city's landmark
//     hooks). Only the parts the world's own systems need are taken: collision, light sprites, water
//     surfaces, trees, ground, the occupancy that keeps rule-placed things off the plot.
//   - meshBuilder: when the game is installed (index.js install). The solid parts become one merged
//     mesh per landmark, drawn with the game's own hinted material (core/geom.js: vertex colours and a
//     per-vertex hint for roughness, metal and glow at night), as world/landmarks.js does for Miami's.
// Nothing here loads a model or a picture from anywhere: every shape is made from boxes, cylinders,
// cones, spheres and triangles in code.

// material hints (paint mask, roughness, metalness, glow at night)
export const M = {
    STONE: [0, 0.9, 0, 0], PLASTER: [0, 0.8, 0, 0], METAL: [0, 0.4, 0.8, 0], GLASS: [0, 0.12, 0.9, 0], GOLD: [0, 0.3, 1, 0.15],
    GLOW: [0, 0.4, 0, 1.2], LIT: [0, 0.6, 0, 0.45], DIM: [0, 0.8, 0, 0.18], NEON: [0, 0.3, 0, 2.2], WATER: [0, 0.08, 0.2, 0.25],
};
// where each landmark stands (set by the static pass, read by the mesh pass): id -> { x, y, z, yaw, def }
export const SITES = new Map();

const rotY = (yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (lx, lz) => [lx * c + lz * s, -lx * s + lz * c]; };

// ---------------------------------------------------------------- the static pass
export function staticBuilder(G, site) {
    const C = G.C, R = rotY(site.yaw), X = (lx, lz) => site.x + R(lx, lz)[0], Z = (lx, lz) => site.z + R(lx, lz)[1], Y = site.y;
    const quarter = Math.abs(Math.sin(site.yaw * 2)) < 0.01;      // a quarter turn: plain boxes will do
    const swap = Math.abs(Math.sin(site.yaw)) > 0.7;
    const nop = () => B;
    const B = {
        static: true, mesh: false, G, site, y: Y, rng: G.rng,
        box: nop, cyl: nop, cone: nop, beam: nop, tris: nop, ball: nop, torus: nop, board: nop,
        sub: () => B, anim: nop, extra: nop,
        // an upright wall or block a player and a car cannot pass (local centre, half sizes, from y0 to y1 above the ground)
        col(lx, lz, hx, hz, y0, y1) {
            const o = { x: X(lx, lz), z: Z(lx, lz), y0: Y + y0, y1: Y + y1 };
            if (quarter) C.cols.push({ t: 'box', ...o, hx: swap ? hz : hx, hz: swap ? hx : hz });
            else C.cols.push({ t: 'obb', ...o, hx, hz, a: -site.yaw });
            return B;
        },
        colc(lx, lz, r, y0, y1) { C.cols.push({ t: 'circle', x: X(lx, lz), z: Z(lx, lz), r, y0: Y + y0, y1: Y + y1 }); return B; },
        // a light sprite and its pool on the ground at night (kinds of world/city.js: lamp, flood, beacon, canopy, neon ...)
        light(lx, ly, lz, kind = 'lamp', extra = {}) { const x = X(lx, lz), z = Z(lx, lz); C.lights.push({ x, y: Y + ly, z, kind, gy: Y, ...extra }); return B; },
        pool(lx, lz, w, d, ly = 0.1, round = false) { C.pools.push({ x: X(lx, lz), z: Z(lx, lz), y: Y + ly, w: swap ? d : w, d: swap ? w : d, round }); return B; },
        tree(lx, lz, type, s = 1) { G.tree(X(lx, lz), Z(lx, lz), type, s); return B; },
        prop(type, lx, lz, rot = 0) { G.prop(type, X(lx, lz), Z(lx, lz), rot + site.yaw); return B; },
        // the plot: its surface, and nothing rule-placed on it
        ground(lx0, lz0, lx1, lz1, type = 'plaza') {
            const xs = [X(lx0, lz0), X(lx1, lz1)], zs = [Z(lx0, lz0), Z(lx1, lz1)];
            const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
            if (type) G.ground(x0, z0, x1, z1, type);
            G.mark(x0, z0, x1, z1, 2);
            return B;
        },
        // a place of this landmark the game's own pieces look for (index.js: the casino floors' tables)
        spot(kind, lx, lz, extra = {}) { (site.spots || (site.spots = [])).push({ kind, x: X(lx, lz), z: Z(lx, lz), y: Y, yaw: site.yaw, ...extra }); return B; },
        world(lx, lz) { return [X(lx, lz), Z(lx, lz)]; },
    };
    return B;
}

// a lettered board on a landmark (drawn by the mesh pass only)
export function board(B, lines, w, h, x, y, z, ry = 0, o = {}) { if (B.mesh) B.board(lines, w, h, x, y, z, ry, o); return B; }
