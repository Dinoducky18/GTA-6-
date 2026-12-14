// The places people know in San Francisco (round 30), each an original model made of the game's own primitives at its
// hook (data/cities/sanfrancisco.js `landmarks`): facade boxes for the walls (their windows light at night), plain boxes
// and drums for the rest, the game's lamps and beacons, lettering for the names. No model, texture or logo comes from
// anywhere else, and the names are descriptive or invented.
//
// The two bridges are the map's own decks (the converter makes them from the design's two long roads over the water):
// here are only what stands on and over them, found by rule from the deck's own pieces (plan.bridgeEdges, by name): the
// towers on their piers, the main cables, the hangers, the railings and the lamps.
import { tools, COL, FAC } from './kit.js';
import { ROAD_BY_ID, ANY_ROAD } from '../../plan.js';

const SF = {
    red: 0xc0402c, redDark: 0x8a2a1e, grey: 0x8c939a, greyDark: 0x5c6268, concrete: 0xb4b0a8, white: 0xeeece6, cream: 0xe8dcb4,
    stone: 0xd8d0c0, gold: 0xc8a040, copper: 0x7a9a8a, tile: 0x2a7a4a, lacquer: 0xb02a22, wood: 0x7a5a3e, glass: 0xcfe4e0,
    brick: 0x9a4a36, lawn: 0x4a7a3a, seal: 0x4a3a2c, carRed: 0x9a2020, carRoof: 0x4a3426, dark: 0x22262c,
};
// the painted row's facades and their trim (pastels, each with its own colour of trim)
const LADIES = [[0xf2c4cc, 0x6a3a5a], [0xc4e4d6, 0x2a5a4a], [0xf6e0a8, 0x8a4a2a], [0xccd8f0, 0x2a3a6a], [0xe4cef0, 0x5a3a7a], [0xf4d4b0, 0x7a3a2a], [0xd0ecc4, 0x3a6a3a]];

// ------------------------------------------------------------------ a bridge's deck, in order along it
// The pieces of the map's deck named `name`, sorted along the bridge and turned all one way, as a list of points
// { x, z, y, s } (s: metres from the first end) with posAt(s) for any point between.
function deckLine(plan, name) {
    const E = (plan.bridgeEdges || []).filter((e) => e.name === name);
    if (!E.length) return null;
    const N = plan.nodes;
    const ends = E.flatMap((e) => [N[e.a], N[e.b]]);
    const xs = ends.map((n) => n.x), zs = ends.map((n) => n.z);
    const alongX = Math.max(...xs) - Math.min(...xs) > Math.max(...zs) - Math.min(...zs);
    const key = (n) => (alongX ? n.x : n.z);
    E.sort((p, q) => key(N[p.a]) + key(N[p.b]) - key(N[q.a]) - key(N[q.b]));
    const pts = [];
    for (const e of E) {
        const fwd = key(N[e.b]) >= key(N[e.a]);
        for (let k = 0; k <= 8; k++) {
            const u = k / 8, t = fwd ? u : 1 - u, a = N[e.a], b = N[e.b];
            const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: plan.edgeHeight(e, t) };
            const last = pts[pts.length - 1];
            if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.5) continue;
            p.s = last ? last.s + Math.hypot(p.x - last.x, p.z - last.z) : 0;
            pts.push(p);
        }
    }
    const total = pts[pts.length - 1].s;
    const posAt = (s) => {
        s = Math.max(0, Math.min(total, s));
        let k = 1; while (k < pts.length - 1 && pts[k].s < s) k++;
        const a = pts[k - 1], b = pts[k], f = (s - a.s) / ((b.s - a.s) || 1);
        return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f };
    };
    const dir = { x: (pts[pts.length - 1].x - pts[0].x) / total, z: (pts[pts.length - 1].z - pts[0].z) / total };
    return { pts, total, posAt, dir, hw: (E[0].deckW || 21) / 2 };
}

// A suspension bridge over the map's deck: two towers on piers in the water at the fractions `towers` of the deck's
// length, two main cables over them (a curve between the towers, falling to the deck's ends on either side), hangers
// every `hang` metres, a top rail along both edges and lamps every 40 m.
function suspension(ctx, o) {
    const { G } = ctx, plan = G.plan, L = deckLine(plan, o.name);
    if (!L) throw new Error(`no deck named ${o.name}`);
    const { total, posAt, dir, hw } = L, yaw = Math.atan2(dir.x, dir.z);
    const leg = hw + 2.2, rise = o.rise, col = o.color;
    const sT = o.towers.map((f) => f * total);
    const tower = sT.map((s) => posAt(s));
    const top = Math.max(...tower.map((p) => p.y)) + rise;
    // the cable's height at s along the deck: a curve between the towers, falling towards each end beyond them
    const cableY = (s) => {
        const d = posAt(s).y;
        if (s >= sT[0] && s <= sT[1]) { const u = (s - sT[0]) / (sT[1] - sT[0]), low = d + 3.2; return low + (top - low) * (2 * u - 1) ** 2; }
        const out = s < sT[0] ? (sT[0] - s) / sT[0] : (s - sT[1]) / (total - sT[1]), end = d + 2.2;
        return top - (top - end) * (1 - (1 - out) * (1 - out) * 0.85 - 0.15 * (1 - out));
    };
    // ---- the towers
    for (const p of tower) {
        const T = tools({ G, x: p.x, z: p.z, y: p.y, yaw });
        // the pier in the water, from the bay's floor to a little above the water
        T.pbox(0, -16, 0, 2 * leg + 12, 19, 18, SF.concrete, { collide: true });
        T.pbox(0, 3, 0, 2 * leg + 8, 1.2, 14, SF.greyDark);
        o.legs(T, p.y, top, leg);
        T.light(-leg, top + 2.5, 0, 'beacon'); T.light(leg, top + 2.5, 0, 'beacon');
    }
    // ---- the anchorages: a block of concrete beside each end of the deck, where the cables come down
    for (const s of [0, total]) {
        const p = posAt(s), T = tools({ G, x: p.x, z: p.z, y: p.y, yaw });
        for (const e of [-1, 1]) { const g = T.H(e * (leg + 1.4), 0); T.pbox(e * (leg + 1.4), Math.min(g, p.y) - 2, 0, 3.6, p.y + 3.6 - Math.min(g, p.y) + 2, 9, SF.concrete, { collide: true }); }
    }
    // ---- the main cables, in pieces of about 9 m (each a short level box spanning its rise), and the hangers
    const seg = 9;
    for (let s = 0; s < total - 0.5; s += seg) {
        const s1 = Math.min(total, s + seg), y0 = cableY(s), y1 = cableY(s1), p = posAt((s + s1) / 2);
        const T = tools({ G, x: p.x, z: p.z, y: p.y, yaw });
        for (const e of [-1, 1]) T.pbox(e * leg, Math.min(y0, y1) - 0.45, 0, 0.9, Math.abs(y1 - y0) + 0.9, s1 - s + 0.3, col);
    }
    for (let s = o.hang; s < total - 4; s += o.hang) {
        if (sT.some((t) => Math.abs(t - s) < 6)) continue;
        const p = posAt(s), cy = cableY(s);
        if (cy - p.y < 3.4) continue;
        const T = tools({ G, x: p.x, z: p.z, y: p.y, yaw });
        for (const e of [-1, 1]) T.pbox(e * leg, p.y + 1.1, 0, 0.28, cy - p.y - 1.1, 0.28, col);
    }
    // ---- the railings (a coloured top rail on posts, just outside the deck's own barriers) and the lamps
    for (let s = 0; s < total - 0.5; s += 6) {
        const s1 = Math.min(total, s + 6), p = posAt((s + s1) / 2), a = posAt(s), b = posAt(s1);
        const T = tools({ G, x: p.x, z: p.z, y: p.y, yaw });
        for (const e of [-1, 1]) {
            T.pbox(e * (hw + 0.45), Math.min(a.y, b.y) + 1.25, 0, 0.18, Math.abs(b.y - a.y) + 0.14, s1 - s + 0.05, col);
            T.pbox(e * (hw + 0.45), Math.min(a.y, b.y) + 0.1, 0, 0.14, 1.2, 0.14, col);
        }
    }
    for (let s = 20; s < total - 10; s += 40) {
        const p = posAt(s), T = tools({ G, x: p.x, z: p.z, y: p.y, yaw });
        for (const e of [-1, 1]) { T.cyl(e * (hw - 0.4), p.y, 0, 0.13, 8, COL.dark, { kind: 3 }); T.light(e * (hw - 1.3), p.y + 8, 0, 'lamp', { gy: p.y }); }
    }
}

