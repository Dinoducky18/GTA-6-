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
// (the second kit file, kit2.glb: the Art Deco and Miami fronts' own details; the accents of their racing stripes and
// the shop fronts' neon, linear and a little over 1 where the base colour is pale)
const DECO_ACCENT = [[0.05, 0.42, 0.45], [0.75, 0.25, 0.32], [0.95, 0.6, 0.2], [0.2, 0.3, 0.6], [0.35, 0.62, 0.42]];
const NEON = [[1.05, 0.15, 0.55], [0.15, 0.85, 1.05], [1.05, 0.45, 0.08], [0.55, 0.25, 1.05], [0.3, 1.05, 0.35]];
// (round 23) a city's own rule (world/cities/<id>/): called for every building with windows after the shared pieces,
// as after(b, front, s, out, put, opts); `put` places a piece on a face and turns it with the building. null: none.
export const KIT_CITY = { after: null };
// (round 30) the Light and Full editions' extra depth (kit/r30.js sets both; used only with opts.r30, never in Mini):
// win(out, put, b, f, a, yb, hw, hh, frame, s, lintel) for every window fitted, after(b, front, s, out, put, opts, city) once a building
export const KIT_R30 = { win: null, after: null, bal: null };
const pick = (arr, h) => arr[Math.min(arr.length - 1, Math.floor(h * arr.length))];

// the colours the shader gives a building's frames (white, dark, brown, cream by building), linear
const FRAMES = [null, [0.11, 0.12, 0.13], [0.3, 0.2, 0.13], [0.88, 0.84, 0.72]];
const lin = (hex) => { const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => v / 255); return c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); };

// What the kit needs of a style: the facade's numbers (pbr/facade.js styleTable: type, win, flags, frame), or a default.
export function styleOf(ST, st) {
    const s = ST && ST[st];
    const inf = FAC_INFO[st] || FAC_INFO[FAC.CONCRETE];
    if (!s) return { type: 0, win: [0.8, 0.85, 0.85, 0.06], flags: 0, frame: [0.85, 0.85, 0.85], bayW: inf.bayW, floorH: inf.floorH };
    return { type: s.type, win: s.win || [1, 1, 0.8, 0.05], flags: s.flags || 0, frame: typeof s.frame === 'number' ? lin(s.frame) : s.frame, bayW: inf.bayW, floorH: inf.floorH, frac: s.frac || null, frameHex: typeof s.frame === 'number' ? s.frame : -1 };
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
    // (round 21) a building turned on the map (b.rot, three.js's yaw: the real-map quarters of Miami and of every
    // city) has its pieces turned with it. They were put round it as if it stood square to the grid, so ledges,
    // balconies and air conditioners hung in the air beside the wall or out over the street.
    let dx = n[0] * (half + z) + t[0] * (a - Wf / 2), dz = n[1] * (half + z) + t[1] * (a - Wf / 2), yaw = YAW[f];
    if (b.rot) { const c = Math.cos(b.rot), q = Math.sin(b.rot), x0 = dx; dx = x0 * c + dz * q; dz = -x0 * q + dz * c; yaw += b.rot; }
    const o = { p, x: b.x + dx, y: b.y0 + b.bury + y, z: b.z + dz, yaw, sx, sy, sz, tint: tint || null, w: 0, near: false };
    if (extra) Object.assign(o, extra);
    out.push(o);
    return o;
}

