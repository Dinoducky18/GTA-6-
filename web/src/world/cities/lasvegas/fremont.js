// Las Vegas (round 23): Fremont Street, the old downtown's pedestrian street under its long curved canopy of screens.
//
// Downtown lies north of the map's area, so the street is the game's own, laid by rule in the belt north of the
// tall tower: the open, level ground nearest the real place (data/cities/lasvegas.js hook `lv_fremont`, at the real
// street's position) where a street 440 m long and its two rows of casino fronts fit with no road of the belt
// crossing them. It runs east-west, as the real one does. Closed to cars: no road reaches it, bollards stand across
// both ends and the alleys, and the fronts are solid.
//
// In its own frame (x east along the street, z south across it, y up from the ground at its middle):
//   the street    x -220 .. 220, z -12 .. 12, paved; the canopy over it (world/cities/lasvegas/fremont_rt.js draws the
//                 picture and lights the street at night; its columns and arches are here)
//   the fronts    old-style casino fronts both sides, 26 to 34 m deep, each with a marquee of bulbs, a tall blade
//                 sign and its name lit in neon (original names); "LUCKY SEVEN" in the middle of the south side is open:
//                 a casino floor inside with slots, roulette and blackjack (defs.js casinoFloor; casino.js plays them)
//   the zip line  a launch tower at the east end, the line under the canopy to a landing deck at the west end
//                 (fremont_rt.js: the ride)
// The description runs twice (kit.js): for the world's static content (collision, lights, the plot, the pads, the
// casino's spots) and for the meshes (one merged mesh in the game's hinted material). The layout it reads is worked
// out once, in the static pass (fremontLayout), and kept on the site.
import { M, board } from './kit.js';
import { casinoFloor } from './defs.js';
import { ROAD_BY_ID } from '../../plan.js';