// a cable car of the old kind (along local z, its floor at y): the red body, the cream cabin in the middle with its
// windows, the open benches at both ends with their grab poles, the dark roof with its clerestory, the trucks
export function cableCar(T, lx, y, lz) {
    T.pbox(lx, y + 0.02, lz, 2.0, 0.95, 6.4, SF.dark);
    T.pbox(lx, y + 0.95, lz, 2.5, 0.9, 8.4, SF.carRed, { collide: true });
    T.pbox(lx, y + 1.85, lz, 2.5, 1.5, 3.8, SF.cream);
    for (const e of [-1, 1]) T.pbox(lx + e * 1.26, y + 2.05, lz, 0.04, 0.8, 3.2, 0x22384a);
    for (const e of [-1, 1]) for (const f of [-1, 1]) {
        T.pbox(lx + e * 0.95, y + 1.4, lz + f * 3.1, 0.5, 0.45, 2.1, SF.wood);
        for (const g of [-1, 1]) T.cyl(lx + e * 1.15, y + 1.4, lz + f * (3.1 + g * 0.95), 0.05, 1.95, SF.gold);
    }
    T.pbox(lx, y + 3.35, lz, 2.7, 0.22, 8.7, SF.carRoof);
    T.pbox(lx, y + 3.57, lz, 1.3, 0.3, 6.2, SF.cream);
    for (const f of [-1, 1]) T.pbox(lx, y + 2.85, lz + f * 4.25, 1.6, 0.4, 0.06, 0xf4f0e0);
}

