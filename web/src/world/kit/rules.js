// Where the building kit's pieces go: worked out from a building's own record (style,
// seed, flags, size, the face its door is on) by the same rules and the same hash as the
// facade shader (world/pbr/facade.js), so a sill is under the window the shader paints, an
// air-conditioning unit hangs where the shader paints one, a fire escape runs down the
// wall where the shader draws its landings, the canopy is over the painted door. Plain
// data in, plain data out: node can run it (test/districts.mjs).
//
// A placement: { p: piece, x, y, z, yaw, sx, sy, sz, tint: [r, g, b] | null, w: mitre width | 0, near: true when only worth it close by }
// Kit space (pieces.js): x along the wall, y up, z out; yaw turns the piece's +z to the face's outward normal.

import { FAC, FAC_INFO, SHOP_H } from '../styles.js';
import { hh1, seedKey, FACE_N, FACE_T } from '../interiors/layout.js';
import { P } from './names.js';

const fract = (v) => v - Math.floor(v);
const NEAR = { near: true };
const f32 = Math.fround;
// fract(seed * k) as the shader computes it (32-bit floats)
const fs = (seed, k) => { const v = f32(f32(seed) * f32(k)); return v - Math.floor(v); };
const YAW = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];        // a face's outward normal as a turn of the piece's +z

const HOME = new Set([FAC.HOUSE, FAC.WOOD, FAC.RANCH, FAC.HOUSE_BRICK]);
const CORNICE = new Set([FAC.BRICK_RED, FAC.BRICK_BROWN, FAC.STUCCO, FAC.HOTEL]);
const PARAPET = new Set([FAC.MODERN, FAC.CONCRETE, FAC.DECO, FAC.STRIP_MALL, FAC.PETROL]);
const FIRE_ESCAPE = new Set([FAC.BRICK_RED, FAC.BRICK_BROWN]);
const GLASS_BAL = new Set([FAC.MODERN, FAC.OFFICE]);
const SOLID_BAL = new Set([FAC.DECO, FAC.HOTEL, FAC.STUCCO]);

// the colours the shader gives a building's frames (white, dark, brown, cream by building), linear
const FRAMES = [null, [0.11, 0.12, 0.13], [0.3, 0.2, 0.13], [0.88, 0.84, 0.72]];
const lin = (hex) => { const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => v / 255); return c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); };

// What the kit needs of a style: the facade's numbers (pbr/facade.js styleTable: type, win, flags, frame), or a default.
export function styleOf(ST, st) {
    const s = ST && ST[st];
    const inf = FAC_INFO[st] || FAC_INFO[FAC.CONCRETE];
    if (!s) return { type: 0, win: [0.8, 0.85, 0.85, 0.06], flags: 0, frame: [0.85, 0.85, 0.85], bayW: inf.bayW, floorH: inf.floorH };
    return { type: s.type, win: s.win || [1, 1, 0.8, 0.05], flags: s.flags || 0, frame: typeof s.frame === 'number' ? lin(s.frame) : s.frame, bayW: inf.bayW, floorH: inf.floorH };
}

// The building's frame colour (facade.js: fk = fract(seed * 47.3)).
function frameColour(seed, s) {
    const fk = fs(seed, 47.3);
    return fk < 0.42 ? s.frame : fk < 0.62 ? FRAMES[1] : fk < 0.8 ? FRAMES[2] : FRAMES[3];
}

// The shop's trim colour (facade.js shop front: by the bay's hash), linear.
function shopTrim(h) {
    let c = h < 0.25 ? [0.03, 0.08, 0.2] : h < 0.5 ? [0.3, 0.03, 0.03] : h < 0.75 ? [0.05, 0.16, 0.08] : [0.02, 0.02, 0.02];
    if (fract(h * 17) > 0.8) c = [0.7, 0.66, 0.58];
    return c;
}

// A point on a face: a along the face (as the shader's x), out metres from the wall; y is up from the building's foot.
function put(out, b, f, a, y, z, p, sx, sy, sz, tint, extra) {
    const Wf = f === 0 || f === 2 ? b.w : b.d, half = f === 0 || f === 2 ? b.d / 2 : b.w / 2;
    const n = FACE_N[f], t = FACE_T[f];
    const o = { p, x: b.x + n[0] * (half + z) + t[0] * (a - Wf / 2), y: b.y0 + b.bury + y, z: b.z + n[1] * (half + z) + t[1] * (a - Wf / 2), yaw: YAW[f], sx, sy, sz, tint: tint || null, w: 0, near: false };
    if (extra) Object.assign(o, extra);
    out.push(o);
    return o;
}