// The kit of one building box. b: the record { x, z, w, d, y0, h, bury, style, flags, seed }; front: the face of its door
// (0 to 3, interiors/layout.js frontFace); ST: the facade's style table; opts: { windows: the facade is the photographic one
// (window-tied pieces only then), skipTop: a cornice record already stands on it, height: the storeys still standing (metres
// above the foot; a damaged building) }.
export function buildingKit(b, front, ST, opts, out = []) {
    buildingKit0(b, front, ST, opts, out);
    if (opts.r30 && KIT_R30.after) KIT_R30.after(b, front, styleOf(ST, b.style), out, put, opts, opts.city || 'miami');
    return out;
}
function buildingKit0(b, front, ST, opts, out) {
    const st = b.style;
    const Hh0 = b.h - b.bury;
    const Hh = opts.height != null ? Math.min(Hh0, opts.height) : Hh0;
    if (Hh < 2.5 || b.w < 2 || b.d < 2) return out;
    const s = styleOf(ST, st);
    const seed = b.seed, shop = (b.flags & 1) === 1, home = HOME.has(st);
    const lintel = (s.flags & 1) === 1;
    const bSeed = fs(seed, 91.7);
    const key = seedKey(seed);
    // (round 30: the painted facade (s.frac) has one frame colour per style)
    const frame = s.frac ? s.frame : frameColour(seed, s);
    const r30win = opts.r30 && KIT_R30.win;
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
    // ---- the Art Deco fronts (kit2): a stepped crown over the middle of the front, racing stripes under the parapet,
    // a corner tower's top; each by its own number of the building's seed, so neighbours differ
    if (st === FAC.DECO && whole && Hh >= 8) {
        const Wf = front === 0 || front === 2 ? b.w : b.d, Df = front === 0 || front === 2 ? b.d : b.w;
        const cream = [1.0, 0.98, 0.94];
        if (Wf >= 10 && fs(seed, 61.3) < 0.6) put(out, b, front, Wf / 2, Hh, 0, P.decoCrown, 1, 1, 1, cream);
        else if (Hh >= 12 && Wf >= 10 && Df >= 7) put(out, b, front, fs(seed, 71.7) < 0.5 ? 1.45 : Wf - 1.45, Hh, -1.45, P.decoTowerTop, 1, 1, 1, cream);
        if (fs(seed, 67.9) < 0.55) {
            const acc = pick(DECO_ACCENT, fs(seed, 73.3));
            for (let f = 0; f < 4; f++) { const W = f === 0 || f === 2 ? b.w : b.d; put(out, b, f, W / 2, Hh - 1.05, 0, P.decoStripe, W - 0.3, 1, 1, acc); }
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
    if (KIT_CITY.after) KIT_CITY.after(b, front, s, out, put, opts);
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
                // (kit2) one of: a roll-down shutter's box, a metal canopy on rods (where lots.js hangs no awning: its
                // fract(h * 29) < 0.45), a neon outline round the sign, a framed sign with gooseneck lamps; by the bay's hash
                const v = Math.floor(fract(h * 13.7) * 5);
                if (v === 1) put(out, b, f, a0 + bw / 2, 3.02, 0, P.shutterBox, bw - 0.56, 1, 1, null, NEAR);
                else if (v === 2 && fract(h * 29) < 0.45) put(out, b, f, a0 + bw / 2, 2.95, 0, P.canopyRods, bw - 0.7, 1, 1, null);
                else if (v === 3) put(out, b, f, a0 + bw / 2, 3.45, 0, P.neonFrame, bw - 0.7, 1, 1, pick(NEON, fract(h * 19.1)));
                else if (v === 4) put(out, b, f, a0 + bw / 2, 3.45, 0, P.signFrame, bw - 0.56, 1, 1, null);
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
        // (round 30: the painted facade's windows are shares of the bay and the storey, kit/r30.js PAINTED_STYLES)
        const pf = s.frac;
        const hw = pf ? pf[0] * csx : Math.min(s.win[0], csx * 0.5 - 0.3), hh = pf ? (pf[2] - pf[1]) * csy * 0.5 : Math.min(s.win[1], (csy - bottom - 0.35) * 0.5);
        const bot = pf ? pf[1] * csy : bottom;
        if (hw < 0.15 || hh < 0.2) continue;
        const faceKey = key + f * 17;
        const doorI = Math.floor((nb - 1) * 0.5);
        // (round 30: no balconies on the painted office grid: there they read as shelves across a glass front)
        const balc = !lintel && s.type === 0 && !home && hw > 0.6 && fs(seed, 83.1) > 0.55 && !(pf && st === FAC.OFFICE);
        let balPiece = GLASS_BAL.has(st) ? P.balconyGlass : SOLID_BAL.has(st) ? P.balconySolid : P.balcony;
        // (kit2) more balconies by the building's seed: glass boxes on modern blocks (storeys tall enough), rounded Art Deco
        // fronts, wrought iron and Juliet rails on stucco, wrought iron on some red-brick flats
        const bk = fs(seed, 29.3);
        if (GLASS_BAL.has(st) && bk > 0.5 && csy >= 2.9) balPiece = P.balconyBox;
        else if ((st === FAC.DECO && bk > 0.45) || (st === FAC.HOTEL && bk > 0.7)) balPiece = P.balconyCurved;
        else if (st === FAC.STUCCO) balPiece = bk < 0.35 ? P.balconyIron : bk < 0.6 ? P.balconyJuliet : P.balconySolid;
        else if (st === FAC.BRICK_RED && bk > 0.6) balPiece = P.balconyIron;
        const balTint = balPiece === P.balconySolid || balPiece === P.balconyCurved ? [1, 0.97, 0.93] : null;
        // (kit2) Art Deco fronts: eyebrows over the windows; fins flanking the door's bay or portholes in the middle pier
        const deco = st === FAC.DECO;
        const eyebrow = deco && fs(seed, 37.7) > 0.35;
        const dk = fs(seed, 43.9), pier = csx - 2 * hw;
        if (deco && f === front && nb >= 3 && dk < 0.4 && Hh > 6) {
            for (const a of [doorI * csx, (doorI + 1) * csx]) put(out, b, f, a, y0, 0, P.decoFin, 1, (Math.min(Hh, Hh0) - 0.4 - y0) / 10, 1, [1, 0.98, 0.94]);
        }
        const porthole = deco && dk >= 0.4 && dk < 0.75 && pier >= 0.95 && nb >= 2;
        // a bay window up the front of some brick flats and on the ground floor of some houses
        const bayCol = home ? (fs(seed, 5.7) > 0.45 && f === front) : (st === FAC.BRICK_BROWN && f === front && fs(seed, 5.7) > 0.5);
        for (let j = 0; j < nf; j++) {
            const yb = y0 + j * csy + bot;           // the window's foot
            if (yb + 2 * hh > Hh + 0.05) break;          // (the storeys that have fallen)
            if (yb > maxY) break;
            for (let i = 0; i < nb; i++) {
                const a = (i + 0.5) * csx;
                const door = !pf && !home && !shop && j === 0 && f === front && i === doorI && hw > 0.5;
                if (door) {
                    // the entrance canopy over the door (the shader paints its door and canopy here); (kit2) a porte-cochere
                    // on columns before some wide hotels, a rounded canopy with speed lines on the Art Deco fronts
                    if (st === FAC.HOTEL && W >= 14 && fs(seed, 19.3) > 0.4) put(out, b, f, a, 0, 0, P.porteCochere, 1, 1, 1, [1, 0.98, 0.94]);
                    else if (st === FAC.DECO) put(out, b, f, a, yb + 2 * hh + 0.12, 0, P.canopyDeco, 2 * (hw + 0.5), 1, 1, [1, 0.98, 0.94]);
                    else put(out, b, f, a, yb + 2 * hh + 0.12, 0, P.canopy, 2 * (hw + 0.28), 1, 1, frame, { near: false });
                    if (Hh > 3.2) put(out, b, f, a + hw + 0.55, yb + 2 * hh - 0.35, 0, P.wallLamp, 1, 1, 1, null, { near: true });
                    continue;
                }
                const wh = hh1(i, j, faceKey);
                if (bayCol && i === doorI + (home ? (nb > 2 ? 1 : 0) : 0) && (home ? j === 0 : j >= 1) && !(home && nb < 2)) {
                    put(out, b, f, a, yb - 0.25, 0, P.bay, 2 * hw + 0.9, 2 * hh + 0.5, 1, frame);
                    continue;
                }
                put(out, b, f, a, yb - 0.075, 0, P.sill, 2 * (hw + 0.12), 1, 1, null, NEAR);
                if (r30win) KIT_R30.win(out, put, b, f, a, yb, hw, hh, frame, s, lintel);
                if (eyebrow) put(out, b, f, a, yb + 2 * hh + 0.1, 0, P.decoEyebrow, 2 * (hw + 0.3), 1, 1, [1, 0.98, 0.94]);
                if (porthole && j > 0 && i === doorI && i + 1 < nb) put(out, b, f, (i + 1) * csx, yb + hh, 0, P.decoPorthole, 1, 1, 1, frame || [1, 1, 1]);
                if (lintel) put(out, b, f, a, yb + 2 * hh, 0, P.lintel, 2 * (hw + 0.12), 0.8, 1, null, NEAR);
                if (!home && hw > 0.5 && wh > 0.74 && s.type === 0) put(out, b, f, a, yb - 0.62, 0, P.acWall, 1, 1, 1, null, { near: true });
                else if (balc && j > 0) {
                    put(out, b, f, a, yb - 0.02, 0, balPiece, 2 * hw + (balPiece === P.balconyJuliet ? 0.2 : 0.5), 1, 1, balTint);
                    // (round 30) what people keep on a balcony: plants, a bike, washing on a line (not on a Juliet rail)
                    if (opts.r30 && KIT_R30.bal && balPiece !== P.balconyJuliet) KIT_R30.bal(out, put, b, f, a, yb - 0.02, hw, wh);
                }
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
