// The tools New Orleans' builders share (round 30; Houston's kit, round 23, with a few more): a local frame turned by
// the hook's yaw, facade boxes and plain boxes placed in it (with their colliders), round towers of facade slabs, domes
// of stacked drums, lettering, lights and water; and for this city's turned plots (the fan of streets by the river) a
// paved or grassed slab laid in the frame, pitched roofs in the frame, iron fences, neon signs. Everything goes through
// the shared primitives of world/lots.js (G).
import { FAC } from '../../styles.js';
import { signAspect } from '../../miami/consts.js';

export { FAC };
export const COL = {
    gold: 0xd4a62a, goldDark: 0xa87e1c, limestone: 0xd9d3c2, granite: 0x9a8a82, redGranite: 0x8a5a4a, concrete: 0xb8b4ac, steel: 0x8a9098, white: 0xeceef0,
    dark: 0x2a2e34, brick: 0x9a4a36, brickDark: 0x6e3a2c, cream: 0xe0cfa8, copper: 0x5a9a86, glass: 0x24405a, clay: 0xa8502c, track: 0x5a4a40, rail: 0x70747a,
    water: 0x2a5a78, wood: 0x7a5a3e, green: 0x3f6a3a, awning: 0xb02a2a, teal: 0x2a8a9a, navy: 0x1c2c48,
    iron: 0x1c1e20, lawn: 0x4f7a3a, paving: 0xb8ae9a, flag: 0x9a9284, stucco: 0xf0ece2, bronze: 0x3a3228, tomb: 0xe6e2d8,
    tombGrey: 0xc8c4ba, streetcar: 0x2e6a3a, streetcarRed: 0xb02a24, cream: 0xe8dcbc, purple: 0x5a2a8a, gold: 0xd4a62a,
};