// The kit of one building box. b: the record { x, z, w, d, y0, h, bury, style, flags, seed }; front: the face of its door
// (0 to 3, interiors/layout.js frontFace); ST: the facade's style table; opts: { windows: the facade is the photographic one
// (window-tied pieces only then), skipTop: a cornice record already stands on it, height: the storeys still standing (metres
// above the foot; a damaged building) }.
export function buildingKit(b, front, ST, opts, out = []) {
    const st = b.style;
    const Hh0 = b.h - b.bury;
    const Hh = opts.height != null ? Math.min(Hh0, opts.height) : Hh0;
    if (Hh < 2.5 || b.w < 2 || b.d < 2) return out;
    const s = styleOf(ST, st);
    const seed = b.seed, shop = (b.flags & 1) === 1, home = HOME.has(st);
    const lintel = (s.flags & 1) === 1;
    const bSeed = fs(seed, 91.7);
    const key = seedKey(seed);
    const frame = frameColour(seed, s);
    const windows = !!opts.windows;
    const whole = Hh >= Hh0 - 0.01;
    // window pieces only on the lower storeys (seen from the street); higher up the painted ones do
    const maxY = opts.maxY ?? 26;
    // ---- the roof line: a cornice on the old styles, a parapet with a coping on the flat modern ones
    if (whole && !opts.skipTop && Hh >= 5) {
        const piece = CORNICE.has(st) || (st === FAC.OFFICE && bSeed > 0.5) ? P.cornice : PARAPET.has(st) || st === FAC.OFFICE ? P.coping : -1;
        if (piece >= 0) {
            const y = piece === P.cornice ? Hh - 0.75 : Hh;
            const tint = piece === P.cornice ? (lintel || st === FAC.BRICK_RED ? [0.78, 0.74, 0.66] : [1.0, 0.98, 0.94]) : [0.95, 0.93, 0.9];
            for (let f = 0; f < 4; f++) {
                const W = f === 0 || f === 2 ? b.w : b.d;
                const o = put(out, b, f, W / 2, y, 0, piece, 1, 1, 1, tint);
                o.w = W;
            }
        }
    }
    // the sheds and hangars: a gantry over the hangar's sliding doors
    if (s.type === 3) {
        for (let f = 0; f < 4; f++) {
            const W = f === 0 || f === 2 ? b.w : b.d;
            if (W < 12) continue;
            put(out, b, f, W / 2, Hh0 * 0.72, 0, P.hangarGantry, W * 0.86, 1, 1, null, { near: true });
        }
        return out;
    }
    if (st === FAC.BARN && windows) {
        // the barn's big doors with their frames and braces, where the shader paints them
        for (let f = 0; f < 4; f++) {
            const W = f === 0 || f === 2 ? b.w : b.d;
            const nb = Math.max(1, Math.floor(W / 6 + 0.5)), cw = W / nb;
            for (let i = 0; i < nb; i++) {
                const h = hh1(i, 3, key + f * 17);
                if (h < 0.55 && Hh > 3.6) put(out, b, f, (i + 0.5) * cw, 0, 0, P.barnDoor, 1, 1, 1, null, { near: true });
            }
        }
        return out;
    }
    if (!windows) return out;
    // ---- shop fronts: the frame of the sign board, pilasters, stall risers, a blade sign now and then
    if (shop && Hh >= 4.6) {
        for (let f = 0; f < 4; f++) {
            const W = f === 0 || f === 2 ? b.w : b.d;
            const nS = Math.max(1, Math.floor(W / 9 + 0.5)), bw = W / nS;
            for (let i = 0; i < nS; i++) {
                const h = hh1(i, -7, key + f * 17);
                const trim = shopTrim(h);
                const a0 = i * bw;
                put(out, b, f, a0 + bw / 2, 3.45, 0, P.fascia, bw - 0.56, 1.15, 1, trim);
                put(out, b, f, Math.max(0.2, Math.min(W - 0.2, a0)), 0, 0, P.pilaster, 1, 1, 1, trim, { near: true });
                put(out, b, f, a0 + bw / 2, 0, 0, P.riser, bw - 0.56, 1, 1, null, NEAR);
                if (fract(h * 7.7) > 0.62 && Hh > 6) put(out, b, f, Math.max(0.5, a0 + 0.14), SHOP_H + 0.35, 0, P.signbox, 1, 1, 1, [0.25 + 0.75 * fract(h * 3.1), 0.25 + 0.75 * fract(h * 5.7), 0.25 + 0.75 * fract(h * 9.3)], NEAR);
            }
            put(out, b, f, W - 0.2, 0, 0, P.pilaster, 1, 1, 1, shopTrim(hh1(nS - 1, -7, key + f * 17)), { near: true });
        }
    }
    // ---- windows in a wall (type 0) and factory windows (4)
    if (!(s.type === 0 || s.type === 4) || !(s.win[0] > 0.01)) return out;
    const y0 = shop ? SHOP_H : 0;
    const hgt = Math.max(Hh0 - y0, 0.5);
    const bottom = s.win[2];
    for (let f = 0; f < 4; f++) {
        const W = f === 0 || f === 2 ? b.w : b.d;
        if (W < 1) continue;
        const nb = Math.max(1, Math.floor(W / s.bayW + 0.5)), nf = Math.max(1, Math.floor(hgt / s.floorH + 0.5));
        const csx = W / nb, csy = hgt / nf;
        const hw = Math.min(s.win[0], csx * 0.5 - 0.3), hh = Math.min(s.win[1], (csy - bottom - 0.35) * 0.5);
        if (hw < 0.15 || hh < 0.2) continue;
        const faceKey = key + f * 17;
        const doorI = Math.floor((nb - 1) * 0.5);
        const balc = !lintel && s.type === 0 && !home && hw > 0.6 && fs(seed, 83.1) > 0.55;
        const balPiece = GLASS_BAL.has(st) ? P.balconyGlass : SOLID_BAL.has(st) ? P.balconySolid : P.balcony;
        // a bay window up the front of some brick flats and on the ground floor of some houses
        const bayCol = home ? (fs(seed, 5.7) > 0.45 && f === front) : (st === FAC.BRICK_BROWN && f === front && fs(seed, 5.7) > 0.5);
        for (let j = 0; j < nf; j++) {
            const yb = y0 + j * csy + bottom;           // the window's foot
            if (yb + 2 * hh > Hh + 0.05) break;          // (the storeys that have fallen)
            if (yb > maxY) break;
            for (let i = 0; i < nb; i++) {
                const a = (i + 0.5) * csx;
                const door = !home && !shop && j === 0 && f === front && i === doorI && hw > 0.5;
                if (door) {
                    // the entrance canopy over the door (the shader paints its door and canopy here)
                    put(out, b, f, a, yb + 2 * hh + 0.12, 0, P.canopy, 2 * (hw + 0.28), 1, 1, frame, { near: false });
                    if (Hh > 3.2) put(out, b, f, a + hw + 0.55, yb + 2 * hh - 0.35, 0, P.wallLamp, 1, 1, 1, null, { near: true });
                    continue;
                }
                const wh = hh1(i, j, faceKey);
                if (bayCol && i === doorI + (home ? (nb > 2 ? 1 : 0) : 0) && (home ? j === 0 : j >= 1) && !(home && nb < 2)) {
                    put(out, b, f, a, yb - 0.25, 0, P.bay, 2 * hw + 0.9, 2 * hh + 0.5, 1, frame);
                    continue;
                }
                put(out, b, f, a, yb - 0.075, 0, P.sill, 2 * (hw + 0.12), 1, 1, null, NEAR);
                if (lintel) put(out, b, f, a, yb + 2 * hh, 0, P.lintel, 2 * (hw + 0.12), 0.8, 1, null, NEAR);
                if (!home && hw > 0.5 && wh > 0.74 && s.type === 0) put(out, b, f, a, yb - 0.62, 0, P.acWall, 1, 1, 1, null, { near: true });
                else if (balc && j > 0) put(out, b, f, a, yb - 0.02, 0, balPiece, 2 * hw + 0.5, 1, 1, balPiece === P.balconySolid ? [1, 0.97, 0.93] : null);
            }
        }
        // a fire escape down the middle of a side wall of brick flats: landings at every floor (the shader's landings)
        if (FIRE_ESCAPE.has(st) && bSeed > 0.5 && W > 8 && f !== front && Hh > 7) {
            const fh = s.floorH, fx = W * (0.35 + 0.3 * fs(seed, 13.1));
            const sy = fh / 3.4;
            let first = true;
            for (let k = 1; 0.4 + k * fh < Math.min(Hh - 0.3, maxY + 12); k++) {
                const ly = 0.4 + k * fh;
                if (ly <= 2.2) continue;
                put(out, b, f, fx, ly - fh * 1.0 + 0.08 * sy, 0, P.fireEscape, 1, sy, 1, null);
                if (first) { put(out, b, f, fx + 0.6, ly - 2.45, 0, P.fireLadder, 1, 1, 1, null, { near: true }); first = false; }
            }
        }
    }
    return out;
}

// The triangles a list of placements costs at a level of detail (KIT.tris: [L0, L1] per piece).
export function costOf(list, tris, lod) {
    let n = 0;
    for (const o of list) { const t = tris[o.p]; if (t) n += t[lod && !o.lod0 ? 1 : 0] || 0; }
    return n;
}