export const FREMONT = { HL: 220, HW: 12 };
// the casino fronts, west to east, each side: [width, depth, height, name, colour of its neon]
const NORTH = [[46, 30, 18, 'DESERT STAR', 0xffd23a], [8], [56, 32, 30, 'COPPER CROWN', 0xff7a2a], [40, 28, 14, 'HIGH CARD', 0x3ac8ff], [10], [64, 34, 26, 'GOLD RUSH', 0xffc040], [44, 28, 16, 'NEON PALMS', 0x3aff8a], [8], [52, 30, 22, 'MIDNIGHT ROSE', 0xff3a8a], [68, 32, 34, 'JACKPOT JUNCTION', 0xff3a3a]];
const SOUTH = [[54, 30, 20, 'THE WILD DEUCE', 0x9a5aff], [36, 26, 12, 'RED ACE', 0xff3030], [8], [44, 30, 16, 'BLUE MESA', 0x3a8aff], [72, 36, 24, 'LUCKY SEVEN', 0xffe040, 'casino'], [10], [48, 30, 18, 'SILVER MOON', 0xd8e8ff], [38, 28, 14, 'GOLDEN GULCH', 0xffb020], [8], [58, 32, 28, 'STARLIGHT ROYALE', 0x40e0ff]];
export const FREMONT_NAMES = [...NORTH, ...SOUTH].filter((b) => b[3]).map((b) => b[3]);
const hsh = (i, k = 0) => { let h = (Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

// Where the street goes: the level open ground nearest (x, z) with no road over the street and its fronts (and a
// margin round them). Returns { x, z } or null. Looked for nearest first, on a 20 m grid; at most a few thousand tries.
export function fremontSite(G, x, z, W) {
    const plan = G.plan, R = ROAD_BY_ID, HL = FREMONT.HL + 16, HW = FREMONT.HW + 38;
    const fits = (cx, cz) => {
        let lo = 1e9, hi = -1e9;
        for (let dz = -HW; dz <= HW; dz += 16) for (let dx = -HL; dx <= HL; dx += 16) {
            const px = cx + dx, pz = cz + dz, nr = plan.nearestRoad(px, pz, 40);
            if (nr) { const c = R ? R[nr.edge.cls] : null, need = c ? c.width / 2 + c.walk + 3 : 14; if (nr.dist < need) return false; }
            const h = G.H(px, pz); if (h < 1.5) return false;
            lo = Math.min(lo, h); hi = Math.max(hi, h);
            if (hi - lo > 6.5) return false;
        }
        return true;
    };
    const tx = Math.max(W.x0 + 600, Math.min(W.x1 - 600, x)), tz = Math.max(W.z0 + 300, Math.min(W.z1 - 300, z));
    const cand = [];
    for (let cz = W.z0 + 300; cz <= W.z1 - 300; cz += 20) for (let cx = W.x0 + 400; cx <= W.x1 - 400; cx += 20) { const d = Math.hypot(cx - tx, cz - tz); if (d < 4000) cand.push(d, cx, cz); }
    const idx = []; for (let i = 0; i < cand.length; i += 3) idx.push(i);
    idx.sort((a, b) => cand[a] - cand[b]);
    for (let k = 0; k < Math.min(idx.length, 6000); k++) { const i = idx[k]; if (fits(cand[i + 1], cand[i + 2])) return { x: cand[i + 1], z: cand[i + 2] }; }
    return null;
}

// The layout in the street's own frame (static pass only: it needs the ground). Kept as site.layout for the mesh pass,
// the runtime and the tests.
export function fremontLayout(G, site) {
    const H = (lx, lz) => G.H(site.x + lx, site.z + lz) - site.y;
    const { HL, HW } = FREMONT;
    const L = { HL, HW, fronts: [], gaps: [], views: {}, names: FREMONT_NAMES };
    // the street's ground: highest and lowest along it
    let top = -1e9, low = 1e9;
    for (let x = -HL; x <= HL; x += 10) for (const z of [-HW, 0, HW]) { const h = H(x, z); top = Math.max(top, h); low = Math.min(low, h); }
    L.top = top; L.low = low;
    // the canopy: springing 22 m over the highest ground of the street, its crown 5 m higher, 28 m wide (over the
    // fronts' first metre each side)
    L.canopy = { y0: top + 22, y1: top + 27, w: 2 * HW + 4, x0: -HL - 6, x1: HL + 6 };
    for (const [side, list] of [[-1, NORTH], [1, SOUTH]]) {
        const total = list.reduce((a, b) => a + b[0], 0);
        let x = -total / 2;
        list.forEach((b, i) => {
            const [w, d, h, name, col, kind] = b;
            const x0 = x, x1 = x + w; x = x1;
            if (!name) { L.gaps.push({ x0, x1, side }); return; }
            const zIn = side * HW, zOut = side * (HW + d);
            let g = 1e9; for (const px of [x0, x1, (x0 + x1) / 2]) for (const pz of [zIn, zOut]) g = Math.min(g, H(px, pz));
            L.fronts.push({ x0, x1, w, d, h, side, z0: Math.min(zIn, zOut), z1: Math.max(zIn, zOut), g, name, col, kind: kind || 'front', i });
        });
    }
    // the zip line: from the launch tower's deck at the east end down under the canopy's crown to the landing at the west
    L.zip = { x0: HL + 10, x1: -HL + 12, y0: top + 23.6, y1: low + 6.8, z: 0, tower: { x: HL + 12, z: 0, top: top + 24 }, land: { x: -HL + 8, z: 0, y: low + 6.2 } };
    // bollards across both ends and the alleys
    L.bollards = [];
    for (const ex of [-HL - 2, HL + 2]) for (let z = -HW + 1; z <= HW - 1; z += 2.4) if (!(ex > 0 && Math.abs(z) < 4.5)) L.bollards.push([ex, z]);
    for (const gp of L.gaps) for (let x = gp.x0 + 1.2; x <= gp.x1 - 1.2; x += 2.2) L.bollards.push([x, gp.side * (HW + 4)]);
    for (const b of L.bollards) b.push(H(b[0], b[1]));
    L.benches = [];
    for (let x = -HL + 20; x < HL - 10; x += 40) for (const s of [-1, 1]) L.benches.push({ x, z: s * (HW - 3), g: H(x, s * (HW - 3)) });
    const C = L.fronts.find((f) => f.kind === 'casino');
    L.casino = C ? { x: (C.x0 + C.x1) / 2, z: (C.z0 + C.z1) / 2, x0: C.x0, x1: C.x1, z0: C.z0, z1: C.z1, door: { x: (C.x0 + C.x1) / 2, z: C.side * HW }, name: C.name } : null;
    const V = L.views;
    V.centre = { x: 0, z: 0 }; V.air = { x: 260, z: 340, y: top + 170 }; V.street = { x: -190, z: 2, y: top + 1.7 }; V.far = { x: 120, z: 0 };
    V.canopyAhead = { x: -120, z: 0, y: top + 22 }; V.zipMid = { x: 0, z: 0, y: top + 16 }; V.zipView = { x: -60, z: 10, y: top + 4 };
    V.casino = C ? { x: (C.x0 + C.x1) / 2, z: C.side * (HW + 14), y: C.g + 1.5 } : V.centre; V.casinoView = C ? { x: (C.x0 + C.x1) / 2 + 5, z: C.side * (HW + 3), y: C.g + 1.7 } : V.centre;
    // (the views in the world, for the pictures and the tests: views.<name> = { x, z, y } there)
    for (const k of Object.keys(V)) { const v = V[k]; V[k] = { x: site.x + v.x, z: site.z + v.z, y: v.y === undefined ? undefined : site.y + v.y }; }
    return L;
}

// ---------------------------------------------------------------- the description (both passes)
export function fremontStreet(B) {
    const L = B.site.layout;
    if (!L) return;
    const { HL, HW } = L;
    const DARK = 0x2a2a30, STEEL = 0x8a9098, PAVE = 0x8a8478;
    // the plot (nothing rule-placed on it; the pads are laid by index.js in the static pass)
    B.ground(-HL - 30, -HW - 44, HL + 30, HW + 44, null);
    // ---- the casino fronts
    for (const f of L.fronts) {
        const cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2, face = f.side < 0 ? f.z1 : f.z0, out = -f.side;       // (the face looks into the street)
        const yb = f.g - 1.2, hh = f.h + (0 - yb) + f.g;
        const base = [0x6a4a3a, 0x3a3a48, 0x5a2a2a, 0x2a3a4a, 0x4a3a2a, 0x3a2a4a][f.i % 6];
        if (f.kind === 'casino') {
            // the open casino: walls round a floor, a doorway 12 m wide in the middle of its face, a ceiling at 8 m
            const t = 1.2, dw = 6, x0 = f.x0, x1 = f.x1, zf = face, zb = f.side < 0 ? f.z0 : f.z1, zm = (zf + zb) / 2, D = Math.abs(zb - zf);
            const wallY = f.g - 1, wallH = f.h - f.g + 1 + f.g;
            B.box(t, wallH, D, base, x0 + t / 2, wallY, zm).box(t, wallH, D, base, x1 - t / 2, wallY, zm).box(x1 - x0, wallH, t, base, cx, wallY, zb - f.side * t / 2 * -1);
            for (const s of [-1, 1]) { const a = s < 0 ? x0 : cx + dw, b = s < 0 ? cx - dw : x1; B.box(b - a, wallH, t, base, (a + b) / 2, wallY, zf + f.side * t / 2); B.col((a + b) / 2, zf + f.side * t / 2, (b - a) / 2, t / 2, wallY, f.g + f.h); }
            B.box(dw * 2, f.h - 7.5, t, base, cx, f.g + 7.5, zf + f.side * t / 2);       // (over the doorway)
            B.col(x0 + t / 2, zm, t / 2, D / 2, wallY, f.g + f.h).col(x1 - t / 2, zm, t / 2, D / 2, wallY, f.g + f.h).col(cx, zb - f.side * t / 2, (x1 - x0) / 2, t / 2, wallY, f.g + f.h);
            B.box(x1 - x0 - 0.4, 0.4, D - 0.4, 0x2a2228, cx, f.g + 8, zm).box(x1 - x0, 0.6, D, base, cx, f.g + f.h - 0.6, zm);       // the ceiling and the roof
            // the floor inside: slot machines, roulette, blackjack (casino.js makes them playable)
            // (two halves either side of an aisle from the doorway to the back: the banks of machines do not stand in the door)
            const fz0 = Math.min(zf, zb) + 2.0, fz1 = Math.max(zf, zb) - 2.0;
            casinoFloor(B, x0 + 2, fz0, cx - dw - 1.5, fz1, f.g + 0.1);
            casinoFloor(B, cx + dw + 1.5, fz0, x1 - 2, fz1, f.g + 0.1);
            B.box(x1 - x0 - 2, 0.06, D - 2, 0x2a2420, cx, f.g + 0.02, zm, { mat: M.STONE });
            // lights inside, over the floor
            for (const lx of [-0.3, 0, 0.3]) B.light(cx + lx * (x1 - x0), f.g + 7.6, zm, 'lamp', { small: true });
        } else {
            B.box(f.w - 0.4, hh, f.d, base, cx, yb, cz, { mat: M.PLASTER });
            B.col(cx, cz, f.w / 2 - 0.2, f.d / 2, yb, f.g + f.h);
            // the ground floor's glass and doors under the marquee
            B.box(f.w - 3, 3.4, 0.2, 0x1a2a3a, cx, f.g, face + out * 0.12, { mat: M.GLASS });
            B.box(f.w * 0.3, 3.0, 0.24, 0xb89a60, cx, f.g, face + out * 0.18, { mat: M.LIT });
            // windows above: bands of lit glass
            for (let y = f.g + 8; y < f.g + f.h - 3; y += 4) B.box(f.w - 4, 1.6, 0.16, [0x6a5a3a, 0x3a5a7a, 0x6a3a5a][f.i % 3], cx, y, face + out * 0.1, { mat: M.DIM });
        }
        // the marquee: a deep band over the doors, edged with bulbs
        const my = f.g + 4.2, mw = Math.min(f.w - 4, 40);
        B.box(mw, 2.4, 2.6, 0x1c1c22, cx, my, face + out * 1.3, { mat: M.METAL });
        B.box(mw - 0.6, 1.6, 0.12, 0x120a14, cx, my + 0.4, face + out * 2.62, { mat: M.METAL }).box(mw - 0.6, 0.14, 0.14, f.col, cx, my + 1.22, face + out * 2.66, { mat: M.NEON }).box(mw - 0.6, 0.14, 0.14, f.col, cx, my + 0.42, face + out * 2.66, { mat: M.NEON });
        for (let k = 0; k <= Math.floor(mw / 1.2); k++) { const x = cx - mw / 2 + k * 1.2; B.box(0.22, 0.22, 0.22, 0xfff4c8, x, my - 0.08, face + out * 2.62, { mat: M.NEON }).box(0.22, 0.22, 0.22, 0xfff4c8, x, my + 2.34, face + out * 2.62, { mat: M.NEON }); }
        // the name on the marquee, lit (a lettered board: drawn by the mesh pass)
        board(B, [{ t: f.name, color: hex(f.col), font: 'Georgia, serif', stroke: '#1a0a00', strokeW: 6 }], Math.min(mw - 1, f.name.length * 1.6 + 4), 1.3, cx, my + 1.25, face + out * 2.72, out > 0 ? 0 : Math.PI, { night: 1.6 });
        // the blade sign: a tall vertical sign on the corner, its letters stacked, standing out from the face
        const bx = f.x0 + 3.5, bh = Math.min(f.h - 4, 4 + f.name.replace(/[^A-Z]/g, '').length * 1.25), by = f.g + 7;
        B.box(0.7, bh, 3.2, 0x16161c, bx, by, face + out * 2.4, { mat: M.METAL }).box(0.8, bh - 0.4, 0.14, f.col, bx, by + 0.2, face + out * 4.0, { mat: M.LIT });
        for (const s of [-1, 1]) B.box(0.12, bh - 0.6, 2.6, f.col, bx + s * 0.42, by + 0.3, face + out * 2.4, { mat: M.NEON });
        const letters = f.name.replace(/[^A-Z]/g, '').slice(0, 12);
        for (let k = 0; k < letters.length; k++) board(B, [{ t: letters[k], color: '#fff6e0', font: 'Georgia, serif' }], 1.1, 1.1, bx + 0.43 * (1), by + bh - 1.2 - k * 1.25, face + out * 2.4, Math.PI / 2, { w: 64, h: 64, two: true, night: 1.7 });
        // the sign's light on the street (render/citynight.js: a big neon sign lights the street in its colour)
        const c = [((f.col >> 16) & 255) / 255, ((f.col >> 8) & 255) / 255, (f.col & 255) / 255];
        B.light(cx, my + 1, face + out * 3.2, 'neon', { col: c, r: f.i % 3 === 0 ? 9 : 6 });
        // a roof sign on the tall ones
        if (f.h >= 24) { B.box(f.w * 0.6, 4.2, 0.6, 0x16161c, cx, f.g + f.h, cz, { mat: M.METAL }).box(f.w * 0.6 - 0.6, 0.2, 0.2, f.col, cx, f.g + f.h + 0.2, cz + out * 0.4, { mat: M.NEON }).box(f.w * 0.6 - 0.6, 0.2, 0.2, f.col, cx, f.g + f.h + 3.9, cz + out * 0.4, { mat: M.NEON }); board(B, [{ t: f.name, color: '#fff8e8', font: 'Georgia, serif' }], f.w * 0.55, 3.0, cx, f.g + f.h + 2.1, cz + out * 0.5, out > 0 ? 0 : Math.PI, { night: 1.8 }); }
    }
    // ---- the canopy's frame: columns along both sides and an arch every 36 m (the screen itself: fremont_rt.js)
    const Cn = L.canopy;
    for (let x = -HL; x <= HL + 0.1; x += 36) {
        for (const s of [-1, 1]) { B.cyl(0.55, Cn.y0 + 1.2 - L.low, STEEL, x, L.low - 1, s * (HW + 1.4), { seg: 10, mat: M.METAL }); B.colc(x, s * (HW + 1.4), 0.6, L.low - 1, Cn.y0); }
        // the arch over the street: five straight pieces from springing to crown
        let px = -1, py = Cn.y0;
        for (let k = 1; k <= 5; k++) { const t = k / 5, z = -Cn.w / 2 + t * Cn.w, y = Cn.y0 + (Cn.y1 - Cn.y0) * Math.sin(t * Math.PI) + 0.4, z0 = -Cn.w / 2 + (k - 1) / 5 * Cn.w; B.beam([x, k === 1 ? Cn.y0 + 0.4 : py, z0], [x, y, z], 0.5, 0x3a3e46); py = y; void px; }
    }
    // the canopy's long edge beams
    for (const s of [-1, 1]) B.box(Cn.x1 - Cn.x0, 0.8, 0.8, 0x3a3e46, 0, Cn.y0, s * Cn.w / 2);
    // ---- the zip line: the launch tower at the east end (its stairs, its deck), the landing deck at the west end
    const Z = L.zip, T = Z.tower;
    B.box(9, T.top - L.low + 1, 9, 0x2a2e36, T.x, L.low - 1, T.z, { mat: M.METAL }).col(T.x, T.z, 4.5, 4.5, L.low - 1, T.top);
    B.box(12, 0.6, 12, 0x3a3e46, T.x, T.top, T.z).box(12, 1.2, 0.2, 0xffc837, T.x, T.top + 0.6, T.z - 6, { mat: M.LIT }).box(12, 1.2, 0.2, 0xffc837, T.x, T.top + 0.6, T.z + 6, { mat: M.LIT });
    B.box(6, 6, 0.3, 0xff3a3a, T.x - 4.6, T.top - 8, T.z, { mat: M.NEON, ry: Math.PI / 2 });
    board(B, [{ t: 'SKYLINE', color: '#ffe040', font: 'Georgia, serif' }, { t: 'ZIP LINE', color: '#ffffff' }], 5.6, 5.4, T.x - 4.8, T.top - 5, T.z, -Math.PI / 2, { night: 1.6 });
    B.light(T.x - 6, 3, T.z, 'flood');
    const LD = Z.land;
    B.box(10, 0.5, 8, 0x3a3e46, LD.x, LD.y - 0.5, LD.z);
    for (const [dx, dz] of [[-4.5, -3.5], [4.5, -3.5], [-4.5, 3.5], [4.5, 3.5]]) B.cyl(0.3, LD.y - 0.5 - L.low + 1, STEEL, LD.x + dx, L.low - 1, LD.z + dz, { seg: 8, mat: M.METAL }).colc(LD.x + dx, LD.z + dz, 0.35, L.low - 1, LD.y);
    // the line itself: a cable from the tower's arm to the landing (a thin beam, with a slight sag in three pieces)
    const zy = (t) => Z.y0 + (Z.y1 - Z.y0) * t - 1.8 * Math.sin(t * Math.PI);
    for (let k = 0; k < 6; k++) { const t0 = k / 6, t1 = (k + 1) / 6; B.beam([Z.x0 + (Z.x1 - Z.x0) * t0, zy(t0) + 1.2, Z.z], [Z.x0 + (Z.x1 - Z.x0) * t1, zy(t1) + 1.2, Z.z], 0.06, 0x18181c, { round: true }); }
    // ---- the street: benches and lamps, palms in planters at the ends, bollards
    for (const b of L.benches) B.box(2.2, 0.5, 0.6, 0x5a3a2a, b.x, b.g - 0.05, b.z).col(b.x, b.z, 1.1, 0.3, b.g - 0.5, b.g + 0.6);
    for (const [x, z, g] of L.bollards) B.cyl(0.18, 1.1, 0xc8c8c0, x, g - 0.1, z, { seg: 8, mat: M.METAL }).colc(x, z, 0.22, g - 1, g + 1.2);
    for (const ex of [-HL - 14, HL + 24]) for (const s of [-1, 1]) B.tree(ex, s * 9, 2, 1.3);
    void DARK; void PAVE; void hsh;
}