export function tools(ctx) {
    const { G } = ctx, yaw = ctx.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
    const X = ctx.x, Z = ctx.z, Y = ctx.y;
    // a point of the local frame (lx to the landmark's right, lz towards its front) in the world
    const at = (lx, lz) => [X + lx * c + lz * s, Z - lx * s + lz * c];
    const C = () => G.C;
    // a facade box (windows, lit at night): centre (lx, lz), w along local x, d along local z, from y0 up h; turned `turn` more
    const fbox = (lx, lz, w, d, y0, h, style, o = {}) => {
        const [x, z] = at(lx, lz), r = yaw + (o.turn || 0);
        const b = G.box(x, z, w, d, y0, h, style, o.flags || 0, { tint: o.tint ?? 1, bury: o.bury ?? 0.5, collide: Math.abs(r) < 1e-4 ? o.collide : false });
        if (Math.abs(r) >= 1e-4) { b.rot = r; if (o.collide !== false) C().cols.push({ t: 'obb', x, z, hx: w / 2, hz: d / 2, a: -r, y0: y0 - 0.5, y1: y0 + h }); }
        if (o.name) b.name = o.name;
        return b;
    };
    // a plain coloured box: centre (lx, lz), bottom y, size w x h x d
    const pbox = (lx, y, lz, w, h, d, color, o = {}) => {
        const [x, z] = at(lx, lz), r = yaw + (o.turn || 0);
        // (colOnly: a collider and nothing drawn, for a fence of thin bars that should stop you as a whole)
        if (o.colOnly) { C().cols.push({ t: 'obb', x, z, hx: w / 2, hz: d / 2, a: -r, y0: y - 0.3, y1: y + h }); return; }
        G.plain(x, y, z, w, h, d, color, { rot: r, a: -r, collide: !!o.collide, asIs: o.asIs ?? true });
    };
    const cyl = (lx, y, lz, r, h, color, o = {}) => { const [x, z] = at(lx, lz); G.cyl(x, y, z, r, h, color, { collide: o.collide ?? false, kind: o.kind || 0 }); };
    // a round tower of facade slabs: a regular polygon of 2n sides made of n slabs through the middle
    const round = (lx, lz, R, y0, h, style, n = 6, o = {}) => {
        const side = 2 * R * Math.sin(Math.PI / (2 * n)), across = 2 * R * Math.cos(Math.PI / (2 * n));
        for (let k = 0; k < n; k++) fbox(lx, lz, across, side, y0, h, style, { ...o, turn: (o.turn || 0) + k * Math.PI / n, collide: false });
        const [x, z] = at(lx, lz); C().cols.push({ t: 'circle', x, z, r: R, y0: y0 - 0.5, y1: y0 + h });
    };
    // a dome of stacked drums: radius R at the foot, `rise` metres high (a half sphere when rise === R)
    const dome = (lx, y, lz, R, rise, color, n = 9) => {
        for (let k = 0; k < n; k++) { const a0 = (k / n) * Math.PI / 2, a1 = ((k + 1) / n) * Math.PI / 2; cyl(lx, y + Math.sin(a0) * rise, lz, R * Math.cos((a0 + a1) / 2) + 0.05, (Math.sin(a1) - Math.sin(a0)) * rise + 0.05, color); }
    };
    // a stepped pyramid of plain squares (open == true: every other course left out, a lattice against the sky)
    const pyramid = (lx, y, lz, w0, w1, h, n, color, open = false, turn = 0) => {
        const ch = h / n;
        for (let k = 0; k < n; k++) { const w = w0 + (w1 - w0) * (k / (n - 1)); pbox(lx, y + k * ch, lz, w, open ? ch * 0.55 : ch + 0.02, w, color, { turn }); }
    };
    // lettering (look 1: big letters; 0: shop lettering; 2: a green road sign), its middle at (lx, y, lz), facing local direction `face`
    // (0 front (+z), 1 right (+x), 2 back, 3 left), `h` metres tall; also seen from behind when both === true
    const text = (str, lx, y, lz, h, face = 0, look = 1, maxW = 1e9) => {
        const [x, z] = at(lx, lz), rot = yaw + face * Math.PI / 2;
        let w = h * signAspect(str, look); if (w > maxW) { h *= maxW / w; w = maxW; }
        (C().msigns || (C().msigns = [])).push({ x, y, z, rot, w, h, text: str, look });
    };
    const light = (lx, y, lz, kind = 'beacon', extra) => { const [x, z] = at(lx, lz); C().lights.push({ x, y, z, kind, ...(extra || {}) }); };
    const lamp = (lx, lz, hgt = 7.5) => { const [x, z] = at(lx, lz), g = G.H(x, z); G.cyl(x, g, z, 0.12, hgt, COL.dark, { collide: false, kind: 3 }); C().lights.push({ x, y: g + hgt, z, kind: 'lamp', gy: g }); };
    // still water at height y: a round or a square sheet. Near by it is the game's pool water (it ripples and takes the sky);
    // under it lies a plain sheet of the water's colour that is drawn from any distance, so a lake does not vanish far off.
    // An oval is laid as a row of discs. Nothing is planted in it (the ground under it is marked as taken).
    const water = (lx, lz, w, d, y, isRound = true) => {
        const [x, z] = at(lx, lz);
        C().pools.push({ x, z, y, w, d, round: isRound });
        const m = Math.max(w, d) / 2 + 2; G.mark(x - m, z - m, x + m, z + m, 2);
        if (!isRound) { G.plain(x, y - 0.4, z, w, 0.34, d, COL.water, { rot: yaw, asIs: true }); return; }
        const r = Math.min(w, d) / 2 * 0.9, L = Math.max(w, d) / 2 * 0.9 - r, n = Math.max(1, Math.ceil(L / (r * 0.6)));
        for (let k = -n; k <= n; k++) { const t = n ? (k / n) * L : 0, p = w >= d ? at(lx + t, lz) : at(lx, lz + t); G.cyl(p[0], y - 0.4, p[1], r * (1 - 0.18 * Math.abs(k / (n || 1))), 0.34, COL.water, { collide: false }); if (!n) break; }
    };
    const ground = (lx0, lz0, lx1, lz1, type) => { const a = at(lx0, lz0), b = at(lx1, lz1), p = at(lx0, lz1), q = at(lx1, lz0); G.ground(Math.min(a[0], b[0], p[0], q[0]), Math.min(a[1], b[1], p[1], q[1]), Math.max(a[0], b[0], p[0], q[0]), Math.max(a[1], b[1], p[1], q[1]), type); };
    // (a tree of the landmark: not where a building or a pool stands; a slab of paving or lawn is no hindrance)
    const tree = (lx, lz, type, sc = 1) => { const [x, z] = at(lx, lz); if (G.isOcc(x, z) < 2) G.tree(x, z, type, sc); };
    // a green road sign on two posts beside a road (the text faces local direction `face`)
    const roadSign = (str, lx, lz, face = 0, hgt = 5.2, sh = 1.1) => {
        const w = Math.min(14, sh * signAspect(str, 2)) + 0.8, [x, z] = at(lx, lz), g = G.H(x, z), r = yaw + face * Math.PI / 2, cx = Math.cos(r), sx = Math.sin(r);
        for (const e of [-1, 1]) G.cyl(x + e * cx * (w / 2 - 0.3), g, z - e * sx * (w / 2 - 0.3), 0.11, hgt + sh, 0x8a8f94, { collide: e === 1, kind: 3 });
        G.plain(x, g + hgt - 0.35, z, w, sh + 0.7, 0.12, 0x0a5a34, { rot: r, asIs: true });
        (C().msigns || (C().msigns = [])).push({ x: x + sx * 0.1, y: g + hgt, z: z + cx * 0.1, rot: r, w: w - 0.8, h: sh, text: str, look: 2 });
    };
    // a slab laid flat in the frame (paving, a lawn, a path): its top `t` above y; the ground under it is marked taken
    // (no tree of the chunks is planted there)
    const slab = (lx, lz, w, d, y, color, t = 0.06) => {
        pbox(lx, y - 0.04, lz, w, t + 0.04, d, color);
        const r = Math.hypot(w, d) / 2 * 0.7, [x, z] = at(lx, lz);
        G.mark(x - r, z - r, x + r, z + r, 1);
    };
    // a pitched roof in the frame: ridge `len` long along local x (alongX) or local z, `wid` across, eaves at y, h high
    const gable = (lx, lz, len, wid, y, h, color, alongX = true) => { const [x, z] = at(lx, lz); G.gable(x, z, len, wid, y, h, yaw + (alongX ? 0 : Math.PI / 2), color); };
    // an iron fence from (ax, az) to (bx, bz): a top rail and posts (a gap of `gate` metres left in its middle)
    const fence = (ax, az, bx, bz, y, hgt = 1.6, gate = 0) => {
        const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, turn = Math.atan2(-uz, ux);
        const part = (t0, t1) => {
            if (t1 - t0 < 0.5) return;
            const m = (t0 + t1) / 2, len = t1 - t0;
            pbox(ax + ux * m, y + hgt - 0.08, az + uz * m, len, 0.08, 0.08, COL.iron, { turn });
            pbox(ax + ux * m, y + 0.12, az + uz * m, len, 0.08, 0.08, COL.iron, { turn });
            // (a stout post every 4.8 m, a thin bar every 0.8 m between; the collider is the fence's whole length)
            for (let t = t0, k = 0; t <= t1 + 0.01; t += 0.8, k++) pbox(ax + ux * t, y, az + uz * t, k % 6 ? 0.04 : 0.12, k % 6 ? hgt - 0.05 : hgt + 0.15, k % 6 ? 0.04 : 0.12, COL.iron, { turn });
            pbox(ax + ux * m, y, az + uz * m, len, hgt, 0.1, COL.iron, { turn, collide: true, colOnly: true });
        };
        if (gate > 0) { part(0, L / 2 - gate / 2); part(L / 2 + gate / 2, L); } else part(0, L);
    };
    // a neon sign (render/neon.js: a coloured board that glows at night and lights the pavement), facing local `face`
    const neon = (lx, y, lz, w, h, face = 0, kind = 'club') => {
        const [x, z] = at(lx, lz);
        (C().nightlife || (C().nightlife = [])).push({ x, y, z, rot: yaw + face * Math.PI / 2, w, h, kind, id: Math.round(x * 13 + z * 7) });
    };
    return { G, X, Z, Y, yaw, at, fbox, pbox, cyl, round, dome, pyramid, text, light, lamp, water, ground, tree, roadSign, slab, gable, fence, neon, H: (lx, lz) => { const [x, z] = at(lx, lz); return G.H(x, z); } };
}
