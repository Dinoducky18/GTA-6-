// Las Vegas (round 21): its landmarks, each described once in its own frame (kit.js runs a description
// twice: for the world's static content and for the meshes). x is to the landmark's right, z to its
// front (the side it shows the street), y up from the ground. Sizes in metres, after the real places
// they stand for; every model is original, made here from simple solids.
import { M, board } from './kit.js';

const TAU = Math.PI * 2;
const TREE = { BROAD: 0, PINE: 1, PALM: 2, CYPRESS: 3, CACTUS: 4 };
const hsh = (i, k = 0) => { let h = (Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const palms = (B, list, s = 1.2) => { for (const [x, z] of list) B.tree(x, z, TREE.PALM, s); };

// the furniture of a casino floor: rows of slot machines, roulette and blackjack tables (index.js makes them playable)
export function casinoFloor(B, x0, z0, x1, z1, y = 0.08) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    B.box(w, 0.08, d, 0x7a1626, cx, y - 0.08, cz, { mat: M.DIM });
    // a pattern in the carpet
    for (let i = 0; i < 6; i++) B.box(w * 0.96, 0.02, 0.5, 0xc8a040, cx, y, z0 + (i + 0.5) * d / 6, { mat: M.DIM });
    // slot machines: two banks along the sides, back to back
    const slot = (x, z, ry, k) => {
        const c = Math.cos(ry), s = Math.sin(ry), f = (a, b) => [x + a * c + b * s, z - a * s + b * c];
        B.box(0.8, 1.25, 0.7, [0x2a2a34, 0x5a1420, 0x1a3a5a, 0x3a2a5a][k % 4], x, y, z, { ry, mat: M.METAL });
        const p = f(0, 0.36); B.box(0.62, 0.5, 0.04, [0xffc837, 0x40e0ff, 0xff5aa0, 0x80ff60][k % 4], p[0], y + 0.68, p[1], { ry, mat: M.GLOW });
        B.box(0.84, 0.3, 0.74, 0xd0a030, x, y + 1.25, z, { ry, mat: M.LIT });
        const q = f(0, 0.95); B.cyl(0.2, 0.5, 0x601820, q[0], y, q[1], { seg: 8 });
        B.spot('slots', q[0], q[1]);
    };
    const nx = Math.max(2, Math.floor((w - 8) / 2.2));
    for (let i = 0; i < nx; i++) {
        const x = x0 + 4 + (i + 0.5) * (w - 8) / nx;
        slot(x, z0 + 2.2, 0, i); slot(x, z1 - 2.2, Math.PI, i + 1);
    }
    for (let i = 0; i < nx; i += 1) { const x = x0 + 4 + (i + 0.5) * (w - 8) / nx; B.col(x, z0 + 2.2, 0.4, 0.35, 0, 1.5).col(x, z1 - 2.2, 0.4, 0.35, 0, 1.5); }
    // tables down the middle: roulette and blackjack by turns
    const nt = Math.max(2, Math.floor((w - 14) / 9));
    for (let i = 0; i < nt; i++) {
        const x = x0 + 7 + (i + 0.5) * (w - 14) / nt, z = cz + (i % 2 ? d * 0.14 : -d * 0.14);
        if (i % 2 === 0) {
            // roulette: a long green table with the wheel at one end
            B.box(3.6, 0.82, 1.7, 0x3a2416, x, y, z).box(3.4, 0.05, 1.5, 0x1c7a3c, x, y + 0.82, z, { mat: M.DIM });
            B.cyl(0.62, 0.16, 0x4a2c14, x - 1.2, y + 0.84, z, { seg: 20 }).cyl(0.5, 0.05, 0xb01818, x - 1.2, y + 1.0, z, { seg: 20, mat: M.LIT }).cone(0.14, 0.2, 0xd8b040, x - 1.2, y + 1.02, z, { mat: M.GOLD });
            B.col(x, z, 1.8, 0.85, 0, 1.1).spot('roulette', x + 0.4, z + 1.6);
        } else {
            // blackjack: a half-round table, the dealer's side straight
            B.cyl(1.5, 0.8, 0x3a2416, x, y, z, { seg: 18 }).cyl(1.42, 0.05, 0x1c6a4a, x, y + 0.8, z, { seg: 18, mat: M.DIM });
            B.box(0.5, 0.04, 0.34, 0xf0f0e8, x - 0.3, y + 0.86, z + 0.2, { mat: M.LIT }).box(0.26, 0.12, 0.4, 0x202028, x + 0.9, y + 0.86, z - 0.5);
            B.colc(x, z, 1.5, 0, 1.1).spot('blackjack', x, z + 2.1);
        }
        // a lamp over each table
        B.cyl(0.9, 0.25, 0xffe0a0, x, y + 3.2, z, { seg: 12, mat: M.GLOW, rTop: 0.3 });
        B.light(x, 3.4, z, 'lamp', { small: true });
    }
    // a cashier's cage at the back
    B.box(6, 2.6, 1.2, 0x4a2c14, cx, y, z0 + 0.8).box(5.6, 0.9, 0.1, 0xd8b040, cx, y + 1.3, z0 + 1.45, { mat: M.GOLD });
    B.spot('casino', cx, cz, { w, d });
}

export const LANDMARKS = {
    // ------------------------------------------------------------ the black glass pyramid with its beam of light
    pyramid(B) {
        const S = 90, Hh = 107, k = Hh / S;      // half side, height, rise of a face per metre inward
        B.ground(-S - 24, -S - 10, S + 24, S + 70, 'plaza');
        const A = [0, Hh, 0], c = [[-S, 0, S], [S, 0, S], [S, 0, -S], [-S, 0, -S]];
        const GL = { mat: M.GLASS, two: true };
        B.tris([c[1], c[2], A, c[2], c[3], A, c[3], c[0], A], 0x0b0b10, GL);
        // the front face, with the doorway cut out of its foot (16 m wide, 9 m high)
        const dw = 8, dh = 9, dz = S - dh / k, n = [[-dw, 0, S], [-dw, dh, dz], [dw, dh, dz], [dw, 0, S]];
        B.tris([c[0], n[0], n[1], c[0], n[1], A, n[1], n[2], A, n[2], c[1], A, n[2], n[3], c[1]], 0x0b0b10, GL);
        // a line of light up each edge, and the lamp at the top
        for (const p of c) for (let i = 1; i < 26; i++) { const t = i / 26; B.box(0.8, 0.8, 0.8, 0xfff0c0, p[0] * (1 - t) * 1.004, Hh * t, p[2] * (1 - t) * 1.004, { mat: M.NEON }); }
        B.ball(3.2, 0xffffff, 0, Hh + 0.5, 0, { mat: M.NEON });
        B.light(0, Hh + 3, 0, 'flood');
        // the gate: two sloping pylons of sandstone and the porch between them
        for (const s of [-1, 1]) { B.box(10, 16, 9, 0xc8a878, s * 14.5, 0, S + 5, { mat: M.STONE }).box(8.6, 5, 7.6, 0xb89868, s * 14.5, 16, S + 5, { mat: M.STONE }).box(11, 1, 10, 0xd8b040, s * 14.5, 21, S + 5, { mat: M.GOLD }); B.col(s * 14.5, S + 5, 5, 4.5, 0, 22); }
        B.box(19, 1.6, 12, 0xc8a878, 0, 9.4, S + 3, { mat: M.STONE });
        board(B, [{ t: 'LUXOR', color: '#ffd24a', font: 'Georgia, serif' }], 16, 3.2, 0, 13.5, S + 9.6, 0, { bg: '#16120c', border: '#c8a040' });
        // an avenue of obelisks and palms to the street
        for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
            const z = S + 22 + i * 15;
            B.box(1.8, 13, 1.8, 0xc0a070, s * 12, 0, z, { mat: M.STONE }).cone(1.3, 2.4, 0xd8b040, s * 12, 13, z, { seg: 4, ry: Math.PI / 4, mat: M.GOLD });
            B.colc(s * 12, z, 1.2, 0, 14).light(s * 12, 1.2, z + 2, 'lamp', { small: true });
            B.tree(s * 22, z, TREE.PALM, 1.3);
        }
        // the walls a player cannot walk through (the foot of the glass), with the doorway left open
        const t = 5;
        B.col(0, -S + t / 2, S, t / 2, 0, 14).col(-S + t / 2, 0, t / 2, S, 0, 14).col(S - t / 2, 0, t / 2, S, 0, 14);
        for (const s of [-1, 1]) B.col(s * (dw + (S - dw) / 2), S - t / 2, (S - dw) / 2, t / 2, 0, 14);
        // inside: the casino floor under the hollow of the pyramid
        casinoFloor(B, -42, -30, 42, 46);
        B.box(160, 0.06, 160, 0x2a2420, 0, 0, 0, { mat: M.STONE });
        for (const [x, z] of [[-30, -10], [30, -10], [-30, 30], [30, 30], [0, 10]]) { B.cyl(0.25, 14, 0x403830, x, 8, z, { seg: 6, mat: M.METAL }).ball(1.6, 0xfff0d0, x, 8, z, { mat: M.GLOW }); B.light(x, 8, z, 'flood'); }
    },

    // ------------------------------------------------------------ the fairy-tale castle
    castle(B) {
        B.ground(-70, -44, 70, 50, 'plaza');
        const WHITE = 0xf0ece0, CREAM = 0xe4dcc4, ROOFS = [0xc8202c, 0x2060c8, 0xe0a820, 0x8a3ab0, 0xe06018, 0x1c9a8a];
        const crenel = (x, y, z, w, d) => { const n = Math.max(2, Math.round(w / 3)), m = Math.max(2, Math.round(d / 3)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) B.box(1.3, 1.2, 0.8, WHITE, x - w / 2 + (i + 0.5) * w / n, y, z + s * (d / 2 - 0.4)); for (let i = 0; i < m; i++) for (const s of [-1, 1]) B.box(0.8, 1.2, 1.3, WHITE, x + s * (w / 2 - 0.4), y, z - d / 2 + (i + 0.5) * d / m); };
        const tower = (x, z, r, h, k, col = WHITE) => {
            B.cyl(r, h, col, x, 0, z, { seg: 16 }).cyl(r * 1.16, 1.6, CREAM, x, h - 1.6, z, { seg: 16 }).cone(r * 1.28, r * 2.6, ROOFS[k % ROOFS.length], x, h, z, { seg: 16, mat: M.LIT });
            B.cyl(0.12, 2.4, 0xd8b040, x, h + r * 2.6, z, { seg: 5, mat: M.GOLD }).box(1.4, 0.8, 0.06, ROOFS[(k + 2) % ROOFS.length], x + 0.7, h + r * 2.6 + 1.5, z, { mat: M.LIT });
            for (let i = 0; i < Math.floor(h / 7); i++) B.box(0.9, 1.8, 0.2, 0xffe6a0, x, 5 + i * 7, z + r - 0.05, { mat: M.GLOW });
        };
        // the walls and the gatehouse
        B.box(96, 13, 44, WHITE, 0, 0, -6).col(0, -6, 48, 22, 0, 14); crenel(0, 13, -6, 96, 44);
        B.box(20, 20, 12, CREAM, 0, 0, 20).col(-7.5, 20, 2.5, 6, 0, 20).col(7.5, 20, 2.5, 6, 0, 20); crenel(0, 20, 20, 20, 12);
        B.box(10, 8, 12.2, 0x2a1c14, 0, 0, 20.1);      // the dark of the gateway
        board(B, [{ t: 'EXCALIBUR', color: '#ffd24a', font: 'Georgia, serif', stroke: '#5a1010', strokeW: 8 }], 16, 2.8, 0, 14.5, 26.2, 0, {});
        // the keep and its crowd of towers
        B.box(40, 30, 28, WHITE, 0, 13, -8); crenel(0, 43, -8, 40, 28);
        tower(0, -8, 6.5, 74, 1); tower(-13, -2, 4.2, 58, 0); tower(13, -2, 4.2, 58, 2); tower(-9, -18, 3.6, 64, 3); tower(9, -18, 3.6, 64, 4);
        tower(-22, 4, 3.4, 44, 5); tower(22, 4, 3.4, 44, 0); tower(-48, 16, 5.5, 34, 1); tower(48, 16, 5.5, 34, 0); tower(-48, -28, 5.5, 38, 2); tower(48, -28, 5.5, 38, 3);
        tower(-30, 16, 2.6, 26, 4); tower(30, 16, 2.6, 26, 5); tower(-10, 26, 2.4, 28, 2); tower(10, 26, 2.4, 28, 0);
        for (const [x, z, r] of [[-48, 16, 5.5], [48, 16, 5.5], [-48, -28, 5.5], [48, -28, 5.5], [-10, 26, 2.4], [10, 26, 2.4]]) B.colc(x, z, r, 0, 40);
        // the moat and the bridge
        B.pool(-30, 36, 38, 9, 0.12).pool(30, 36, 38, 9, 0.12).box(11, 0.5, 12, 0x8a6a48, 0, 0.1, 34, { mat: M.STONE });
        for (const s of [-1, 1]) { B.light(s * 9, 9, 27, 'flood').light(s * 40, 6, 20, 'flood'); B.tree(s * 60, 30, TREE.BROAD, 1.2).tree(s * 64, 8, TREE.BROAD, 1.1); }
    },

    // ------------------------------------------------------------ the half-size iron tower
    irontower(B) {
        const Hh = 165, IRON = 0x6a5438, hw = (y) => (y < 35 ? 31 - (31 - 17.5) * (y / 35) : y < 70 ? 17.5 - (17.5 - 9) * ((y - 35) / 35) : 9 * Math.pow(1 - (y - 70) / (Hh - 62), 1.5) + 1.6);
        B.ground(-36, -36, 36, 36, 'plaza');
        const lv = [0, 9, 18, 27, 35, 44, 53, 62, 70, 82, 95, 108, 121, 134, 146];
        const LIT = { mat: M.LIT };
        for (let i = 0; i + 1 < lv.length; i++) {
            const y0 = lv[i], y1 = lv[i + 1], a = hw(y0), b = hw(y1), t = Math.max(0.9, 4.2 - i * 0.26);
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
                B.beam([sx * a, y0, sz * a], [sx * b, y1, sz * b], t, IRON, LIT);
                // each leg is a lattice: an inner member and ties
                if (y1 <= 70) { const ia = a - Math.max(3, a * 0.3), ib = b - Math.max(3, b * 0.3); B.beam([sx * ia, y0, sz * ia], [sx * ib, y1, sz * ib], t * 0.6, IRON, LIT).beam([sx * a, y0, sz * a], [sx * ib, y1, sz * ib], t * 0.35, IRON, LIT).beam([sx * ia, y1, sz * ia], [sx * b, y1, sz * b], t * 0.35, IRON, LIT); }
            }
            // ties and crosses between the legs on each face (above the first platform the faces close up)
            if (y0 >= 35) for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) {
                B.beam([ax * b, y1, az * b], [bx * b, y1, bz * b], t * 0.4, IRON, LIT).beam([ax * a, y0, az * a], [bx * b, y1, bz * b], t * 0.3, IRON, LIT).beam([bx * a, y0, bz * a], [ax * b, y1, az * b], t * 0.3, IRON, LIT);
            }
        }
        // the arches between the feet
        for (const [ux, uz] of [[1, 0], [0, 1]]) for (const s of [-1, 1]) {
            const n = 10, R = 22;
            for (let i = 0; i < n; i++) { const a0 = Math.PI * i / n, a1 = Math.PI * (i + 1) / n, p = (a) => { const u = Math.cos(a) * R, v = 8 + Math.sin(a) * 22; return ux ? [u, v, s * hw(v)] : [s * hw(v), v, u]; }; B.beam(p(a0), p(a1), 1.3, IRON, LIT); }
        }
        // the platforms and the cabin at the top
        B.box(40, 2.4, 40, IRON, 0, 34, 0, LIT).box(42, 1.2, 42, 0x8a7048, 0, 36.4, 0, { mat: M.GLOW });
        B.box(22, 2, 22, IRON, 0, 69, 0, LIT).box(23.4, 1, 23.4, 0x8a7048, 0, 71, 0, { mat: M.GLOW });
        B.box(6.4, 5, 6.4, 0x4a3a28, 0, 146, 0, LIT).box(8, 0.8, 8, 0x8a7048, 0, 151, 0, { mat: M.GLOW }).cyl(1.6, 6, IRON, 0, 151.8, 0, { seg: 8, mat: M.LIT }).cyl(0.3, 9, 0xd0d0d0, 0, 157.8, 0, { seg: 5, mat: M.METAL });
        B.ball(0.9, 0xffffff, 0, 166.6, 0, { mat: M.NEON }).light(0, 167.5, 0, 'beacon');
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.box(7, 3, 7, 0x9a9488, sx * 31, 0, sz * 31, { mat: M.STONE }).col(sx * 31, sz * 31, 3.5, 3.5, 0, 12).light(sx * 24, 1.5, sz * 24, 'flood'); }
        board(B, [{ t: 'PARIS', color: '#ffe8a0', font: 'Georgia, serif' }], 12, 2.6, 0, 39.5, 21.2, 0, {});
    },

    // ------------------------------------------------------------ the Roman palace (a casino floor in its hall)
    palace(B) {
        const W = 66, D = 40, Hh = 15, MARBLE = 0xf2efe6, GOLD = 0xd8b040;
        B.ground(-W / 2 - 16, -D / 2 - 6, W / 2 + 16, D / 2 + 44, 'plaza');
        // the steps and the floor
        for (let i = 0; i < 3; i++) B.box(W + 8 - i * 2.4, 0.22, D + 10 - i * 2.4, 0xe0dccc, 0, i * 0.22 - 0.2, 0, { mat: M.STONE });
        // three walls; the front is open between the columns
        const t = 1.2;
        B.box(W, Hh, t, MARBLE, 0, 0, -D / 2 + t / 2).col(0, -D / 2 + t / 2, W / 2, t / 2, 0, Hh);
        for (const s of [-1, 1]) B.box(t, Hh, D - 6, MARBLE, s * (W / 2 - t / 2), 0, -3).col(s * (W / 2 - t / 2), -3, t / 2, D / 2 - 3, 0, Hh);
        // the columns of the front and the sides of the porch
        const col = (x, z, h = Hh - 1.4, r = 1.0) => { B.box(r * 2.6, 0.7, r * 2.6, MARBLE, x, 0.4, z).cyl(r, h, MARBLE, x, 1.1, z, { seg: 14 }).box(r * 2.8, 0.7, r * 2.8, GOLD, x, h + 1.1, z, { mat: M.GOLD }); B.colc(x, z, r, 0, h); };
        for (let i = 0; i < 10; i++) col(-W / 2 + 3 + i * (W - 6) / 9, D / 2 - 1.5);
        // the entablature, the pediment and the roof
        B.box(W + 3, 2.2, D + 3, MARBLE, 0, Hh, 0).box(W + 3.6, 0.5, D + 3.6, GOLD, 0, Hh + 2.2, 0, { mat: M.GOLD });
        const py = Hh + 2.7, ph = 8, zf = D / 2 + 1.6;
        B.tris([[-W / 2 - 1.5, py, zf], [W / 2 + 1.5, py, zf], [0, py + ph, zf], [W / 2 + 1.5, py, -zf], [-W / 2 - 1.5, py, -zf], [0, py + ph, -zf]], MARBLE, {});
        B.tris([[-W / 2 - 1.5, py, zf], [0, py + ph, zf], [0, py + ph, -zf], [-W / 2 - 1.5, py, zf], [0, py + ph, -zf], [-W / 2 - 1.5, py, -zf], [W / 2 + 1.5, py, zf], [0, py + ph, -zf], [0, py + ph, zf], [W / 2 + 1.5, py, zf], [W / 2 + 1.5, py, -zf], [0, py + ph, -zf]], 0xc8bca0, { two: true });
        B.ball(1.4, GOLD, 0, py + ph + 1, zf - 0.5, { mat: M.GOLD });
        board(B, [{ t: 'CAESARS PALACE', color: '#ffd24a', font: 'Georgia, serif' }], 30, 2.2, 0, Hh + 1.1, D / 2 + 1.7, 0, { bg: '#f2efe6' });
        board(B, [{ t: 'CASINO', color: '#ff4a4a', font: 'Georgia, serif' }], 9, 1.6, 0, py + 2.6, zf + 0.1, 0, {});
        // inside
        casinoFloor(B, -W / 2 + 2, -D / 2 + 2, W / 2 - 2, D / 2 - 4, 0.5);
        for (const s of [-1, 0, 1]) { B.ball(1.2, 0xfff0d0, s * 20, Hh - 2.6, 0, { mat: M.GLOW }).light(s * 20, Hh - 3, 0, 'flood'); }
        // the forecourt: a round fountain, statues on plinths, cypresses
        const fz = D / 2 + 24;
        B.cyl(9, 0.8, 0xe0dccc, 0, 0, fz, { seg: 28, mat: M.STONE }).cyl(2.2, 2.6, MARBLE, 0, 0, fz, { seg: 12 }).cyl(3.4, 0.4, MARBLE, 0, 2.6, fz, { seg: 16 }).ball(0.8, GOLD, 0, 3.6, fz, { mat: M.GOLD });
        B.pool(0, fz, 16, 16, 0.7, true).colc(0, fz, 9, 0, 1).light(0, 4, fz, 'flood');
        for (const s of [-1, 1]) {
            for (let i = 0; i < 3; i++) { const x = s * (16 + i * 7), z = D / 2 + 12 + i * 2; B.box(1.6, 2.2, 1.6, MARBLE, x, 0, z).cyl(0.42, 2.0, 0xe8e4d8, x, 2.2, z, { seg: 8 }).ball(0.42, 0xe8e4d8, x, 4.5, z).box(1.3, 0.34, 0.5, 0xe8e4d8, x, 3.5, z); B.colc(x, z, 1, 0, 4); }
            for (let i = 0; i < 4; i++) B.tree(s * (W / 2 + 8), -D / 2 + 6 + i * 12, TREE.CYPRESS, 1.2);
            B.light(s * 26, 8, D / 2 + 3, 'flood');
        }
    },

    // ------------------------------------------------------------ the lake with the dancing fountains (the jets are index.js's)
    fountains(B) {
        // the lake itself is the map's; a stone rail with lamps on the street side
        for (let i = -6; i <= 6; i++) { B.cyl(0.35, 1.1, 0xe0dccc, i * 22, 0, 0, { seg: 8, mat: M.STONE }); if (i % 2 === 0) B.cyl(0.12, 4, 0x3a3a3a, i * 22, 1.1, 0, { seg: 6, mat: M.METAL }).ball(0.45, 0xfff0d0, i * 22, 5.2, 0, { mat: M.GLOW }).light(i * 22, 5.2, 0, 'lamp', { small: true }); }
        B.box(270, 0.4, 0.5, 0xe0dccc, 0, 0.9, 0, { mat: M.STONE }).col(0, 0, 135, 0.4, 0, 1.2);
    },

    // ------------------------------------------------------------ the volcano in its lagoon
    volcano(B) {
        B.ground(-52, -34, 52, 30, null);
        B.pool(0, 4, 96, 44, 0.25);
        const ROCK = [0x6a5444, 0x7a6048, 0x5a4638, 0x8a6a4c, 0x4a3a30];
        // the cone: rings of rock, each a little off the last
        const rings = [[30, 24, 5], [24, 19, 5], [19, 14, 5], [14, 9.5, 4.5], [9.5, 6, 3.5]]; let y = 0.2;
        rings.forEach(([r0, r1, h], i) => { B.cyl(r0, h, ROCK[i], (hsh(i, 1) - 0.5) * 3, y, -6 + (hsh(i, 2) - 0.5) * 3, { seg: 11, rTop: r1, mat: M.STONE, ry: hsh(i, 3) * 3 }); y += h; });
        // boulders round its foot and smaller peaks
        for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = 27 + hsh(i, 4) * 9; B.ball(2.5 + hsh(i, 5) * 3.5, ROCK[i % 5], Math.cos(a) * r, 0.4, -6 + Math.sin(a) * r * 0.7, { mat: M.STONE, sy: 1.6 + hsh(i, 6) * 2 }); }
        for (const [x, z, r, h] of [[-26, -10, 11, 12], [24, -12, 12, 14], [-14, -22, 9, 9]]) B.cyl(r, h, ROCK[1], x, 0.2, z, { seg: 9, rTop: r * 0.3, mat: M.STONE });
        // the crater's glow, and water falling down the front
        B.cyl(5.4, 0.5, 0xff5a10, 0, y - 0.3, -6, { seg: 12, mat: M.NEON });
        for (const [x, w] of [[-7, 4], [1, 6], [9, 3.5]]) B.box(w, 0.3, 15, 0xc8e8f8, x, 7, 9, { rx: 0.62, mat: M.WATER });
        B.colc(0, -6, 27, 0, 24).light(0, y + 3, -6, 'flood').light(-30, 3, 16, 'flood').light(30, 3, 16, 'flood');
        palms(B, [[-44, 24], [-36, 27], [36, 27], [44, 24], [-48, -4], [48, -4], [-40, -26], [40, -26]], 1.4);
        board(B, [{ t: 'THE MIRAGE', color: '#fff2c8', font: 'Georgia, serif', italic: true }], 16, 2.6, 0, 3.2, 27.5, 0, { bg: '#3a2a1c', border: '#d8b040' });
        B.box(17, 4.6, 0.8, 0x3a2a1c, 0, 0.6, 27).col(0, 27, 8.5, 0.6, 0, 5);
    },

    // ------------------------------------------------------------ the canal with its gondolas, the bridge and the bell tower
    canal(B) {
        B.ground(-70, -30, 70, 26, 'plaza');
        const BRICK = 0xb86a48, WHITE = 0xf0ece0, PINK = 0xe8b8a0;
        // the water: a canal along the front and a basin
        B.pool(0, 8, 120, 12, 0.2).pool(-34, -8, 24, 22, 0.2);
        B.box(124, 0.5, 0.6, WHITE, 0, 0, 14.6, { mat: M.STONE }).box(124, 0.5, 0.6, WHITE, 0, 0, 1.4, { mat: M.STONE });
        B.col(-36, 14.6, 26, 0.5, 0, 1).col(36, 14.6, 26, 0.5, 0, 1);
        // the bell tower
        const tx = 30, tz = -12;
        B.box(9, 62, 9, BRICK, tx, 0, tz).box(10.4, 10, 10.4, WHITE, tx, 62, tz).box(9.6, 6, 9.6, BRICK, tx, 72, tz).cone(6.6, 16, 0x4a8a70, tx, 78, tz, { seg: 4, ry: Math.PI / 4, mat: M.LIT });
        for (const s of [-1, 1]) for (const [ux, uz] of [[1, 0], [0, 1]]) B.box(ux ? 2.2 : 0.3, 6, uz ? 2.2 : 0.3, 0x201810, tx + (ux ? 0 : s * 5.1), 64, tz + (uz ? 0 : s * 5.1), { mat: M.GLOW });
        B.ball(0.9, 0xd8b040, tx, 94.5, tz, { mat: M.GOLD }).col(tx, tz, 4.5, 4.5, 0, 90).light(tx, 68, tz, 'flood');
        // the palace front: an arcade of white arches under a patterned wall
        B.box(64, 18, 12, PINK, -24, 0, -22).col(-24, -22, 32, 6, 0, 18);
        for (let i = 0; i < 14; i++) { const x = -54 + i * 4.6; B.cyl(0.45, 5.4, WHITE, x, 0, -15.4, { seg: 8 }).box(4.6, 1.2, 1, WHITE, x, 5.4, -15.4).box(1.6, 3.2, 0.3, 0xfff0c0, x + 2.3, 8.4, -15.9, { mat: M.GLOW }); }
        B.box(65, 1.2, 13, WHITE, -24, 18, -22); for (let i = 0; i < 22; i++) B.cone(0.6, 1.8, WHITE, -55 + i * 2.95, 19.2, -16.2, { seg: 4 });
        board(B, [{ t: 'THE VENETIAN', color: '#ffd24a', font: 'Georgia, serif' }], 22, 2.4, -24, 14.6, -15.8, 0, {});
        // the bridge over the canal: a single white arch with a covered top
        const bx = -6;
        for (let i = 0; i < 12; i++) { const a0 = Math.PI * i / 12, a1 = Math.PI * (i + 1) / 12; B.beam([bx, 0.4 + Math.sin(a0) * 4.2, 8 - Math.cos(a0) * 9], [bx, 0.4 + Math.sin(a1) * 4.2, 8 - Math.cos(a1) * 9], 0.7, WHITE, { t2: 7, mat: M.STONE }); }
        for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = 8 + (i - 2) * 3.4, y = 0.4 + Math.sin(Math.acos((z - 8) / 9)) * 4.2; B.cyl(0.22, 2.6, WHITE, bx + s * 3.2, y, z, { seg: 6 }); }
        B.box(7.4, 0.5, 15, 0xc86a48, bx, 6.8, 8, { mat: M.LIT });
        // striped mooring poles, lamps
        for (let i = 0; i < 8; i++) { const x = -52 + i * 14; for (let k = 0; k < 5; k++) B.cyl(0.16, 0.8, k % 2 ? 0xf0f0f0 : (i % 2 ? 0x2050b0 : 0xc02020), x, 0.2 + k * 0.8, 2.2, { seg: 6 }); B.ball(0.3, 0xd8b040, x, 4.4, 2.2, { mat: M.GOLD }); if (i % 2) B.light(x, 4.5, 15.4, 'lamp', { small: true }); }
        // the gondolas (index.js moves them)
        if (B.mesh) for (let k = 0; k < 4; k++) {
            const S = B.sub(0, 0.35, 8 + (k % 2 ? 2.6 : -2.6));
            S.box(1.3, 0.5, 8, 0x101014, 0, 0, 0, { mat: M.GLASS }).box(0.9, 0.5, 2.4, 0x101014, 0, 0.35, 4.6, { rx: -0.5, mat: M.GLASS }).box(0.9, 0.5, 2.4, 0x101014, 0, 0.35, -4.6, { rx: 0.5, mat: M.GLASS });
            S.box(0.16, 1.1, 0.5, 0xd0d0d8, 0, 1.0, 5.6, { mat: M.METAL }).box(1.0, 0.3, 1.6, 0x8a1c24, 0, 0.5, 0.4);
            // the gondolier: striped shirt, straw hat, the long oar
            S.box(0.34, 0.8, 0.24, 0x20202a, 0, 0.5, -2.8).box(0.44, 0.6, 0.26, k % 2 ? 0xc02020 : 0x2040a0, 0, 1.3, -2.8).ball(0.16, 0xd8a880, 0, 2.08, -2.8).cyl(0.3, 0.06, 0xe8d8a0, 0, 2.2, -2.8, { seg: 10 });
            S.beam([0.5, 1.7, -2.6], [1.5, -0.3, -5.2], 0.07, 0x8a6a48, { round: true, mat: M.STONE });
            const ph = k / 4, dir = k % 2 ? -1 : 1;
            B.anim((dt, time) => { const u = ((time * 0.012 * dir + ph) % 1 + 1) % 1; S.group.position.x = -56 + 112 * (u < 0.5 ? u * 2 : 2 - u * 2); S.group.rotation.y = (u < 0.5 ? 1 : -1) * dir * Math.PI / 2; S.group.position.y = 0.35 + Math.sin(time * 1.3 + k) * 0.04; });
        }
        palms(B, [[-62, 20], [-40, 20], [20, 20], [44, 20], [62, 20]], 1.2);
    },

    // ------------------------------------------------------------ the small skyline, with a roller coaster round it
    skyline(B) {
        const W = 150, D = 120;
        B.ground(-W / 2 - 22, -D / 2 - 22, W / 2 + 22, D / 2 + 22, 'plaza');
        B.box(W, 11, D, 0xb8a890, 0, 0, 0, { mat: M.STONE }).col(0, 0, W / 2, D / 2, 0, 11).box(W + 1, 0.8, D + 1, 0xd8c8a8, 0, 11, 0);
        for (let i = 0; i < 16; i++) B.box(5.4, 4.2, 0.3, [0xffd060, 0xff6a50, 0x60d0ff, 0xff60c0][i % 4], -W / 2 + 5 + i * 9.3, 3, D / 2 + 0.1, { mat: M.GLOW });
        board(B, [{ t: 'NEW YORK-NEW YORK', color: '#ffe8a0', font: 'Georgia, serif' }], 34, 3, 0, 8.6, D / 2 + 0.3, 0, { bg: '#1c2a4a', border: '#d8b040' });
        const win = (x, z, w, d, y0, y1, c = 0xffe2a0) => { for (let y = y0 + 3; y < y1 - 1; y += 4.5) B.box(w + 0.12, 1.3, d + 0.12, c, x, y, z, { mat: M.LIT }); };
        const T = (x, z, w, d, h, col) => { B.box(w, h, d, col, x, 11, z); win(x, z, w, d, 11, 11 + h); return 11 + h; };
        // a dozen towers of the kinds a big old city has, at about a third of the size
        let y;
        // 1 the stepped stone tower with a mast
        y = T(-10, 6, 26, 24, 62, 0xc8bca8); y = T(-10, 6, 19, 17, 30, 0xc8bca8); y = T(-10, 6, 12, 10, 22, 0xd0c4b0); B.box(6, 10, 6, 0xb8ac98, -10, y, 6).cyl(0.9, 26, 0xd0d0d0, -10, y + 10, 6, { seg: 6, mat: M.METAL }).ball(0.8, 0xff3030, -10, y + 36.4, 6, { mat: M.NEON }).light(-10, y + 37, 6, 'beacon');
        // 2 the tower with a crown of silver arcs and a needle
        y = T(30, -8, 20, 20, 84, 0xb0b4b8); for (let i = 0; i < 5; i++) B.cyl(11 - i * 2, 4.5, 0xd8dce0, 30, y + i * 4.5, -8, { seg: 4, ry: Math.PI / 4, rTop: 9 - i * 2, mat: M.GOLD }); B.cone(1.2, 22, 0xe0e4e8, 30, y + 22.5, -8, { seg: 6, mat: M.METAL });
        // 3 the slab of green glass
        y = T(-46, -22, 30, 14, 96, 0x3a6a5a); B.box(30.6, 2, 14.6, 0x8ad0b0, -46, y, -22, { mat: M.GLOW });
        // 4 the brick tower with a green pyramid roof
        y = T(52, 24, 18, 18, 70, 0x9a5a40); B.cone(13.4, 18, 0x4a8a70, 52, y, 24, { seg: 4, ry: Math.PI / 4, mat: M.LIT });
        // 5 the dark tower with a slanted top
        y = T(-50, 26, 20, 20, 78, 0x2a2c34); B.tris([[-60, y, 36], [-40, y, 36], [-40, y + 16, 16], [-60, y, 36], [-40, y + 16, 16], [-60, y + 16, 16], [-60, y, 16], [-60, y + 16, 16], [-40, y + 16, 16], [-60, y, 16], [-40, y + 16, 16], [-40, y, 16], [-60, y, 36], [-60, y + 16, 16], [-60, y, 16], [-40, y, 36], [-40, y, 16], [-40, y + 16, 16]], 0x3a3e48, { mat: M.GLASS });
        // 6 the white tower with a gold lantern
        y = T(8, -36, 16, 16, 66, 0xe8e4d8); B.box(10, 8, 10, 0xe8e4d8, 8, y, -36).cone(7.6, 10, 0xd8b040, 8, y + 8, -36, { seg: 8, mat: M.GOLD });
        // 7, 8 two plain blocks of flats, 9 the round tower, 10 the twin slabs
        T(-22, -38, 16, 14, 44, 0xb88a68); T(60, -30, 14, 20, 52, 0x8a94a0);
        B.cyl(9, 58, 0xa8b0b8, -68, 11, 0, { seg: 16 }); for (let yy = 15; yy < 66; yy += 4.5) B.cyl(9.1, 1.3, 0xffe2a0, -68, yy, 0, { seg: 16, mat: M.LIT });
        T(24, 34, 9, 14, 60, 0x6a7a8a); T(36, 34, 9, 14, 54, 0x6a7a8a);
        // the harbour statue's place is taken by a fountain basin and fire boats in the forecourt
        B.pool(-30, D / 2 + 11, 40, 12, 0.3).box(42, 0.6, 0.6, 0xb8a890, -30, 0, D / 2 + 17.4, { mat: M.STONE });
        for (const s of [-1, 1]) B.light(s * 50, 14, D / 2 + 4, 'flood').light(s * 76, 14, 0, 'flood');
        // ---- the roller coaster: a red track on white posts, out over the forecourt and back round the towers
        const P = [];
        { const rx = W / 2 + 13, rz = D / 2 + 13, n = 96;
            for (let i = 0; i < n; i++) { const a = i / n * TAU, u = Math.cos(a), v = Math.sin(a), sq = 1 / Math.pow(Math.pow(Math.abs(u), 4) + Math.pow(Math.abs(v), 4), 0.25);
                const yy = 30 + 22 * Math.sin(a * 3 + 0.6) + 14 * Math.sin(a * 5 + 2.1) * 0.5 + (Math.abs(a - 1.4) < 0.5 ? 18 * Math.cos((a - 1.4) * Math.PI) : 0);
                P.push([u * sq * rx, Math.max(13, yy), v * sq * rz]); } }
        for (let i = 0; i < P.length; i++) {
            const a = P[i], b = P[(i + 1) % P.length];
            B.beam(a, b, 0.5, 0xd82020, { round: true, mat: M.LIT, seg: 5 }).beam([a[0], a[1] - 0.9, a[2]], [b[0], b[1] - 0.9, b[2]], 0.7, 0x901818, { round: true, seg: 5 });
            if (i % 4 === 0) { B.cyl(0.35, a[1] - 1.2, 0xf0f0f0, a[0], 0, a[2], { seg: 6, mat: M.METAL }); if (B.static) B.colc(a[0], a[2], 0.5, 0, a[1]); }
        }
        if (B.mesh) {
            const cars = [];
            for (let k = 0; k < 5; k++) { const S = B.sub(0, 0, 0); S.box(1.5, 0.9, 2.6, k === 0 ? 0xffc837 : 0xf0b020, 0, 0.3, 0, { mat: M.LIT }).box(1.3, 0.5, 0.8, 0x202020, 0, 1.0, 0.4); cars.push(S.group); }
            let s = 0; const n = P.length, top = Math.max(...P.map((p) => p[1]));
            B.anim((dt) => {
                // faster the lower it runs
                const i0 = Math.floor(s) % n, v = 3.5 + Math.sqrt(Math.max(0, 2 * 9.8 * (top - P[i0][1]))) * 0.55;
                s = (s + v * dt / 7) % n;
                cars.forEach((g, k) => { const u = ((s - k * 0.45) % n + n) % n, i = Math.floor(u), f = u - i, a = P[i], b = P[(i + 1) % n]; g.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + 0.3, a[2] + (b[2] - a[2]) * f); g.rotation.set(0, Math.atan2(b[0] - a[0], b[2] - a[2]), 0); g.rotation.x = -Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])); g.rotation.order = 'YXZ'; });
            });
        }
    },

    // ------------------------------------------------------------ the tall observation tower
    tower(B) {
        const WHITE = 0xe8e6e0;
        B.ground(-34, -34, 34, 34, 'plaza');
        // three legs that lean in and meet the shaft
        const leg = (a, y) => { const r = y < 90 ? 27 - 20 * Math.sin((y / 90) * Math.PI / 2) : 7; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
        for (let k = 0; k < 3; k++) {
            const a = k / 3 * TAU + 0.5;
            for (let i = 0; i < 12; i++) B.beam(leg(a, i * 7.5), leg(a, (i + 1) * 7.5), 6.2 - i * 0.2, WHITE, { mat: M.PLASTER, t2: 9 - i * 0.3 });
            const f = leg(a, 0); B.col(f[0], f[2], 4.5, 4.5, 0, 30).light(f[0] * 1.3, 2, f[2] * 1.3, 'flood');
        }
        B.cyl(5.2, 250, WHITE, 0, 0, 0, { seg: 12 }).colc(0, 0, 5.2, 0, 250);
        for (const y of [60, 120, 180, 235]) B.cyl(7.6, 2, 0xd8d4c8, 0, y, 0, { seg: 12 });
        // the pod: a bowl, a band of windows, a cap; then the mast
        B.cyl(7, 13, 0xd0ccc0, 0, 250, 0, { seg: 12 });
        B.cyl(9, 13, WHITE, 0, 250, 0, { seg: 24, rTop: 19 });
        B.cyl(19.4, 5, 0x1c2a44, 0, 263, 0, { seg: 24, mat: M.GLASS }).cyl(19.6, 1.2, 0xffe2a0, 0, 264.4, 0, { seg: 24, mat: M.GLOW }).cyl(20.4, 1, WHITE, 0, 268, 0, { seg: 24 });
        B.cyl(18, 6, 0x1c2a44, 0, 269, 0, { seg: 24, mat: M.GLASS }).cyl(18.2, 1, 0xff4040, 0, 271, 0, { seg: 24, mat: M.NEON }).cyl(18.6, 9, WHITE, 0, 275, 0, { seg: 24, rTop: 6 });
        B.cyl(3, 22, WHITE, 0, 284, 0, { seg: 8 }).cyl(1.1, 38, 0xd82020, 0, 306, 0, { seg: 6, mat: M.LIT }).cyl(0.4, 8, 0xf0f0f0, 0, 344, 0, { seg: 5, mat: M.METAL });
        B.ball(1.2, 0xff2020, 0, 352.6, 0, { mat: M.NEON }).light(0, 353.5, 0, 'beacon').light(0, 306, 0, 'beacon').light(0, 266, 20, 'flood').light(0, 266, -20, 'flood');
        board(B, [{ t: 'THE STRAT', color: '#ffffff' }], 14, 2.6, 0, 9, 30, 0, { bg: '#b01818', border: '#ffffff', two: true });
        B.box(15, 12, 1, 0x7a1010, 0, 0, 29.4).col(0, 29.4, 7.5, 0.6, 0, 12);
    },

    // ------------------------------------------------------------ the giant sphere of screens (the picture on it is index.js's)
    sphere(B) {
        const R = 78;
        B.ground(-R - 14, -R - 14, R + 14, R + 14, 'plaza');
        B.cyl(R * 0.82, 9, 0x24262c, 0, 0, 0, { seg: 40, mat: M.METAL }).cyl(R * 0.86, 1.2, 0x40444c, 0, 9, 0, { seg: 40, mat: M.METAL });
        B.colc(0, 0, R * 0.84, 0, 112);
        for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; B.box(0.5, 5.5, 3.4, 0x60d0ff, Math.cos(a) * R * 0.825, 2, Math.sin(a) * R * 0.825, { ry: -a, mat: M.GLOW }); if (i % 5 === 0) B.light(Math.cos(a) * (R + 6), 4, Math.sin(a) * (R + 6), 'flood'); }
        board(B, [{ t: 'SPHERE', color: '#ffffff' }], 16, 3, 0, 5.4, R * 0.83 + 0.4, 0, {});
    },

    // ------------------------------------------------------------ the big observation wheel (index.js turns it)
    wheel(B) {
        const R = 79, hub = 88;
        B.ground(-R - 6, -16, R + 6, 16, 'plaza');
        // the legs: four from the ground to the hub, and a brace
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.beam([sx * 34, 0, sz * 13], [0, hub, sz * 3.4], 2.6, 0xf0f0f0, { round: true, seg: 10 }).colc(sx * 34, sz * 13, 2, 0, 12); }
        B.beam([0, 0, -30], [0, hub, -3.4], 2.2, 0xf0f0f0, { round: true, seg: 10 }).colc(0, -30, 2, 0, 12);
        B.cyl(3.4, 9, 0xd8d8d8, 0, hub, 0, { seg: 16, rx: Math.PI / 2, mat: M.METAL });
        // the boarding hall
        B.box(60, 9, 22, 0x30343c, 0, 0, 2, { mat: M.METAL }).box(61, 0.8, 23, 0x60d0ff, 0, 9, 2, { mat: M.GLOW }).col(0, 2, 30, 11, 0, 9);
        board(B, [{ t: 'HIGH ROLLER', color: '#ffffff' }], 22, 2.6, 0, 6.4, 13.2, 0, { bg: '#16365a' });
        B.light(-40, 10, 14, 'flood').light(40, 10, 14, 'flood');
        if (B.mesh) {
            const S = B.sub(0, hub, 0);
            S.torus(R, 0.9, 0xf4f4f4, 0, 0, 0, { seg: 8, arc: 96 });
            S.torus(R - 0.2, 0.35, 0xffffff, 0, 0, 1.1, { seg: 5, arc: 96, mat: M.NEON }).torus(R - 0.2, 0.35, 0xffffff, 0, 0, -1.1, { seg: 5, arc: 96, mat: M.NEON });
            for (let k = 0; k < 28; k++) {
                const a = k / 28 * TAU, c = Math.cos(a), s = Math.sin(a);
                for (const z of [-3.4, 3.4]) S.beam([0, 0, z], [c * R, s * R, 0], 0.22, 0xe0e0e0, { round: true, seg: 4 });
                S.ball(3.3, 0xa8d8f0, c * (R + 4.4), s * (R + 4.4), 0, { mat: M.GLASS }).torus(3.32, 0.22, 0x60d0ff, c * (R + 4.4), s * (R + 4.4), 0, { seg: 5, arc: 16, rx: Math.PI / 2, mat: M.GLOW });
            }
            B.anim((dt, time) => { S.group.rotation.z = time * 0.021; });
        }
    },

    // ------------------------------------------------------------ the welcome sign
    welcome(B) {
        B.ground(-9, -5, 9, 5, 'grass');
        for (const s of [-1, 1]) B.cyl(0.24, 8.2, 0xf4f4f4, s * 1.9, 0, 0, { seg: 10, mat: M.METAL }).colc(s * 1.9, 0, 0.3, 0, 8);
        // the board: a stretched diamond, white with a blue edge, seen from both sides
        const y = 5.2, w = 4.6, h = 2.1, hex = (k, d) => [[-w * k, y, d], [-w * k * 0.62, y + h * k, d], [w * k * 0.62, y + h * k, d], [w * k, y, d], [w * k * 0.62, y - h * k, d], [-w * k * 0.62, y - h * k, d]];
        const fan = (p) => [p[0], p[1], p[2], p[0], p[2], p[3], p[0], p[3], p[4], p[0], p[4], p[5]];
        B.tris(fan(hex(1.06, 0)), 0x2a5ac8, { two: true, mat: M.LIT }).tris(fan(hex(1, 0.07)), 0xf8f8f4, { mat: M.LIT }).tris(fan(hex(1, -0.07).reverse()), 0xf8f8f4, { mat: M.LIT });
        // yellow bulbs round it, a red star on top
        const e = hex(1.03, 0); for (let i = 0; i < 6; i++) for (let k = 0; k < 7; k++) { const a = e[i], b = e[(i + 1) % 6], t = k / 7; B.ball(0.11, 0xffd040, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0, { mat: M.NEON }); }
        for (let k = 0; k < 4; k++) B.box(0.34, 2.6, 0.12, 0xe02020, 0, 7.3, 0, { rz: k * Math.PI / 4, mat: M.NEON });
        B.ball(0.3, 0xffffff, 0, 8.6, 0, { mat: M.NEON });
        const lines = (a, b, c, d) => [{ t: a, size: 40, color: '#c81818', y: 0.2, font: 'Arial Black, Arial, sans-serif' }, { t: b, size: 34, color: '#2a4ab0', y: 0.4, font: 'Georgia, serif', italic: true }, { t: c, size: 78, color: '#c81818', y: 0.64, font: 'Arial Black, Arial, sans-serif' }, { t: d, size: 34, color: '#2a4ab0', y: 0.88, font: 'Arial Black, Arial, sans-serif' }];
        board(B, lines('W E L C O M E', 'to Fabulous', 'LAS VEGAS', 'NEVADA'), 6.4, 3.2, 0, y, 0.1, 0, { w: 512, h: 256, day: 0.95 });
        board(B, lines('DRIVE', 'Carefully', 'COME BACK', 'SOON'), 6.4, 3.2, 0, y, -0.1, Math.PI, { w: 512, h: 256, day: 0.95 });
        B.light(0, 6, 3, 'flood').light(0, 6, -3, 'flood');
        palms(B, [[-7, 0], [7, 0]], 1.1);
    },

    // ------------------------------------------------------------ a wedding chapel (def.name is over its door)
    chapel(B, def) {
        const WHITE = 0xf6f4ee, ROOF = [0x4a6a9a, 0x9a4a5a, 0x4a8a6a][Math.round(Math.abs(B.site.x)) % 3];
        B.ground(-10, -11, 10, 12, 'grass');
        B.box(9, 4.6, 14, WHITE, 0, 0, -1).col(0, -1, 4.5, 7, 0, 5);
        const y = 4.6, r = 3.6, zf = 6.3, zb = -8.3;
        B.tris([[-5, y, zf], [5, y, zf], [0, y + r, zf], [5, y, zb], [-5, y, zb], [0, y + r, zb]], WHITE, {});
        B.tris([[-5.3, y - 0.2, zf + 0.3], [0, y + r + 0.15, zf + 0.3], [0, y + r + 0.15, zb - 0.3], [-5.3, y - 0.2, zf + 0.3], [0, y + r + 0.15, zb - 0.3], [-5.3, y - 0.2, zb - 0.3], [5.3, y - 0.2, zf + 0.3], [0, y + r + 0.15, zb - 0.3], [0, y + r + 0.15, zf + 0.3], [5.3, y - 0.2, zf + 0.3], [5.3, y - 0.2, zb - 0.3], [0, y + r + 0.15, zb - 0.3]], ROOF, { two: true });
        // the steeple, the door, the windows, a neon heart
        B.box(2.4, 5, 2.4, WHITE, 0, y + r - 1.4, 3.6).box(2.8, 0.4, 2.8, ROOF, 0, y + r + 3.6, 3.6).cone(1.7, 5.4, ROOF, 0, y + r + 4, 3.6, { seg: 4, ry: Math.PI / 4 }).cyl(0.07, 1.4, 0xd8b040, 0, y + r + 9.4, 3.6, { seg: 5, mat: M.GOLD }).box(0.8, 0.1, 0.1, 0xd8b040, 0, y + r + 10.2, 3.6, { mat: M.GOLD });
        B.box(1.8, 2.6, 0.2, 0x6a3a2a, 0, 0, zf - 0.25).box(2.4, 0.3, 1.4, 0xd8d4c8, 0, 0, zf + 0.6, { mat: M.STONE });
        for (const s of [-1, 1]) { B.box(1, 1.8, 0.14, 0xffe8b0, s * 2.9, 1.4, zf - 0.26, { mat: M.GLOW }); for (let i = 0; i < 3; i++) B.box(0.14, 1.8, 1, 0xffe8b0, s * 4.52, 1.4, -5 + i * 4, { mat: M.GLOW }); }
        const hy = y + 1.5, hc = 0xff3a8a;
        B.box(0.9, 0.9, 0.12, hc, 0, hy, zf + 0.12, { rz: Math.PI / 4, mat: M.NEON }).ball(0.34, hc, -0.33, hy + 0.78, zf + 0.12, { mat: M.NEON }).ball(0.34, hc, 0.33, hy + 0.78, zf + 0.12, { mat: M.NEON });
        board(B, [{ t: (def && def.sign) || 'WEDDING CHAPEL', color: '#ff3a8a', font: 'Georgia, serif', italic: true }], 7.4, 1.0, 0, 3.4, zf + 0.14, 0, { bg: '#fffaf2' });
        // a sign on a post by the street, a white fence, a palm
        B.cyl(0.14, 5, 0xf0f0f0, 7, 0, 9, { seg: 6, mat: M.METAL }).box(3.4, 1.8, 0.24, 0xfffaf2, 7, 5, 9, { mat: M.LIT });
        board(B, [{ t: 'WEDDINGS', color: '#c81860' }, { t: 'OPEN 24 HOURS', color: '#2a4ab0', size: 40 }], 3.2, 1.6, 7, 5.9, 9.14, 0, { w: 256, h: 128 });
        board(B, [{ t: 'WEDDINGS', color: '#c81860' }, { t: 'DRIVE-THRU', color: '#2a4ab0', size: 40 }], 3.2, 1.6, 7, 5.9, 8.86, Math.PI, { w: 256, h: 128 });
        for (let i = 0; i < 9; i++) B.box(0.1, 0.9, 0.1, 0xffffff, -9 + i * 1.4, 0, 11);
        B.box(12, 0.1, 0.08, 0xffffff, -3.4, 0.7, 11).light(0, 5, zf + 2, 'lamp', { small: true }).light(7, 6.4, 9.4, 'neon', { col: [1, 0.2, 0.55], r: 6 });
        B.tree(-7.5, 6, TREE.PALM, 1).colc(7, 9, 0.3, 0, 5);
        // a wedding party on the path: the bride in white with a veil and flowers, the groom in black, a guest throwing petals
        const person = (x, z, body, legs, skin, o = {}) => {
            if (o.dress) B.cone(0.42, 1.0, body, x, 0, z, { seg: 10, rTop: 0.16 }); else { B.box(0.16, 0.82, 0.18, legs, x - 0.1, 0, z).box(0.16, 0.82, 0.18, legs, x + 0.1, 0, z); }
            B.box(0.4, 0.6, 0.24, body, x, o.dress ? 0.95 : 0.82, z).ball(0.13, skin, x, o.dress ? 1.72 : 1.6, z).box(0.1, 0.5, 0.1, body, x - 0.26, o.dress ? 1.0 : 0.88, z).box(0.1, 0.5, 0.1, body, x + 0.26, o.dress ? 1.0 : 0.88, z);
            if (o.hair) B.ball(0.145, o.hair, x, (o.dress ? 1.72 : 1.6) + 0.04, z - 0.04, { sy: 0.13 });
            B.colc(x, z, 0.25, 0, 1.8);
        };
        person(-0.45, zf + 3.2, 0xfafaf6, 0xfafaf6, 0xd8a880, { dress: true, hair: 0x2a1a10 }); person(0.45, zf + 3.2, 0x16161a, 0x16161a, 0x8a5a3c, { hair: 0x0c0c0c });
        B.tris([[-0.6, 1.86, zf + 3.1], [-0.3, 1.86, zf + 3.1], [-0.45, 1.0, zf + 2.75]], 0xffffff, { two: true }).ball(0.12, 0xe03060, -0.2, 1.15, zf + 3.42).ball(0.1, 0xf0c040, -0.12, 1.2, zf + 3.4);
        person(2.4, zf + 4.4, 0x3a6ab0, 0xc8b890, 0xe8c4a0, { hair: 0xb08a50 });
        for (let i = 0; i < 14; i++) B.box(0.05, 0.01, 0.05, i % 2 ? 0xff80a0 : 0xffffff, -0.9 + hsh(i, 9) * 2.6, 0.02, zf + 2.4 + hsh(i, 8) * 2.2);
    },

    // ------------------------------------------------------------ a pawn shop
    pawn(B, def) {
        B.ground(-13, -8, 13, 12, 'concrete');
        B.box(20, 4.8, 11, 0xd8b050, 0, 0, -1).col(0, -1, 10, 5.5, 0, 5).box(20.6, 0.5, 11.6, 0x8a2018, 0, 4.8, -1);
        // the windows with bars, the door, a striped awning
        for (const x of [-6.5, 6.5]) { B.box(5, 2.2, 0.16, 0xffe8b0, x, 1, 4.55, { mat: M.GLOW }); for (let i = 0; i < 6; i++) B.box(0.07, 2.2, 0.07, 0x202020, x - 2.2 + i * 0.88, 1, 4.68, { mat: M.METAL }); }
        B.box(1.8, 2.5, 0.16, 0x2a2a30, 0, 0, 4.55, { mat: M.GLASS });
        for (let i = 0; i < 10; i++) B.box(2, 0.12, 1.8, i % 2 ? 0xf4f4f4 : 0xc82018, -9 + i * 2, 3.4, 5.3, { rx: 0.35 });
        // the big letters on the roof, each on its own lit box
        const word = (def && def.word) || 'PAWN';
        for (let i = 0; i < word.length; i++) { const x = (i - (word.length - 1) / 2) * 3.4; B.box(2.9, 3.4, 0.5, 0xc82018, x, 5.6, 3.4, { mat: M.LIT }); board(B, [{ t: word[i], color: '#fff4c0', font: 'Arial Black, Arial, sans-serif' }], 2.7, 3.2, x, 7.3, 3.67, 0, { w: 128, h: 128, night: 1.5 }); for (const s of [-1, 1]) B.beam([x + s, 4.8, 3], [x + s, 5.6, 3.4], 0.1, 0x303030); }
        board(B, [{ t: (def && def.sign) || 'GOLD · GUITARS · LOANS', color: '#1a1a1a' }], 16, 0.9, 0, 4.3, 4.58, 0, { bg: '#ffd040' });
        // an arrow sign on a pole at the kerb, with chaser bulbs
        B.cyl(0.2, 8, 0x3a3a3a, 11, 0, 9, { seg: 8, mat: M.METAL }).box(4.6, 2.2, 0.4, 0x1a3a8a, 11, 6, 9, { mat: M.LIT }).colc(11, 9, 0.3, 0, 8);
        board(B, [{ t: 'CASH FAST', color: '#ffe060' }], 4.2, 1.6, 11, 7.1, 9.22, 0, { w: 256, h: 128 }); board(B, [{ t: 'WE BUY GOLD', color: '#ffe060' }], 4.2, 1.6, 11, 7.1, 8.78, Math.PI, { w: 256, h: 128 });
        B.tris([[8.4, 5.2, 9], [8.4, 4.2, 9], [7, 4.7, 9]], 0xffd040, { two: true, mat: M.NEON }).box(3, 0.5, 0.3, 0xffd040, 10, 4.45, 9, { mat: M.NEON });
        for (let i = 0; i < 12; i++) B.ball(0.1, 0xfff0a0, 8.8 + i * 0.4, 8.3, 9.22, { mat: M.NEON });
        B.light(0, 6, 6, 'lamp').light(11, 7, 9.5, 'neon', { col: [1, 0.8, 0.2], r: 7 });
    },
};