export const landmarks = {
    // The red bridge over the strait: two tall towers in the water, each a pair of legs that step in as they rise,
    // joined by portals with recessed panels; the main cables over them; hangers; the red railing; lamps
    redbridge(ctx) {
        suspension(ctx, {
            name: 'Red Bridge', towers: [0.2, 0.8], rise: 104, hang: 15, color: SF.red,
            legs(T, d, top, leg) {
                // three stages, each a little narrower; portals between them (the art-deco steps of the tower)
                const st = [[3, d + 34, 5.2, 7.4], [d + 34, d + 70, 4.4, 6.6], [d + 70, top, 3.6, 5.8]];
                for (const [y0, y1, w, dd] of st) for (const e of [-1, 1]) {
                    T.pbox(e * leg, y0, 0, w, y1 - y0, dd, SF.red, { collide: y0 < 10 });
                    T.pbox(e * leg, y1 - 1.2, 0, w + 0.8, 1.2, dd + 0.8, SF.redDark);
                }
                for (const [yy, h] of [[d - 3, 3], [d + 30, 4.2], [d + 64, 3.6], [top - 4.4, 4.4]]) {
                    T.pbox(0, yy, 0, 2 * leg, h, 3.2, SF.red);
                    for (const k of [-1, 0, 1]) T.pbox(k * (leg * 0.6), yy + h * 0.22, 1.62, leg * 0.42, h * 0.56, 0.08, SF.redDark);
                }
                // the cable saddles and the caps
                for (const e of [-1, 1]) { T.pbox(e * leg, top, 0, 4.4, 1.6, 6.4, SF.redDark); T.pbox(e * leg, top + 1.6, 0, 2.6, 0.8, 4, SF.red); }
            },
        });
    },

    // The bay span: grey steel towers, each a pair of legs with a lattice of X braces between them, over a long grey
    // suspension span out to the island
    bayspan(ctx) {
        suspension(ctx, {
            name: 'Bay Span', towers: [0.24, 0.76], rise: 88, hang: 13, color: SF.grey,
            legs(T, d, top, leg) {
                for (const e of [-1, 1]) {
                    T.pbox(e * leg, 3, 0, 3.6, top - 3, 5.2, SF.grey, { collide: true });
                    T.pbox(e * leg, top - 1.4, 0, 4.4, 1.4, 6.2, SF.greyDark);
                }
                T.pbox(0, d - 3, 0, 2 * leg, 3, 3, SF.grey);
                // the panels of X braces above the deck: each brace a row of short pieces stepping across
                const panels = 4, y0 = d + 8, ph = (top - 4 - y0) / panels;
                for (let k = 0; k < panels; k++) {
                    const yb = y0 + k * ph;
                    T.pbox(0, yb + ph - 1.6, 0, 2 * leg, 1.6, 2.2, SF.grey);
                    for (let q = 0; q < 8; q++) {
                        const f = (q + 0.5) / 8, lx = -leg + 2 * leg * f;
                        T.pbox(lx, yb + ph * f - 0.6, 0, 2 * leg / 8 + 0.3, 1.2, 1.0, SF.greyDark);
                        T.pbox(lx, yb + ph * (1 - f) - 0.6, 0, 2 * leg / 8 + 0.3, 1.2, 1.0, SF.greyDark);
                    }
                }
            },
        });
    },

    // The needle pyramid: a slender white tower that narrows all the way up to a point, with two narrow wings
    // standing out on its sides near the top and a lit spire; a grove of tall trees at its foot (260 m)
    pyramid(ctx) {
        const T = tools(ctx), y = T.Y, n = 26, sh = 9;
        T.ground(-34, -34, 34, 34, 'plaza');
        for (let k = 0; k < n; k++) {
            const w = 36 * (1 - ((k + 0.5) / n) * 0.9);
            T.fbox(0, 0, w, w, y + k * sh, sh, FAC.MODERN, { tint: 1.04, flags: k === 0 ? 1 : 0, name: k === 0 ? 'Needle Pyramid' : undefined });
        }
        // the wings: tall narrow fins on two faces, near the top
        for (const e of [-1, 1]) T.pbox(e * 5.2, y + 150, 0, 3.2, 64, 7, SF.white);
        // the spire
        T.pbox(0, y + n * sh, 0, 3.6, 12, 3.6, SF.white);
        T.pbox(0, y + n * sh + 12, 0, 2.0, 10, 2.0, SF.white);
        T.cyl(0, y + n * sh + 22, 0, 0.4, 10, SF.white, { kind: 3 });
        T.light(0, y + n * sh + 32.5, 0, 'beacon');
        for (const [a, b] of [[-30, 26], [-24, 30], [30, 26], [24, 30], [-30, -26], [30, -26]]) T.tree(a, b, ctx.G.TREE.PINE, 1.6);
        for (const [a, b] of [[-28, 34], [28, 34]]) T.lamp(a, b);
        T.text('NEEDLE PYRAMID', 0, y + 6.4, 17.6, 1.2, 0, 1, 26);
    },

    // The hilltop tower: a white fluted column on the top of the hill, with a ring of arched windows at its crown and
    // a little round pavilion at its foot; the car park round it looks over the bay
    hilltower(ctx) {
        const T = tools(ctx), y = T.Y, R = 5.2, H = 56;
        T.ground(-24, -24, 24, 24, 'plaza');
        T.fbox(0, 0, 18, 18, y, 5, FAC.MODERN, { tint: 1.05, flags: 1, name: 'Hilltop Tower' });
        T.cyl(0, y + 5, 0, R, H - 5, SF.white, { collide: false });
        for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; T.pbox(Math.sin(a) * R, y + 5, Math.cos(a) * R, 0.9, H - 12, 0.7, 0xf6f4ee, { turn: a }); }
        for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2; T.pbox(Math.sin(a) * (R + 0.02), y + H - 7, Math.cos(a) * (R + 0.02), 1.3, 3.6, 0.1, 0x2a3440, { turn: a }); }
        T.cyl(0, y + H - 2.4, 0, R + 0.6, 1.0, SF.white);
        T.cyl(0, y + H - 1.4, 0, R - 0.6, 2.2, SF.white);
        T.light(0, y + H + 1, 0, 'beacon');
        for (const [a, b] of [[-20, 20], [20, 20], [-20, -20], [20, -20]]) T.lamp(a, b, 5);
        for (const [a, b] of [[-14, -20], [14, -20], [-20, 0], [20, 0]]) T.tree(a, b, ctx.G.TREE.CYPRESS, 1.2);
        T.text('HILLTOP TOWER', 0, y + 3.6, 9.2, 0.8, 0, 1, 16);
    },

    // The ferry hall at the foot of the main street: a long low hall of pale stone with arched windows, a pitched roof,
    // and a clock tower in the middle of its front, looking up the main street; its slips behind it in the water
    ferry(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-22, -56, 14, 56, 'plaza');
        T.fbox(0, 0, 26, 104, y, 12.6, FAC.BRICK_BROWN, { tint: 1.32, flags: 1, name: 'The Ferry Hall' });
        T.G.gable(...T.at(0, 0), 27, 105, y + 12.6, 4.6, T.yaw, 0x8a8a86);
        // the clock tower: three stages, a clock on every face, a lantern and a flagpole
        const tx = -8;
        T.fbox(tx, 0, 11, 11, y + 12.6, 30, FAC.BRICK_BROWN, { tint: 1.36 });
        T.pbox(tx, y + 42.6, 0, 12, 1.2, 12, SF.stone);
        T.fbox(tx, 0, 9, 9, y + 43.8, 10, FAC.BRICK_BROWN, { tint: 1.38 });
        for (let f = 0; f < 4; f++) {
            const a = f * Math.PI / 2, ox = Math.sin(a) * 4.56, oz = Math.cos(a) * 4.56;
            T.pbox(tx + ox, y + 45.2, oz, f % 2 ? 0.1 : 6.2, 6.2, f % 2 ? 6.2 : 0.1, 0xf4f0e0);
            T.pbox(tx + ox * 1.01, y + 48.1, oz * 1.01, f % 2 ? 0.12 : 0.3, 2.6, f % 2 ? 0.3 : 0.12, SF.dark);
            T.pbox(tx + ox * 1.01, y + 48.1, oz * 1.01, f % 2 ? 0.12 : 2.0, 0.3, f % 2 ? 2.0 : 0.12, SF.dark);
        }
        T.pbox(tx, y + 53.8, 0, 10, 1.0, 10, SF.stone);
        T.cyl(tx, y + 54.8, 0, 3.4, 5, SF.stone);
        T.dome(tx, y + 59.8, 0, 3.4, 2.6, SF.copper, 5);
        T.cyl(tx, y + 62.4, 0, 0.15, 7, COL.white, { kind: 3 });
        T.light(tx, y + 62, 0, 'beacon');
        // the arcade along the front (local -x) and the name
        for (let k = -6; k <= 6; k++) if (Math.abs(k) > 0) T.cyl(-13.6, y, k * 7.6, 0.5, 6.4, SF.stone, { kind: 1 });
        T.pbox(-13.6, y + 6.4, 0, 1.6, 0.8, 100, SF.stone);
        T.text('FERRY HALL', -13.7, y + 9.8, 22, 1.4, 3, 1, 20);
        T.text('FERRY HALL', -13.7, y + 9.8, -22, 1.4, 3, 1, 20);
        // the slips behind: two wooden piers out into the bay on piles
        for (const sz of [-30, 30]) {
            T.pbox(34, -14, sz, 36, 16.4, 7, SF.wood);
            T.pbox(52.4, y - 0.2, sz, 0.8, 1.2, 7, SF.wood);
        }
        for (const [a, b] of [[-20, -50], [-20, 50], [-20, -30], [-20, 30]]) T.lamp(a, b);
        for (const [a, b] of [[-19, -10], [-19, 10]]) T.tree(a, b, ctx.G.TREE.SABAL, 1.2);
    },

    // The wharf: a big painted sign at the foot of the piers, a crab on top of it, and the sea lions' floats in the
    // water between two piers (each float held by its piles)
    wharf(ctx) {
        const T = tools(ctx), y = T.Y;
        for (const e of [-1, 1]) T.cyl(e * 6.5, y, 0, 0.35, 9.5, SF.dark, { kind: 3, collide: true });
        T.pbox(0, y + 6.2, 0, 14.6, 3.4, 0.5, 0x1c3a6a);
        T.pbox(0, y + 6.0, 0, 15, 0.3, 0.6, SF.gold); T.pbox(0, y + 9.6, 0, 15, 0.3, 0.6, SF.gold);
        T.text("FISHERMAN'S WHARF", 0, y + 7.9, 0.3, 1.6, 0, 1, 13.4);
        T.text("FISHERMAN'S WHARF", 0, y + 7.9, -0.3, 1.6, 2, 1, 13.4);
        // the crab: a red body, its legs and its two claws up
        T.pbox(0, y + 9.9, 0, 3.2, 1.1, 2.2, 0xd8402a);
        for (const e of [-1, 1]) { for (let k = 0; k < 3; k++) T.pbox(e * 2.1, y + 9.9, -0.7 + k * 0.7, 1.4, 0.25, 0.25, 0xc8381e); T.pbox(e * 2.2, y + 10.8, 0.8, 0.6, 1.6, 0.6, 0xd8402a); T.pbox(e * 2.4, y + 12.2, 0.8, 1.0, 0.7, 0.8, 0xd8402a); }
        T.light(-6.5, y + 9.8, 0, 'lamp', { gy: y }); T.light(6.5, y + 9.8, 0, 'lamp', { gy: y });
        // the floats: six of them in two rows, out in the water behind the sign (local -z is out over the bay)
        for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
            const lx = -18 + k * 16 + r * 6, lz = -120 - r * 26;
            if (T.H(lx, lz) > -1.2) continue;
            T.pbox(lx, -0.05, lz, 9, 0.5, 6, 0x8a7a62);
            for (const [a, b] of [[-4, -2.6], [4, -2.6], [-4, 2.6], [4, 2.6]]) T.cyl(lx + a, -14, lz + b, 0.25, 14, SF.wood, { collide: false });
            // the sea lions, lying about
            for (let s = 0; s < 3 + ((k + r) % 2); s++) { const sx = lx - 3 + s * 2.1, sz = lz + ((s % 2) ? 1.2 : -1.0); T.pbox(sx, 0.45, sz, 0.8, 0.5, 2.0, SF.seal, { turn: s * 0.5 }); T.pbox(sx, 0.75, sz + 0.9, 0.5, 0.45, 0.5, SF.seal); }
        }
    },

    // The Rock: the island prison in the bay, a long grey cell house on the top, the lighthouse beside it, the old water
    // tower over the dock and the ruin of the warden's house
    rock(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-70, -26, 70, 26, 'gravel');
        T.fbox(0, 0, 92, 26, y, 13, FAC.CONCRETE, { tint: 0.92, flags: 0, name: 'The Rock' });
        T.fbox(-52, 0, 14, 20, y, 9, FAC.CONCRETE, { tint: 0.86 });
        T.pbox(0, y + 13, 0, 93, 0.6, 27, 0x8a8680);
        for (let k = 0; k < 10; k++) T.pbox(-40 + k * 9, y + 13.6, 0, 2.2, 1.2, 24, 0x9a968e);
        // the lighthouse
        T.fbox(56, -8, 10, 8, y, 7, FAC.STUCCO, { tint: 1.1 });
        T.cyl(56, y + 7, -8, 2.2, 18, SF.white);
        T.cyl(56, y + 25, -8, 2.6, 0.6, SF.dark);
        T.cyl(56, y + 25.6, -8, 1.8, 2.4, 0xe8f0e8);
        T.dome(56, y + 28, -8, 1.9, 1.4, SF.dark, 4);
        T.light(56, y + 27, -8, 'beacon');
        // the water tower on its legs
        for (const [a, b] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) T.cyl(40 + a, y, 16 + b, 0.3, 14, 0x6a5a4a, { kind: 3 });
        T.cyl(40, y + 14, 16, 4.2, 5, 0xb8b0a0);
        T.dome(40, y + 19, 16, 4.2, 1.6, 0x6a5a4a, 4);
        T.text('THE ROCK', 40, y + 16.5, 20.3, 1.6, 0, 1, 7.6);
        // the warden's house, a roofless ruin
        T.pbox(-30, y, 18, 16, 6, 0.6, 0xa8a094); T.pbox(-30, y, 6, 16, 6, 0.6, 0xa8a094);
        for (const e of [-1, 1]) T.pbox(-30 + e * 7.7, y, 12, 0.6, 6, 12, 0xa8a094);
        for (const [a, b] of [[-62, 18], [-10, -20], [20, 22], [64, 12]]) T.tree(a, b, ctx.G.TREE.CYPRESS, 0.9);
    },

    // City Hall on the plaza: a long white stone hall with corner pavilions, a portico of columns on its front, and the
    // great dome over the middle on a drum of columns, with a lantern on top; rows of clipped trees on the plaza
    cityhall(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-60, -45, 60, 45, 'plaza');
        T.fbox(0, -8, 100, 44, y, 24, FAC.MODERN, { tint: 1.0, flags: 1, name: 'City Hall' });
        for (const [a, b] of [[-44, -8], [44, -8]]) { T.fbox(a, b, 16, 48, y, 28, FAC.MODERN, { tint: 1.02 }); T.pbox(a, y + 28, b, 17, 1.4, 49, SF.stone); }
        T.pbox(0, y + 24, -8, 101, 1.4, 45, SF.stone);
        // the portico on the front (local +z): columns, the entablature and a low pediment
        for (let k = 0; k < 10; k++) T.cyl(-18 + k * 4, y + 2, 15.6, 0.85, 18, SF.stone, { kind: 1, collide: true });
        T.pbox(0, y, 17.6, 46, 2, 6, SF.stone);
        T.pbox(0, y + 20, 15.6, 42, 3, 3.4, SF.stone);
        T.G.gable(...T.at(0, 15.6), 42, 3.4, y + 23, 4, T.yaw, SF.stone);
        // the drum, its ring of columns, the dome, the lantern
        T.cyl(0, y + 25.4, -8, 17, 4, SF.stone);
        T.cyl(0, y + 29.4, -8, 14.2, 16, 0xe8e4da);
        for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; T.cyl(Math.sin(a) * 15.2, y + 29.4, -8 + Math.cos(a) * 15.2, 0.6, 15, SF.stone); }
        T.cyl(0, y + 44.4, -8, 16, 2, SF.stone);
        T.dome(0, y + 46.4, -8, 15.4, 17, 0x9aa49c, 10);
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; T.pbox(Math.sin(a) * 9, y + 50, -8 + Math.cos(a) * 9, 0.5, 9, 0.5, SF.gold, { turn: a }); }
        T.cyl(0, y + 62.8, -8, 3.2, 7, SF.stone);
        T.dome(0, y + 69.8, -8, 3.4, 3, SF.gold, 5);
        T.cyl(0, y + 72.6, -8, 0.3, 6, SF.gold, { kind: 3 });
        T.light(0, y + 78.8, -8, 'beacon');
        T.text('CITY HALL', 0, y + 21.4, 17.4, 1.6, 0, 1, 30);
        // the plaza: rows of clipped trees, lamps and two flagpoles
        for (let k = 0; k < 6; k++) for (const e of [-1, 1]) T.tree(e * (24 + Math.floor(k / 3) * 9), 24 + (k % 3) * 7, ctx.G.TREE.BROAD, 1.0);
        for (const e of [-1, 1]) { T.cyl(e * 12, y, 34, 0.14, 18, COL.white, { kind: 3, collide: true }); T.pbox(e * 12 + 1.6, y + 15.6, 34, 3.0, 2.0, 0.06, e < 0 ? 0x2a4a8a : 0xc8a040); }
        for (const [a, b] of [[-54, 38], [54, 38], [-20, 40], [20, 40]]) T.lamp(a, b);
    },

    // The painted row: seven narrow wooden houses in a row facing the square, each a different pastel with its own
    // colour of trim, a bay window, a stoop, a steep gable to the front, stepping down the slope one by one
    ladies(ctx) {
        const T = tools({ ...ctx, yaw: -Math.PI / 2 }), G = ctx.G;
        for (let k = 0; k < 7; k++) {
            const lx = -29 + k * 9.7, [face, trim] = LADIES[k], g = T.H(lx, 0);
            T.pbox(lx, g, 0, 8.8, 9.6, 13, face, { asIs: false, collide: true });
            // the bay window (three storeys high), its glass and frames
            T.pbox(lx - 1.4, g + 1.2, 7.2, 3.8, 7.6, 1.4, face);
            for (const yy of [2.2, 5.6]) { T.pbox(lx - 1.4, g + yy, 7.94, 3.0, 1.9, 0.06, 0x22303a); T.pbox(lx - 1.4, g + yy + 2.05, 7.95, 3.4, 0.25, 0.08, trim); }
            T.pbox(lx + 2.6, g + 5.6, 6.54, 1.4, 1.9, 0.06, 0x22303a);
            // the cornice, the gable to the front with its trim, the roof
            T.pbox(lx, g + 9.6, 0.2, 9.2, 0.6, 13.6, trim);
            const [gx, gz] = T.at(lx, 0);
            G.gable(gx, gz, 8.8, 13, g + 10.2, 4.6, T.yaw, trim === 0x2a5a4a ? 0x3a4a44 : 0x4a3a3a);
            T.pbox(lx, g + 10.4, 6.6, 7.6, 2.4, 0.08, face);
            T.pbox(lx, g + 11.2, 6.66, 3.0, 1.2, 0.08, trim);
            // the stoop and the door
            T.pbox(lx + 2.6, g, 7.6, 2.2, 1.3, 2.4, 0xd8d0c0);
            T.pbox(lx + 2.6, g + 1.3, 6.54, 1.3, 2.4, 0.08, trim);
        }
        T.text('THE PAINTED ROW', 0, T.H(0, 12) + 1.0, 12, 0.8, 0, 2, 12);
    },

    // The dragon gate at the foot of Chinatown: over the street, square to it, found by rule from the nearest street
    // (its width decides the gate's): red posts, three green-tiled roofs with upturned eaves (the middle one higher,
    // over the roadway), gold ornaments, a board with the name; lanterns strung up the street behind it
    dragongate(ctx) {
        const G = ctx.G, nr = G.plan.nearestRoad(ctx.x, ctx.z, 40, ANY_ROAD);
        if (!nr) throw new Error('no street for the gate');
        const e = nr.edge, A = G.plan.nodes[e.a], B = G.plan.nodes[e.b], cls = ROAD_BY_ID[e.cls];
        const T = tools({ G, x: nr.x, z: nr.z, y: G.plan.edgeHeight(e, nr.t), yaw: Math.atan2(B.x - A.x, B.z - A.z) });
        const y = T.Y, half = cls.width / 2 + cls.walk + 0.9, side = cls.walk + 1.2;
        for (const s of [-1, 1]) {
            T.pbox(s * half, y - 0.6, 0, 1.3, 9.8, 1.3, SF.lacquer, { collide: true });
            T.pbox(s * (half - side), y - 0.6, 0, 1.0, 7.6, 1.0, SF.lacquer, { collide: true });
            T.pbox(s * (half - side / 2), y + 5.4, 0, side + 1.2, 0.6, 1.6, SF.lacquer);
            T.pbox(s * (half - side / 2), y + 6.6, 0, side + 3, 0.5, 3.4, SF.tile);
            T.pbox(s * (half - side / 2), y + 7.1, 0, side + 1.6, 0.4, 2.2, SF.tile);
        }
        const mid = 2 * (half - side);
        T.pbox(0, y + 7.4, 0, mid + 1.2, 0.8, 1.6, SF.lacquer);
        T.pbox(0, y + 6.2, 0, mid * 0.5, 1.2, 0.5, SF.gold);
        T.pbox(0, y + 9.2, 0, mid + 5, 0.6, 4.2, SF.tile);
        T.pbox(0, y + 9.8, 0, mid + 3, 0.5, 2.8, SF.tile);
        T.pbox(0, y + 10.3, 0, mid + 1, 0.4, 1.0, SF.tile);
        for (const s of [-1, 1]) { T.pbox(s * (mid / 2 + 2.6), y + 9.6, 0, 0.8, 1.0, 4.2, SF.tile); T.pbox(s * 2, y + 10.7, 0, 1.2, 1.0, 0.8, SF.gold); }
        T.pbox(0, y + 10.7, 0, 1.0, 0.8, 0.8, SF.gold);
        T.pbox(0, y + 8.1, 0.82, 4.4, 1.0, 0.06, SF.gold);
        T.text('CHINATOWN', 0, y + 8.1, 0.9, 0.7, 0, 1, 4);
        T.text('CHINATOWN', 0, y + 8.1, -0.9, 0.7, 2, 1, 4);
        // the lanterns strung across the street behind the gate
        for (let k = 1; k <= 4; k++) {
            const lz = -k * 14, gy = T.H(0, lz);
            for (let q = -3; q <= 3; q++) T.pbox(q * (half / 4), gy + 6.2 - Math.abs(q) * 0.12, lz, 0.6, 0.8, 0.6, 0xe03020);
        }
    },

    // The crooked street: flower beds in the bends of the zig-zag down the hill (low, never in the roadway), found by
    // rule from the street's own pieces, and a sign at the top
    lombard(ctx) {
        const G = ctx.G, plan = G.plan;
        const E = plan.edges.filter((e) => e.name === 'Crooked Lombard');
        if (!E.length) throw new Error('no crooked street');
        const FLOW = [0x3a7a3a, 0xd04a7a, 0x4a8a3a, 0xc83a3a, 0x3a7a3a, 0x8a5ac8];
        let n = 0, topN = null;
        for (const e of E) {
            const a = plan.nodes[e.a], b = plan.nodes[e.b], L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, hw = ROAD_BY_ID[e.cls].width / 2;
            if (!topN || a.y > topN.y) topN = a;
            for (let t = 2; t < L - 2; t += 2.2) for (const s of [-1, 1]) {
                const x = a.x + ux * t - uz * s * (hw + 1.6), z = a.z + uz * t + ux * s * (hw + 1.6);
                const nr = plan.nearestRoad(x, z, 20, ANY_ROAD);
                if (nr && nr.dist < ROAD_BY_ID[nr.edge.cls].width / 2 + 1.1) continue;
                G.plain(x, G.H(x, z) - 0.05, z, 1.8, 0.3, 1.8, FLOW[(n++) % FLOW.length], { rot: Math.atan2(ux, uz) });
            }
        }
        if (topN) { const T = tools({ G, x: topN.x + 9, z: topN.z - 4, y: G.H(topN.x + 9, topN.z - 4), yaw: 0 }); T.roadSign('CROOKED STREET', 0, 0, 3, 2.6, 0.7); }
    },

    // The cable car turntable at the foot of the first line: a round wooden deck in the street on a steel ring, the
    // rails over it, and the ticket kiosk on the pavement beside it (the tracks and the running cars are runtime.js's)
    cablecar(ctx) {
        const G = ctx.G, nr = G.plan.nearestRoad(ctx.x, ctx.z, 40, ANY_ROAD);
        if (!nr) throw new Error('no street for the turntable');
        const e = nr.edge, A = G.plan.nodes[e.a], B = G.plan.nodes[e.b], cls = ROAD_BY_ID[e.cls];
        const T = tools({ G, x: nr.x, z: nr.z, y: G.plan.edgeHeight(e, nr.t), yaw: Math.atan2(B.x - A.x, B.z - A.z) }), y = T.Y;
        T.cyl(0, y - 0.04, 0, 5.4, 0.12, 0x3a3836);
        T.cyl(0, y - 0.02, 0, 5.0, 0.13, SF.wood);
        for (const e2 of [-1, 1]) T.pbox(e2 * 0.72, y + 0.1, 0, 0.12, 0.04, 10.2, 0x8a8f94);
        // the kiosk on the pavement
        const kx = cls.width / 2 + cls.walk + 1.8;
        T.pbox(kx, y, 0, 2.2, 2.6, 2.6, 0x2a5a3a, { asIs: false, collide: true });
        T.pbox(kx, y + 2.6, 0, 2.8, 0.25, 3.2, SF.carRed);
        T.text('CABLE CARS', kx - 1.12, y + 2.1, 0, 0.42, 3, 0, 2.2);
        T.light(kx, y + 3.2, 0, 'lamp', { gy: y });
    },

    // The cable car barn: a brick hall with big arched doors where the cables are wound (the winding wheels turn
    // behind the windows), two old cars waiting on the forecourt in front of the doors
    carbarn(ctx) {
        const T = tools({ ...ctx, yaw: -Math.PI / 2 }), y = T.Y;
        T.ground(-24, -18, 24, 28, 'plaza');
        T.fbox(0, -4, 40, 28, y, 13, FAC.BRICK_RED, { tint: 0.95, flags: 1, name: 'The Cable Car Barn' });
        T.pbox(0, y + 13, -4, 41, 1.2, 29, 0x6e3a2c);
        for (const e of [-1, 1]) { T.pbox(e * 7, y, 10.1, 5.2, 6.2, 0.1, 0x1c1c20); T.pbox(e * 7, y + 6.2, 10.12, 5.8, 0.6, 0.12, SF.stone); }
        T.text('CABLE CAR BARN', 0, y + 9.6, 10.2, 1.3, 0, 1, 24);
        // the big winding wheels on the roof (seen from the street above)
        for (const e of [-1, 1]) { T.cyl(e * 10, y + 14.2, -6, 3.8, 0.5, SF.dark); T.cyl(e * 10, y + 14.7, -6, 0.6, 0.8, SF.gold); }
        // the forecourt: a short stretch of rails out of each door, and a car on each
        for (const e of [-1, 1]) {
            for (const r of [-0.72, 0.72]) T.pbox(e * 7 + r, y + 0.02, 15.5, 0.12, 0.05, 11, 0x8a8f94);
            cableCar(T, e * 7, y, 15.2);
        }
        for (const [a, b] of [[-20, 24], [20, 24]]) T.lamp(a, b, 5);
    },

    // The rotunda of the fine arts by its lagoon: an open round temple of tall columns under a salmon-coloured dome,
    // two curved colonnades sweeping away on either side behind it, the lagoon in front with its swans, cypresses round
    rotunda(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.ground(-70, -84, 70, 70, 'lawn');
        T.water(0, -50, 120, 54, y + 0.3, true);
        // the rotunda: a ring of paired columns, the entablature, the drum and the dome
        const R = 14, cz = 12;
        T.pbox(0, y, cz, 34, 1.2, 34, 0xd8c4a8, { collide: true });
        for (let k = 0; k < 8; k++) {
            const a = (k + 0.5) / 8 * Math.PI * 2;
            for (const d of [-1.4, 1.4]) { const b = a + d / R; T.cyl(Math.sin(b) * R, y + 1.2, cz + Math.cos(b) * R, 0.9, 17, 0xd4bea0, { kind: 1, collide: true }); }
            T.pbox(Math.sin(a) * R, y + 18.2, cz + Math.cos(a) * R, 7, 3.6, 3, 0xc8ae90, { turn: a });
        }
        T.cyl(0, y + 21.8, cz, R + 1.6, 1.4, 0xc8ae90);
        T.cyl(0, y + 23.2, cz, R - 1, 4, 0xd4bea0);
        T.dome(0, y + 27.2, cz, R - 1, 11, 0xc88a6a, 9);
        T.cyl(0, y + 38, cz, 1.6, 2.6, 0xd4bea0);
        // the colonnades: arcs of columns behind the rotunda on either side, with their beams
        for (const s of [-1, 1]) for (let k = 0; k < 9; k++) {
            const a = s * (0.45 + k * 0.12), x = Math.sin(a) * 52, z = cz + 20 - Math.cos(a) * 40;
            T.cyl(x, y, z, 0.8, 12, 0xd4bea0, { kind: 1, collide: true });
            T.pbox(x, y + 12, z, 7, 1.8, 2.2, 0xc8ae90, { turn: a });
        }
        for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; T.tree(Math.cos(a) * 66, -50 + Math.sin(a) * 34 * 1.1, G.TREE.CYPRESS, 1.2 + (k % 3) * 0.15); }
        for (const [a, b] of [[-30, 36], [30, 36], [-40, 0], [40, 0]]) T.lamp(a, b, 5);
        T.text('ROTUNDA OF THE FINE ARTS', 0, y + 0.9, cz + 17.2, 0.7, 0, 2, 20);
    },

    // The glass conservatory in the long park: a white wooden glass house with a domed middle pavilion and two long
    // wings, flower beds on the lawn in front
    conservatory(ctx) {
        const T = tools(ctx), y = T.Y, G = ctx.G;
        T.ground(-40, -16, 40, 30, 'lawn');
        T.pbox(0, y, 0, 15, 9, 15, SF.glass, { asIs: false, collide: true });
        for (const e of [-1, 1]) { T.pbox(e * 7.55, y, 0, 0.3, 9, 15.2, SF.white); T.pbox(0, y, e * 7.55, 15.2, 9, 0.3, SF.white); }
        T.cyl(0, y + 9, 0, 8.6, 1.4, SF.white);
        T.dome(0, y + 10.4, 0, 8.2, 8, 0xe2f0ee, 8);
        T.cyl(0, y + 18.2, 0, 1.4, 2.4, SF.white);
        T.dome(0, y + 20.6, 0, 1.4, 1, SF.white, 3);
        for (const e of [-1, 1]) {
            T.pbox(e * 19, y, 0, 22, 6.4, 10, SF.glass, { asIs: false, collide: true });
            T.G.gable(...T.at(e * 19, 0), 10, 22, y + 6.4, 3.4, T.yaw + Math.PI / 2, 0xe8f2f0);
            for (let k = 0; k < 6; k++) T.pbox(e * (9.5 + k * 3.8), y, 5.05, 0.25, 6.4, 0.2, SF.white);
            T.pbox(e * 31.5, y, 0, 5, 8.4, 12, SF.glass, { asIs: false, collide: true });
            T.dome(e * 31.5, y + 8.4, 0, 3.4, 2.6, 0xe2f0ee, 5);
        }
        const FL = [0xd04a7a, 0xe8c030, 0xc83a3a, 0x8a5ac8, 0xe87830];
        for (let k = 0; k < 10; k++) T.pbox(-27 + k * 6, y, 18 + (k % 2) * 4, 4, 0.3, 2.2, FL[k % FL.length]);
        for (const [a, b] of [[-38, 26], [38, 26]]) T.lamp(a, b, 4.5);
        T.text('THE GLASS CONSERVATORY', 0, y + 7.4, 7.7, 0.8, 0, 1, 14);
    },

    // The windmill at the far end of the park: a tapering eight-sided tower, its cap, four sails in an X, and a tulip
    // garden round its foot
    windmill(ctx) {
        const T = tools(ctx), y = T.Y;
        T.ground(-16, -16, 16, 16, 'lawn');
        for (let k = 0; k < 6; k++) T.cyl(0, y + k * 3.6, 0, 6.2 - k * 0.45, 3.7, 0xece4d4, { collide: k === 0 });
        T.pbox(0, y + 3.6, 0, 14, 0.5, 14, 0x6a5a4a);
        T.cyl(0, y + 21.6, 0, 4.0, 1.2, 0x5a4a3a);
        T.dome(0, y + 22.8, 0, 4.0, 3.2, 0x5a4a3a, 5);
        T.pbox(0, y + 21.6, 3.6, 1.2, 1.2, 3.2, 0x4a3a2a);
        // the sails: two crossing arms, each a row of short lattice pieces stepping out from the hub
        const hub = y + 22.2;
        for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let k = 1; k <= 7; k++) {
            const r = k * 1.75;
            T.pbox(sx * r * 0.707, hub + sy * r * 0.707 - 0.9, 5.4, 1.9, 1.8, 0.16, k % 2 ? 0xf2ece0 : 0x8a6a4a);
        }
        const TU = [0xd83a3a, 0xe8c030, 0xd04a7a, 0xe87830];
        for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; T.pbox(Math.sin(a) * 11, y, Math.cos(a) * 11, 3, 0.28, 1.6, TU[k % TU.length], { turn: a }); }
        T.text('THE PARK WINDMILL', 0, y + 1.6, 7.0, 0.6, 0, 2, 8);
    },

    // The summit mast: a three-legged radio mast of red and white on the saddle between the twin summits, its legs
    // closing in as they rise, braced at every level, two cross-arms near the top, beacons on every tip (about 150 m)
    mast(ctx) {
        const T = tools(ctx), y = T.Y, H = 150, n = 15;
        const legAt = (h, k) => { const r = 3 + 13 * (1 - h / H), a = k / 3 * Math.PI * 2 + 0.3; return [Math.sin(a) * r, Math.cos(a) * r]; };
        for (let s = 0; s < n; s++) {
            const h0 = s * H / n, h1 = (s + 1) * H / n, colr = s % 2 ? SF.white : 0xc8302a;
            for (let k = 0; k < 3; k++) {
                const [x0, z0] = legAt(h0, k), [x1, z1] = legAt(h1, k);
                T.pbox((x0 + x1) / 2, y + h0, (z0 + z1) / 2, 1.4 + Math.abs(x1 - x0), H / n, 1.4 + Math.abs(z1 - z0), colr, { collide: s === 0 });
            }
            if (s % 2 === 0) for (let k = 0; k < 3; k++) {
                const [x0, z0] = legAt(h1, k), [x1, z1] = legAt(h1, (k + 1) % 3), L = Math.hypot(x1 - x0, z1 - z0);
                T.pbox((x0 + x1) / 2, y + h1 - 0.6, (z0 + z1) / 2, L, 0.6, 0.6, colr, { turn: Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2 });
            }
        }
        for (const hh of [104, 136]) {
            T.pbox(0, y + hh, 0, 44, 1.4, 1.4, 0xc8302a);
            for (const e of [-1, 1]) { T.cyl(e * 22, y + hh + 1.4, 0, 0.3, 6, SF.white, { kind: 3 }); T.light(e * 22, y + hh + 7.6, 0, 'beacon'); }
        }
        T.light(0, y + H + 1, 0, 'beacon');
        T.pbox(0, y, -26, 12, 4, 8, 0xa8a49c, { collide: true });
    },

    // The ballpark by the water: brick stands round three sides and a low wall open to the bay on the fourth, a clock
    // tower of brick at the gate, the field and its diamond, light towers, a big board over the bay side
    ballpark(ctx) {
        const T = tools(ctx), y = T.Y, W = 160, D = 146;
        T.ground(-W / 2 - 6, -D / 2 - 6, W / 2 + 6, D / 2 + 6, 'plaza');
        T.fbox(0, D / 2 - 9, W, 18, y, 26, FAC.BRICK_RED, { tint: 1.0, flags: 1, name: 'Bayside Ballpark' });
        T.fbox(0, -D / 2 + 9, W, 18, y, 26, FAC.BRICK_RED, { tint: 0.96 });
        T.fbox(-W / 2 + 9, 0, 18, D - 36, y, 26, FAC.BRICK_RED, { tint: 0.98 });
        // the bay side (local +x): a low wall and the big board on its legs
        T.pbox(W / 2 - 2, y, 0, 3, 4, D - 36, SF.brick, { collide: true });
        for (const e of [-1, 1]) T.pbox(W / 2 - 4, y, e * 14, 2, 22, 2, SF.dark, { collide: true });
        T.pbox(W / 2 - 4, y + 22, 0, 2, 12, 40, 0x1a1e26);
        T.text('SEALS', W / 2 - 5.1, y + 30, 0, 3, 3, 1, 30);
        // the field, the diamond, the stands inside
        T.pbox(10, y + 0.1, 0, W - 50, 0.2, D - 50, 0x3f8a3a);
        T.pbox(-26, y + 0.32, 0, 30, 0.06, 30, 0xb08050, { turn: Math.PI / 4 });
        for (let k = 0; k < 3; k++) {
            T.pbox(0, y + 2 + k * 6, D / 2 - 22 - k * 5, W - 40, 6, 8, k === 2 ? 0xd8d8dc : 0x1c1c24);
            T.pbox(0, y + 2 + k * 6, -D / 2 + 22 + k * 5, W - 40, 6, 8, k === 2 ? 0xd8d8dc : 0x1c1c24);
        }
        // the clock tower at the gate, its four clocks and its flag
        T.fbox(-W / 2 + 6, D / 2 - 6, 12, 12, y, 40, FAC.BRICK_RED, { tint: 1.05 });
        T.pyramid(-W / 2 + 6, y + 40, D / 2 - 6, 13, 3, 10, 5, 0x3a5a4a);
        T.pbox(-W / 2 + 6, y + 32, D / 2 + 0.1, 5, 5, 0.1, 0xf4f0e0);
        T.cyl(-W / 2 + 6, y + 50, D / 2 - 6, 0.15, 6, COL.white, { kind: 3 });
        for (const [a, b] of [[-W / 2 + 10, -D / 2 + 10], [W / 2 - 10, -D / 2 + 10], [-W / 2 + 10, D / 2 - 10], [W / 2 - 10, D / 2 - 10]]) { T.cyl(a, y, b, 0.6, 42, COL.steel, { kind: 3, collide: true }); T.light(a, y + 42, b, 'flood'); }
        T.text('BAYSIDE BALLPARK', 10, y + 22, D / 2 + 0.2, 3, 0, 1, 80);
        T.text('HOME OF THE SAN FRANCISCO SEALS', 10, y + 22, -D / 2 - 0.2, 2.2, 2, 1, 90);
    },
};
