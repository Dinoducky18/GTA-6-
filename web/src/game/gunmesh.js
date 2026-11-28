// Gun shapes built from code. A gun is a list of boxes and cylinders in its own frame
// (the grip at the origin, the barrel along +z, up +y, metres), produced by a parametric
// builder from the few numbers in the catalogue (data/guns.js, "mesh"). The same list
// makes the 3D mesh and the side-on outline drawn on the HUD, the wheel and in the shop,
// so the picture always matches the gun with its attachments. No logos, no textures.
//
// Mesh parameters (all optional, metres):
//   t      'pistol', 'revolver', or a long gun (default)
//   c      two letters: metal and furniture colour (k black, g grey, s steel, p polymer,
//          w wood, t tan, o olive, r red-brown)
//  pistols:   L slide length, H slide height, bx barrel beyond the slide, ga grip rake,
//             gl grip length, gw grip depth, w width, hm hammer, tail beavertail,
//             open (open-top slide), de (fixed barrel over the frame), port, sel, step
//  revolvers: bl barrel length, cr and cl cylinder radius and length, rib, lug, comp
//  long guns: z0, z1 receiver from rear to front, rh, rw its height and width, by bore height
//             hg [length, style, height, colour]: handguard; styles r round, b box,
//                q quad rail, a AK (lower and gas-tube cover), s slim, f fore-end of a
//                one-piece stock, h heat shield, n none
//             bl, br exposed barrel length and radius; flute rings on the barrel
//             gas, gasY gas tube length and its height from the bore
//             tp top: rail, tube (cocking tube), g36, fam, aug, carry (carry handles),
//                cov (dust cover), lmg (feed cover), handle, p90
//             fs, rs front and rear sights; mz muzzle device (h hider, b brake, s slant,
//                k AK-74 brake, c cone, B the big arrowhead brake, n none)
//             st [type, length, colour] stock: tele, fixed, wood, akw, club, skel, wire,
//                fold, tri, thumb, prec, scar, top, pad, bull
//             gp grip: p pistol grip (default), w wrist of a one-piece stock, n none;
//                ga, gl its rake and length; gc its colour
//             mg [type, length, z, depth, colour] magazine: box, stanag, curve, drum,
//                grip (in the pistol grip), top, belt, none
//             tube, pump [z, length], heat: shotgun magazine tube, pump, heat shield
//             bp bipod at z; hd carry handle at z; bolt bolt handle at z
//             x  extra boxes [w, h, d, x, y, z, colour, rx] for what the rest cannot say
//             oz where on the top an optic sits

import * as THREE from 'three';
import { box, cyl, merge, hintedMaterial } from '../core/geom.js';
import { partsOf } from './weapondata.js';

export const GUN_SCALE = 1.2;
export const gunHooks = { finish: null };       // gunfinish.js fills it in

const BLK = 0x1c1d21, POLY = 0x2b2d33, STEEL = 0x8d9299, GREY = 0x4a4e55, WOOD = 0x70482a, TAN = 0x9c845f, OLIVE = 0x4c5638, PLUM = 0x6a2f22, RED = 0xff2a1a, GLASS = 0x5f95cc, WHITE = 0xfff0c8, RUB = 0x141414;
const M_METAL = [0, 0.42, 0.65, 0], M_BRIGHT = [0, 0.3, 0.85, 0], M_POLY = [0, 0.74, 0.05, 0], M_WOOD = [0, 0.58, 0, 0], M_GLOW = [0, 0.4, 0, 1], M_GLASS = [0, 0.08, 0.9, 0.12];
export const COL = {
    k: [BLK, M_METAL], g: [GREY, M_METAL], s: [STEEL, M_BRIGHT], p: [POLY, M_POLY], w: [WOOD, M_WOOD], t: [TAN, M_POLY], o: [OLIVE, M_POLY], r: [PLUM, M_POLY],
};

function maker() {
    const P = [];
    return {
        P,
        b: (w, h, d, x, y, z, col = BLK, m = M_METAL, rx = 0) => P.push({ k: 'b', w, h, d, x, y, z, col, m, rx }),
        cz: (r, len, x, y, z, col = BLK, m = M_METAL, r2 = r, seg = 10) => P.push({ k: 'cz', r, r2, len, x, y, z, col, m, seg }),
        cy: (r, len, x, y, z, col = BLK, m = M_METAL, rx = 0, rz = 0) => P.push({ k: 'cy', r, len, x, y, z, col, m, rx, rz }),
        cx: (r, len, x, y, z, col = BLK, m = M_METAL) => P.push({ k: 'cx', r, len, x, y, z, col, m }),
    };
}

// An optic on a rail whose top is at height y, centred at z. Returns the height of the
// line of sight.
function optic(g, type, y, z, small = false) {
    if (type === 'reddot' && small) {
        // a micro reflex sight on a pistol slide or a revolver's top strap
        g.b(0.026, 0.006, 0.04, 0, y + 0.003, z);
        g.b(0.004, 0.024, 0.008, 0.012, y + 0.018, z + 0.014); g.b(0.004, 0.024, 0.008, -0.012, y + 0.018, z + 0.014);
        g.b(0.028, 0.004, 0.008, 0, y + 0.031, z + 0.014);
        g.b(0.02, 0.02, 0.002, 0, y + 0.017, z + 0.014, GLASS, M_GLASS);
        g.b(0.004, 0.004, 0.004, 0, y + 0.008, z - 0.01, RED, M_GLOW);
        return y + 0.017;
    }
    if (type === 'reddot' || type === 'ring') {
        g.b(0.022, 0.016, 0.04, 0, y + 0.008, z);
        g.cz(0.02, type === 'ring' ? 0.05 : 0.08, 0, y + 0.036, z);
        g.cz(0.017, 0.004, 0, y + 0.036, z + (type === 'ring' ? 0.026 : 0.041), GLASS, M_GLASS);
        if (type === 'reddot') { g.cy(0.007, 0.014, 0, y + 0.062, z + 0.012); g.cx(0.007, 0.012, 0.024, y + 0.036, z + 0.012); }
        g.b(0.004, 0.004, 0.004, 0, y + 0.036, z - 0.04, RED, M_GLOW);
        return y + 0.036;
    }
    if (type === 'holo') {
        g.b(0.038, 0.016, 0.09, 0, y + 0.008, z);
        g.b(0.038, 0.024, 0.038, 0, y + 0.028, z - 0.026);
        g.b(0.004, 0.044, 0.05, 0.021, y + 0.038, z + 0.02); g.b(0.004, 0.044, 0.05, -0.021, y + 0.038, z + 0.02);
        g.b(0.046, 0.004, 0.05, 0, y + 0.062, z + 0.02);
        g.b(0.038, 0.038, 0.003, 0, y + 0.038, z + 0.036, GLASS, M_GLASS);
        g.b(0.006, 0.006, 0.003, 0, y + 0.038, z + 0.03, RED, M_GLOW);
        return y + 0.038;
    }
    if (type === 'acog') {
        g.b(0.022, 0.018, 0.08, 0, y + 0.009, z);
        g.cz(0.018, 0.09, 0, y + 0.042, z - 0.012);
        g.cz(0.018, 0.05, 0, y + 0.042, z + 0.058, BLK, M_METAL, 0.027);
        g.cz(0.027, 0.012, 0, y + 0.042, z + 0.089);
        g.cz(0.021, 0.03, 0, y + 0.042, z - 0.07);
        g.b(0.009, 0.007, 0.07, 0, y + 0.064, z + 0.005, RED, M_GLOW);
        g.cz(0.024, 0.003, 0, y + 0.042, z + 0.096, GLASS, M_GLASS);
        return y + 0.042;
    }
    if (type === 'pso4' || type === 'pu35') {
        // a slim telescope on a side mount
        const len = type === 'pso4' ? 0.2 : 0.16, r = type === 'pso4' ? 0.016 : 0.012;
        g.b(0.012, 0.03, 0.09, 0.012, y + 0.015, z);
        g.cz(r, len, 0, y + 0.045, z + 0.02);
        if (type === 'pso4') { g.cz(r, 0.05, 0, y + 0.045, z + 0.02 + len / 2 + 0.025, BLK, M_METAL, 0.022); g.cz(0.02, 0.05, 0, y + 0.045, z + 0.02 - len / 2 - 0.02, RUB, M_POLY); g.cy(0.01, 0.022, 0, y + 0.066, z + 0.03); }
        else g.cy(0.008, 0.02, 0, y + 0.062, z + 0.02);
        g.cz(r * 0.9, 0.003, 0, y + 0.045, z + 0.02 + len / 2 + (type === 'pso4' ? 0.05 : 0.002), GLASS, M_GLASS);
        return y + 0.045;
    }
    if (type === 'scope10') {
        g.b(0.02, 0.034, 0.016, 0, y + 0.017, z - 0.06); g.b(0.02, 0.034, 0.016, 0, y + 0.017, z + 0.06);
        g.cz(0.016, 0.3, 0, y + 0.05, z);
        g.cz(0.016, 0.07, 0, y + 0.05, z + 0.185, BLK, M_METAL, 0.03);
        g.cz(0.03, 0.05, 0, y + 0.05, z + 0.245);
        g.cz(0.022, 0.07, 0, y + 0.05, z - 0.185);
        g.cy(0.011, 0.024, 0, y + 0.074, z);
        g.cx(0.011, 0.024, 0.022, y + 0.05, z);
        g.cz(0.027, 0.003, 0, y + 0.05, z + 0.271, GLASS, M_GLASS);
        return y + 0.05;
    }
    return y;
}

// Laser and light units on the fore-end (x: which side), a hand grip underneath.
function accessories(g, a, side, under, out) {
    if (a.laser === 'laser') {
        g.b(0.02, 0.022, 0.06, -side.x - 0.01, side.y, side.z, BLK, M_POLY);
        g.b(0.008, 0.008, 0.004, -side.x - 0.01, side.y, side.z + 0.031, RED, M_GLOW);
        out.laser = { x: -side.x - 0.01, y: side.y, z: side.z + 0.034 };
    }
    if (a.light === 'light') {
        g.cz(0.014, 0.075, side.x + 0.014, side.y, side.z);
        g.cz(0.017, 0.02, side.x + 0.014, side.y, side.z + 0.045);
        g.cz(0.014, 0.003, side.x + 0.014, side.y, side.z + 0.056, WHITE, M_GLOW);
        out.light = { x: side.x + 0.014, y: side.y, z: side.z + 0.058 };
    }
    if (under && a.grip === 'vertical') {
        g.b(0.022, 0.012, 0.03, 0, under.y - 0.006, under.z, BLK, M_POLY);
        g.cy(0.014, 0.085, 0, under.y - 0.052, under.z, TAN, M_POLY);
    } else if (under && a.grip === 'angled') {
        g.b(0.026, 0.03, 0.11, 0, under.y - 0.016, under.z, TAN, M_POLY, -0.3);
        g.b(0.026, 0.012, 0.05, 0, under.y - 0.008, under.z + 0.06, TAN, M_POLY);
    }
}

// What is screwed onto the muzzle at (y, z). Returns where the muzzle now is.
function muzzleDevice(g, a, y, z, fat = 1) {
    if (a.muzzle === 'suppressor') { g.cz(0.019 * fat, 0.19 * Math.min(1.5, fat), 0, y, z + 0.095 * Math.min(1.5, fat)); return z + 0.19 * Math.min(1.5, fat); }
    if (a.muzzle === 'comp') { g.cz(0.015 * fat, 0.055, 0, y, z + 0.027, GREY); g.b(0.03 * fat, 0.005, 0.035, 0, y + 0.016 * fat, z + 0.028, RUB); return z + 0.055; }
    if (a.muzzle === 'choke') { g.cz(0.014, 0.05, 0, y, z + 0.02, GREY); return z + 0.045; }
    return z;
}

// A chain of boxes hanging from (z, y): a magazine with a curve in it. rakes: the tilt
// of each piece (negative: the bottom goes forward).
function chain(g, z, y, len, depth, rakes, col, m, w = 0.024) {
    const l = len / rakes.length;
    for (const r of rakes) {
        const dz = -Math.sin(r), dy = -Math.cos(r);
        g.b(w, l * 1.04, depth, 0, y + dy * l / 2, z + dz * l / 2, col, m, r);
        z += dz * l; y += dy * l;
    }
}

function pistol(g, m, a, out) {
    const [mc, mm] = COL[(m.c || 'kp')[0]], [fc, fm] = COL[(m.c || 'kp')[1]];
    const L = m.L || 0.19, H = m.H || 0.03, w = m.w || 0.028, bx = m.bx ?? 0.012;
    const ga = m.ga ?? 0.28, gl = m.gl || 0.11, gw = m.gw || 0.05;
    const zr = -0.06, zc = zr + L / 2, by = 0.025 + H / 2, top = 0.025 + H;
    if (m.de) {
        // a fixed barrel with a rib over a slide that stops short
        g.b(w, H * 0.55, L * 0.62, 0, by + H * 0.22, zr + L * 0.31, mc, mm);
        g.b(w * 0.8, H * 0.62, L * 0.45, 0, by + H * 0.16, zr + L * 0.78, mc, mm);
        g.b(w, H * 0.5, L, 0, by - H * 0.25, zc, mc, mm);
    } else if (m.open) {
        // an open-topped slide: the barrel shows
        g.b(w, H * 0.6, L, 0, by - H * 0.2, zc, mc, mm);
        g.b(w, H, L * 0.34, 0, by, zr + L * 0.17, mc, mm); g.b(w, H, L * 0.14, 0, by, zr + L * 0.93, mc, mm);
        g.cz(0.0085, L * 0.56, 0, by + H * 0.18, zr + L * 0.6, GREY);
    } else {
        g.b(w, H, L, 0, by, zc, mc, mm);
        if (m.step) g.b(w + 0.001, H * 0.45, L * 0.5, 0, by - H * 0.28, zr + L * 0.72, mc, mm);
    }
    g.b(w + 0.001, H * 0.4, 0.04, 0, by + H * 0.27, zr + L * 0.52, GREY);                 // ejection port
    if (m.port) { g.b(0.006, 0.004, 0.02, 0.006, top, zr + L * 0.86, RUB, M_POLY); g.b(0.006, 0.004, 0.02, -0.006, top, zr + L * 0.86, RUB, M_POLY); }
    g.b(w - 0.001, 0.02, L * 0.86, 0, 0.015, zr + L * 0.5, fc === WOOD ? mc : fc, fc === WOOD ? mm : fm);   // frame
    g.b(w + 0.002, gl, gw, 0, 0.007 - gl / 2, -0.035, fc, fm, ga);                            // grip
    if (m.tail) g.b(w - 0.006, 0.012, 0.03, 0, 0.012, -0.075, mc, mm, 0.4);
    if (m.hm) g.b(0.008, 0.022, 0.012, 0, 0.03, zr - 0.006, mc, mm, 0.5);
    if (m.sel) g.b(0.003, 0.008, 0.012, w / 2, by - 0.004, zr + 0.025, GREY);
    g.b(0.012, 0.006, 0.055, 0, -0.03, 0.035, fc === WOOD ? mc : fc, fm); g.b(0.012, 0.032, 0.006, 0, -0.015, 0.062, fc === WOOD ? mc : fc, fm);
    g.b(0.006, 0.02, 0.006, 0, -0.008, 0.03);
    g.cz(0.008, bx, 0, by, zr + L + bx / 2, GREY);
    // the magazine's base, or an extended magazine below the grip
    const gb = 0.007 - gl, sz = Math.sin(ga), cz = Math.cos(ga);
    const bz = -0.035 - (gl / 2) * sz, byy = 0.007 - gl / 2 - (gl / 2) * cz;
    if (a.mag === 'ext') { g.b(w - 0.002, 0.09, gw * 0.8, 0, byy - 0.045 * cz, bz - 0.045 * sz, BLK, M_METAL, ga); g.b(w + 0.004, 0.012, gw, 0, byy - 0.096 * cz, bz - 0.096 * sz, BLK, M_POLY, ga); }
    else g.b(w + 0.004, 0.012, gw + 0.004, 0, byy - 0.006 * cz, bz - 0.006 * sz, BLK, M_POLY, ga);
    void gb;
    out.sightY = top + 0.009;
    if (a.optic === 'reddot') out.sightY = optic(g, 'reddot', top, zr + 0.03, true);
    else { g.b(0.02, 0.008, 0.008, 0, top + 0.004, zr + 0.01); g.b(0.005, 0.008, 0.008, 0, top + 0.004, zr + L - 0.012); }
    const mz = muzzleDevice(g, a, by, zr + L + bx, 0.9);
    if (a.light === 'light') { g.b(0.024, 0.024, 0.06, 0, -0.008, 0.095, BLK, M_POLY); g.cz(0.012, 0.012, 0, -0.008, 0.131); g.cz(0.01, 0.003, 0, -0.008, 0.138, WHITE, M_GLOW); out.light = { x: 0, y: -0.008, z: 0.14 }; }
    if (a.laser === 'laser') {
        const ly = a.light === 'light' ? -0.03 : -0.008;
        g.b(0.02, 0.018, 0.045, 0, ly, 0.1, BLK, M_POLY); g.b(0.007, 0.007, 0.004, 0, ly, 0.124, RED, M_GLOW);
        out.laser = { x: 0, y: ly, z: 0.126 };
    }
    out.muzzle = { y: by, z: mz }; out.support = 0;
    // where the hands go for a reload (people's reload animations, game/reloads.js): the magazine's
    // base under the grip, the back of the slide
    out.reload = { kind: 'pistol', mag: { y: byy - gl / 2 * cz, z: bz - gl / 2 * sz }, rack: { y: top - 0.006, z: zr + 0.025 } };
}

function revolver(g, m, a, out) {
    const [mc, mm] = COL[(m.c || 'kw')[0]], [fc, fm] = COL[(m.c || 'kw')[1]];
    const bl = m.bl || 0.15, cr = m.cr || 0.022, cl = m.cl || 0.044;
    const cyY = 0.03, by = cyY + cr * 0.62, cz0 = 0.02, top = cyY + cr + 0.012;
    g.cz(cr, cl, 0, cyY, cz0 + cl / 2, mc, mm, cr, 12);                                    // cylinder
    for (let i = 0; i < 3; i++) g.b(cr * 2.02, 0.006, cl * 0.5, 0, cyY - cr * 0.5 + i * cr * 0.5, cz0 + cl * 0.6, RUB, M_METAL);
    g.b(0.018, 0.012, cl + 0.05, 0, top - 0.006, cz0 + cl / 2, mc, mm);                    // top strap
    g.b(0.02, cr * 2 + 0.02, 0.03, 0, cyY, cz0 - 0.017, mc, mm);                           // recoil shield
    g.b(0.02, cr * 2 + 0.024, 0.024, 0, cyY, cz0 + cl + 0.012, mc, mm);                    // frame front
    g.b(0.018, 0.016, cl + 0.03, 0, cyY - cr - 0.008, cz0 + cl / 2, mc, mm);               // under the cylinder
    const b0 = cz0 + cl + 0.024;
    g.cz(0.0095, bl, 0, by, b0 + bl / 2, mc, mm);                                          // barrel
    g.cz(0.0085, m.lug ? bl : bl * 0.42, 0, by - 0.019, b0 + (m.lug ? bl : bl * 0.42) / 2, mc, mm);
    if (m.rib) { g.b(0.008, 0.008, bl, 0, by + 0.014, b0 + bl / 2, mc, mm); for (let i = 0; i < 4; i++) g.b(0.009, 0.004, bl * 0.12, 0, by + 0.009, b0 + bl * (0.14 + i * 0.24), RUB, M_METAL); }
    g.b(0.005, 0.012, 0.014, 0, by + (m.rib ? 0.022 : 0.014), b0 + bl - 0.012, mc, mm);    // front sight
    g.b(0.012, 0.008, 0.012, 0, top + 0.004, cz0 - 0.012, mc, mm);
    g.b(0.008, 0.024, 0.01, 0, cyY + cr + 0.004, cz0 - 0.036, mc, mm, 0.6);                // hammer
    g.b(0.03, 0.105, 0.042, 0, -0.045, -0.04, fc, fm, 0.42); g.b(0.03, 0.03, 0.05, 0, -0.092, -0.064, fc, fm, 0.42);
    g.b(0.01, 0.005, 0.05, 0, -0.03, 0.02, mc, mm); g.b(0.01, 0.03, 0.005, 0, -0.016, 0.045, mc, mm);
    g.b(0.005, 0.018, 0.005, 0, -0.01, 0.018);
    let mz = b0 + bl;
    if (m.comp) { g.b(0.024, 0.03, 0.03, 0, by - 0.004, mz + 0.012, mc, mm); g.b(0.025, 0.004, 0.018, 0, by + 0.012, mz + 0.012, RUB, M_POLY); mz += 0.028; }
    out.sightY = top + 0.01;
    if (a.optic === 'reddot') out.sightY = optic(g, 'reddot', top, cz0 + cl / 2 - 0.01, true);
    if (a.laser === 'laser') { g.b(0.014, 0.014, 0.04, 0.02, cyY - cr - 0.004, b0 + 0.01, BLK, M_POLY); g.b(0.006, 0.006, 0.004, 0.02, cyY - cr - 0.004, b0 + 0.031, RED, M_GLOW); out.laser = { x: 0.02, y: cyY - cr - 0.004, z: b0 + 0.034 }; }
    out.muzzle = { y: by, z: mz }; out.support = 0;
    out.reload = { kind: 'revolver', cyl: { y: cyY, z: cz0 + cl / 2 } };
}

// A bar from a front point (zf, yf) back to a rear point (zr, yr), th thick, w wide.
function strut(g, zf, yf, zr, yr, th, col, m, w = 0.034) {
    const len = Math.hypot(zf - zr, yf - yr);
    g.b(w, th, len, 0, (yf + yr) / 2, (zf + zr) / 2, col, m, -Math.atan2(yf - yr, zf - zr));
}

function stock(g, type, len, z0, by, rw, rh, col, cm, mc, mm) {
    const b = g.b, ze = z0 - len;
    const pad = (y, h, w = 0.04, c = RUB, m = M_POLY) => b(w, h, 0.02, 0, y, ze - 0.008, c, m);
    if (type === 'tele' || type === 'scar') {
        g.cz(0.014, len * 0.8, 0, by + 0.004, z0 - len * 0.4, mc, mm);
        b(0.036, type === 'scar' ? 0.06 : 0.046, len * 0.5, 0, by, z0 - len * 0.72, col, cm);
        if (type === 'scar') b(0.03, 0.018, len * 0.45, 0, by + 0.036, z0 - len * 0.6, col, cm);
        strut(g, z0 - len * 0.5, by - 0.02, ze, by - 0.075, 0.034, col, cm);
        pad(by - 0.032, 0.118);
    } else if (type === 'fixed') {
        strut(g, z0 + 0.01, by, ze, by - 0.006, 0.05, col, cm, 0.036);
        strut(g, z0 + 0.01, by - 0.03, ze, by - 0.07, 0.044, col, cm);
        pad(by - 0.036, 0.125);
    } else if (type === 'wood' || type === 'magpulw') {
        const [c, m] = type === 'wood' ? [col, cm] : [TAN, M_POLY];
        strut(g, z0 + 0.02, by - 0.035, z0 - 0.12, by - 0.078, 0.05, c, m, 0.036);
        strut(g, z0 - 0.09, by - 0.055, ze, by - 0.072, 0.05, c, m, 0.04);
        strut(g, z0 - 0.09, by - 0.08, ze, by - 0.11, 0.05, c, m, 0.04);
        strut(g, z0 - 0.1, by - 0.095, ze, by - 0.145, 0.045, c, m, 0.04);
        if (type === 'magpulw') strut(g, z0 - 0.14, by - 0.03, ze + 0.04, by - 0.036, 0.022, c, m, 0.03);
        pad(by - 0.108, 0.125, 0.042);
    } else if (type === 'akw' || type === 'club') {
        strut(g, z0 + 0.01, by - 0.022, ze, by - 0.05, 0.05, col, cm, 0.036);
        strut(g, z0 + 0.01, by - 0.046, ze, by - 0.09, 0.034, col, cm, 0.036);
        if (type === 'club') strut(g, z0 - len * 0.5, by - 0.075, ze, by - 0.135, 0.05, col, cm, 0.036);
        pad(by - (type === 'club' ? 0.09 : 0.068), type === 'club' ? 0.15 : 0.1, 0.038, mc, mm);
    } else if (type === 'skel' || type === 'tri' || type === 'fold') {
        const [c, m] = type === 'fold' ? [col, cm] : [mc, mm];
        const th = type === 'fold' ? 0.022 : 0.013;
        strut(g, z0 + 0.01, by + 0.002, ze, by + 0.002, th, c, m, type === 'fold' ? 0.024 : 0.014);
        strut(g, type === 'tri' ? -0.03 : z0 + 0.01, by - (type === 'tri' ? 0.05 : 0.036), ze, by - 0.095, th, c, m, type === 'fold' ? 0.022 : 0.014);
        pad(by - 0.046, 0.122, 0.032, c, m);
    } else if (type === 'wire') {
        strut(g, z0 + 0.01, by - 0.02, ze, by - 0.02, 0.01, mc, mm, 0.01);
        pad(by - 0.03, 0.07, 0.03, mc, mm);
    } else if (type === 'thumb') {
        strut(g, z0 + 0.01, by - 0.012, ze, by - 0.012, 0.034, col, cm);
        b(0.034, 0.11, 0.044, 0, by - 0.095, Math.min(-0.035, z0 + 0.03), col, cm, 0.36);
        strut(g, Math.min(-0.05, z0 + 0.01), by - 0.132, ze, by - 0.118, 0.03, col, cm);
        pad(by - 0.062, 0.145, 0.038);
    } else if (type === 'prec') {
        strut(g, z0 + 0.01, by - 0.006, ze, by - 0.006, 0.034, mc, mm, 0.03);
        b(0.032, 0.022, len * 0.5, 0, by + 0.032, z0 - len * 0.55, col, cm);
        strut(g, z0 - len * 0.4, by - 0.03, ze, by - 0.09, 0.03, mc, mm, 0.03);
        g.cy(0.008, 0.07, 0, by - 0.13, z0 - len * 0.85, mc, mm);
        pad(by - 0.045, 0.135);
    } else if (type === 'pad') {
        b(rw - 0.006, rh + 0.012, len * 0.8, 0, by - 0.018, z0 - len * 0.4, mc, mm);
        b(rw, rh + 0.05, 0.03, 0, by - 0.026, z0 - len * 0.9, RUB, M_POLY);
    } else if (type === 'bull') {
        b(rw + 0.004, rh + 0.04, 0.022, 0, by - rh / 2 + 0.006, z0 - 0.011, RUB, M_POLY);
    } else if (type === 'top') {
        // a folding stock lying along the top
        b(0.012, 0.012, len + 0.16, 0, by + 0.042, z0 + (len + 0.16) / 2 - 0.06, mc, mm);
        b(0.03, 0.07, 0.012, 0, by + 0.062, z0 + len + 0.1, mc, mm, 0.5);
        b(0.012, 0.03, 0.02, 0, by + 0.028, z0 - 0.04, mc, mm);
    } else if (type === 'magpul') {
        g.cz(0.013, len * 0.7, 0, by + 0.004, z0 - len * 0.35, mc, mm);
        b(0.038, 0.054, len * 0.6, 0, by + 0.002, z0 - len * 0.66, TAN, M_POLY);
        strut(g, z0 - len * 0.45, by - 0.02, ze, by - 0.085, 0.03, TAN, M_POLY, 0.03);
        pad(by - 0.036, 0.128, 0.042);
    }
}

function longGun(g, m, a, out) {
    const cc = m.c || 'kp';
    const [mc, mm] = COL[cc[0]], [fc, fm] = COL[cc[1]];
    const by = m.by ?? 0.045, z0 = m.z0 ?? -0.07, z1 = m.z1 ?? 0.14, rh = m.rh ?? 0.06, rw = m.rw ?? 0.042;
    const top = by + 0.02, bottom = top - rh, ry = top - rh / 2;
    const b = g.b;
    b(rw, rh, z1 - z0, 0, ry, (z0 + z1) / 2, mc, mm);                                       // receiver
    if (!m.bolt && m.mg && m.mg[0] !== 'top') b(rw + 0.001, 0.012, 0.05, 0, by + 0.002, Math.min(z1 - 0.04, 0.07), GREY);
    // the grip and the trigger
    const gp = m.gp || 'p';
    if (gp === 'p') {
        const [gcol, gmat] = COL[m.gc || (cc[1] === 'w' ? 'p' : cc[1])];
        const ga = m.ga ?? 0.33, gl = m.gl || 0.095;
        b(0.032, gl, 0.042, 0, bottom - gl / 2 + 0.008, -0.03 - Math.sin(ga) * gl * 0.25, gcol, gmat, ga);
    }
    if (gp !== 'x') { b(0.01, 0.005, 0.07, 0, bottom - 0.032, 0.02, mc, mm); b(0.01, 0.03, 0.005, 0, bottom - 0.018, 0.055, mc, mm); b(0.005, 0.018, 0.005, 0, bottom - 0.012, 0.022); }
    // the magazine
    const mg = m.mg || ['stanag', 0.16];
    let mtype = mg[0];
    const mlen0 = mg[1] || 0.16, mzp = mg[2] ?? 0.085, md = mg[3] || 0.056;
    const [gcol2, gmat2] = COL[mg[4] === 'f' ? cc[1] : mg[4] || 'g'];
    const big = a.mag === 'drum' ? 2 : a.mag === 'ext' ? 1 : 0;
    if (big === 2 && mtype !== 'belt' && mtype !== 'top' && mtype !== 'none') mtype = 'drum';
    const mlen = mlen0 * (big === 1 ? 1.38 : 1);
    if (mtype !== 'none' && mtype !== 'grip' && mtype !== 'top' && mtype !== 'belt' && m.lower !== 0) b(rw - 0.006, 0.035, md + 0.014, 0, bottom - 0.014, mzp + 0.002, mc, mm);
    const mtop = m.lower !== 0 ? bottom - 0.03 : bottom;
    if (mtype === 'box') chain(g, mzp, mtop, mlen, md, big ? [-0.06, -0.06] : [-0.06], gcol2, gmat2, Math.min(0.03, rw - 0.014));
    else if (mtype === 'stanag') chain(g, mzp, mtop, mlen, md, big ? [-0.08, -0.25, -0.42] : [-0.08, -0.25], gcol2, gmat2);
    else if (mtype === 'curve') chain(g, mzp, mtop, mlen, md, big ? [-0.12, -0.3, -0.48, -0.66] : [-0.12, -0.32, -0.52], gcol2, gmat2);
    else if (mtype === 'drum') { b(0.024, 0.06, md, 0, mtop - 0.03, mzp, gcol2, gmat2); g.cx(0.062, 0.07, 0, mtop - 0.1, mzp + 0.008, gcol2, gmat2); g.cx(0.022, 0.074, 0, mtop - 0.1, mzp + 0.008, mc, mm); }
    else if (mtype === 'grip') {
        const ga = m.ga ?? 0.33, gl = m.gl || 0.095, l = mlen;
        const gz = -0.03 - Math.sin(ga) * gl * 0.75, gy = bottom - gl + 0.008;
        b(0.022, l, 0.03, 0, gy - Math.cos(ga) * l / 2, gz - Math.sin(ga) * l / 2, GREY, M_METAL, ga);
    } else if (mtype === 'top') b(rw - 0.012, 0.03, mlen, 0, top + 0.015, mzp, 0x4a4438, M_POLY);
    else if (mtype === 'belt') {
        const h = mlen * (big ? 1.5 : 1);
        b(0.066, h, 0.13, -0.008, bottom - h / 2, mzp, OLIVE, M_POLY);
        b(0.05, 0.012, 0.05, -0.03, top - 0.012, mzp + 0.02, 0xb08d3c, M_BRIGHT);
    }
    // the handguard and the barrel
    const hg = m.hg || [0.19, 'r', 0.058];
    const hl = hg[0], hs = hg[1], hh = hg[2] || 0.056;
    const [hcol, hmat] = COL[hg[3] || cc[1]];
    const hz = z1 + hl / 2, br = m.br || 0.009, bl = m.bl ?? 0.2;
    if (hs === 'r') g.cz(hh / 2, hl, 0, by, hz, hcol, hmat);
    else if (hs === 'b') b(rw + 0.004, hh, hl, 0, by - 0.006, hz, hcol, hmat);
    else if (hs === 's') { b(rw - 0.004, hh, hl, 0, by - 0.008, hz, hcol, hmat); b(rw - 0.01, hh * 0.5, hl * 0.2, 0, by - 0.02, z1 + hl * 1.02, hcol, hmat); }
    else if (hs === 'q') {
        b(rw - 0.006, hh - 0.012, hl, 0, by, hz, mc, mm);
        b(0.02, 0.008, hl, 0, by + hh / 2 - 0.004, hz, mc, mm); b(0.02, 0.008, hl, 0, by - hh / 2 + 0.004, hz, mc, mm);
        b(0.008, 0.02, hl, rw / 2 - 0.002, by, hz, mc, mm); b(0.008, 0.02, hl, -rw / 2 + 0.002, by, hz, mc, mm);
    } else if (hs === 'a') {
        b(rw - 0.002, hh * 0.7, hl, 0, by - 0.014, hz, hcol, hmat);
        g.cz(0.013, hl * 0.72, 0, by + 0.027, z1 + hl * 0.4, hcol, hmat);
    } else if (hs === 'f') b(rw, hh * 0.8, hl, 0, by - hh * 0.5, hz, hcol, hmat);
    else if (hs === 'h') { b(rw, hh * 0.6, hl, 0, by - hh * 0.36, hz, hcol, hmat); b(0.03, 0.012, hl, 0, by + 0.022, hz, mc, mm); }
    const bEnd = z1 + hl + bl;
    if (m.rot) {
        // a rotary gun: barrels round one axis, held by a clamp at the muzzle and one half way
        const n = m.rot, R = br * 2.6, bc = mc === BLK ? 0x2a2c30 : mc;
        for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; g.cz(br * 0.62, hl + bl, Math.cos(an) * R, by + Math.sin(an) * R, z1 + (hl + bl) / 2, bc, mm); }
        g.cz(R + br * 1.1, 0.014, 0, by, z1 + hl + bl - 0.006, mc, mm); g.cz(R + br * 1.1, 0.012, 0, by, z1 + hl + bl * 0.45, mc, mm);
        g.cz(br * 1.1, hl + bl, 0, by, z1 + (hl + bl) / 2, mc, mm);
    } else
    g.cz(br, hl + bl, 0, by, z1 + (hl + bl) / 2, mc === BLK ? 0x2a2c30 : mc, mm);
    if (m.flute) for (let i = 0; i < 4; i++) g.cz(br * 1.2, 0.012, 0, by, z1 + hl + bl * (0.15 + i * 0.2), BLK);
    if (m.gas) { const gy = m.gasY ?? 0.026; g.cz(0.0075, m.gas, 0, by + gy, z1 + m.gas / 2, mc, mm); b(0.014, Math.abs(gy) + 0.012, 0.018, 0, by + gy / 2, z1 + m.gas, mc, mm); }
    // a shotgun's magazine tube, pump and heat shield
    if (m.tube) {
        const tl = m.tube * (a.mag === 'ext' ? 1.34 : 1);
        g.cz(0.012, tl, 0, by - 0.028, z1 + tl / 2, mc, mm); g.cz(0.014, 0.014, 0, by - 0.028, z1 + tl, GREY);
        if (a.mag === 'ext') b(0.02, 0.05, 0.012, 0, by - 0.014, z1 + m.tube + 0.03, GREY);
    }
    if (m.pump) g.cz(0.025, m.pump[1], 0, by - 0.028, m.pump[0], a.stock === 'magpul' ? TAN : fc, a.stock === 'magpul' ? M_POLY : fm, 0.025, 8);
    if (m.heat) { b(0.034, 0.014, m.heat, 0, by + 0.016, z1 + 0.04 + m.heat / 2, mc, mm); for (let i = 0; i < 5; i++) b(0.035, 0.006, 0.02, 0, by + 0.018, z1 + 0.07 + i * (m.heat - 0.06) / 5, RUB, M_METAL); }
    // the muzzle
    let mz = bEnd;
    if (a.muzzle && a.muzzle !== 'none') mz = muzzleDevice(g, a, by, bEnd, m.tube ? 1.25 : br > 0.012 ? 1.6 : 1);
    else if (m.mz === 'h') { g.cz(0.012, 0.04, 0, by, bEnd + 0.02); mz += 0.04; }
    else if (m.mz === 'b') { b(0.03, 0.026, 0.045, 0, by, bEnd + 0.022, mc, mm); b(0.031, 0.008, 0.01, 0, by, bEnd + 0.014, RUB); b(0.031, 0.008, 0.01, 0, by, bEnd + 0.032, RUB); mz += 0.045; }
    else if (m.mz === 's') { g.cz(0.011, 0.022, 0, by, bEnd + 0.011, mc, mm, 0.011); b(0.02, 0.012, 0.012, 0, by + 0.006, bEnd + 0.024, mc, mm, 0.5); mz += 0.028; }
    else if (m.mz === 'k') { g.cz(0.014, 0.06, 0, by, bEnd + 0.03, mc, mm); g.cz(0.016, 0.012, 0, by, bEnd + 0.055, mc, mm); mz += 0.062; }
    else if (m.mz === 'c') { g.cz(0.012, 0.06, 0, by, bEnd + 0.03, mc, mm, 0.009); mz += 0.06; }
    else if (m.mz === 'B') { b(0.075, 0.045, 0.05, 0, by, bEnd + 0.03, mc, mm); b(0.05, 0.04, 0.04, 0, by, bEnd + 0.075, mc, mm); mz += 0.095; }
    // sights and what sits on top
    const hasOptic = a.optic && a.optic !== 'iron' && a.optic !== 'aug15';
    let railY = top, sightY = top + 0.03;
    const oz = m.oz ?? 0.035;
    const tp = m.tp;
    if (tp === 'rail') { b(0.022, 0.008, z1 - z0 - 0.02, 0, top + 0.004, (z0 + z1) / 2, mc === BLK ? GREY : mc, mm); railY = top + 0.008; }
    else if (tp === 'tube') { g.cz(0.013, hl + 0.05, 0, by + 0.031, z1 + hl / 2 - 0.01, mc, mm); if (hasOptic) { b(0.02, 0.008, 0.14, 0, top + 0.004, oz, GREY); railY = top + 0.008; } }
    else if (tp === 'cov') { b(rw - 0.008, 0.014, (z1 - z0) * 0.72, 0, top + 0.005, z0 + (z1 - z0) * 0.4, mc, mm); railY = top + 0.014; if (hasOptic) { b(0.01, 0.03, 0.1, rw / 2, top - 0.005, oz, GREY); b(0.022, 0.008, 0.12, 0, top + 0.016, oz, GREY); railY = top + 0.02; } }
    else if (tp === 'lmg') { b(rw + 0.006, 0.022, 0.2, 0, top + 0.011, 0.1, mc, mm); railY = top + 0.022; }
    else if (tp === 'g36' || tp === 'fam' || tp === 'carry' || tp === 'handle') {
        const len = tp === 'fam' ? 0.36 : tp === 'g36' ? 0.22 : tp === 'handle' ? 0.42 : 0.15;
        const hy = tp === 'fam' ? 0.07 : tp === 'handle' ? 0.04 : 0.05, zc = tp === 'fam' ? -0.05 : tp === 'handle' ? -0.02 : tp === 'g36' ? 0.05 : 0.02;
        if (tp === 'carry' && hasOptic) { b(0.022, 0.008, z1 - z0 - 0.02, 0, top + 0.004, (z0 + z1) / 2, GREY); railY = top + 0.008; }
        else {
            const [hc2, hm2] = tp === 'carry' ? [mc, mm] : [fc === WOOD ? mc : fc, fm];
            b(0.02, 0.014, len, 0, top + hy, zc, hc2, hm2);
            b(0.018, hy, 0.022, 0, top + hy / 2, zc - len / 2 + 0.012, hc2, hm2, tp === 'fam' ? -0.5 : 0); b(0.018, hy, 0.022, 0, top + hy / 2, zc + len / 2 - 0.012, hc2, hm2, tp === 'fam' ? 0.5 : 0);
            railY = top + hy + 0.007; sightY = railY + 0.012;
        }
    } else if (tp === 'aug') {
        if (hasOptic) { b(0.022, 0.008, 0.2, 0, top + 0.004, oz, GREY); railY = top + 0.008; }
        else { g.cz(0.018, 0.17, 0, top + 0.05, oz, fc, fm); b(0.016, 0.04, 0.02, 0, top + 0.02, oz - 0.06, fc, fm); b(0.016, 0.04, 0.02, 0, top + 0.02, oz + 0.06, fc, fm); g.cz(0.015, 0.003, 0, top + 0.05, oz + 0.087, GLASS, M_GLASS); sightY = top + 0.05; }
    } else if (tp === 'p90') { b(0.02, 0.02, 0.1, 0, top + 0.01, oz, fc, fm); railY = top + 0.02; }
    if (hasOptic || a.optic === 'ring') sightY = optic(g, a.optic, railY, oz);
    else {
        const rs = m.rs || 'n', rz = z0 + 0.035;
        if (rs === 'n' || rs === 'p') b(0.016, 0.014, 0.014, 0, railY + 0.007, rz, mc, mm);
        else if (rs === 'c' || rs === 'f') b(0.02, 0.03, 0.018, 0, railY + 0.015, rz, mc, mm);
        else if (rs === 'd') g.cy(0.012, 0.028, 0, railY + 0.014, rz, mc, mm);
        else if (rs === 'l') b(0.014, 0.01, 0.07, 0, top + 0.02, z1 - 0.01, mc, mm, -0.06);
    }
    if (!(hasOptic && (m.fs === 'f' || m.fs === 'b'))) {
        const fs = m.fs || 'n';
        if (fs === 'a') { b(0.012, 0.062, 0.03, 0, by + 0.035, z1 + hl + 0.012, mc, mm, -0.15); b(0.004, 0.02, 0.004, 0, by + 0.071, z1 + hl + 0.012, mc, mm); }
        else if (fs === 'k') { b(0.01, 0.05, 0.014, 0, by + 0.03, bEnd - 0.03, mc, mm); b(0.016, 0.012, 0.016, 0, by + 0.058, bEnd - 0.03, mc, mm); }
        else if (fs === 'h') { b(0.005, 0.03, 0.012, 0.013, by + 0.047, bEnd - 0.04, mc, mm); b(0.005, 0.03, 0.012, -0.013, by + 0.047, bEnd - 0.04, mc, mm); b(0.031, 0.005, 0.012, 0, by + 0.063, bEnd - 0.04, mc, mm); b(0.004, 0.02, 0.006, 0, by + 0.045, bEnd - 0.04, mc, mm); b(0.012, 0.03, 0.012, 0, by + 0.02, bEnd - 0.04, mc, mm); }
        else if (fs === 'p') { b(0.006, 0.024, 0.01, 0, by + br + 0.012, bEnd - 0.015, mc, mm); }
        else if (fs === 'b') b(0.004, 0.006, 0.004, 0, by + br + 0.003, bEnd - 0.01, WHITE, M_POLY);
        else if (fs === 'f') b(0.02, 0.03, 0.016, 0, railY + 0.015, z1 + hl - 0.03, mc, mm);
    }
    // the stock
    const st = m.st || ['tele', 0.25];
    const [scol, smat] = COL[st[2] || cc[1]];
    let stype = st[0];
    if (a.stock === 'magpul') stype = gp === 'w' ? 'magpulw' : 'magpul';
    stock(g, stype, st[1] || 0.25, z0, by, rw, rh, scol, smat, mc, mm);
    // bipod, carry handle, bolt handle, extras
    if (m.bp) { b(0.05, 0.03, 0.04, 0, by - 0.035, m.bp, mc, mm); g.cy(0.008, 0.27, 0.07, by - 0.15, m.bp + 0.02, GREY, M_METAL, 0.2, 0.42); g.cy(0.008, 0.27, -0.07, by - 0.15, m.bp + 0.02, GREY, M_METAL, 0.2, -0.42); }
    if (m.hd) { b(0.012, 0.012, 0.12, 0, top + 0.06, m.hd, mc, mm); b(0.012, 0.05, 0.012, 0, top + 0.03, m.hd - 0.054, mc, mm); b(0.012, 0.05, 0.012, 0, top + 0.03, m.hd + 0.054, mc, mm); }
    if (m.bolt !== undefined) { g.cx(0.006, 0.05, -rw / 2 - 0.02, by, m.bolt, mc, mm); g.cy(0.01, 0.02, -rw / 2 - 0.046, by - 0.012, m.bolt, mc, mm); }
    if (m.x) for (const e of m.x) { const [ec, em] = e[6] === 'f' ? [fc, fm] : e[6] === 'm' ? [mc, mm] : COL[e[6] || 'k']; b(e[0], e[1], e[2], e[3], e[4], e[5], ec, em, e[7] || 0); }
    const side = { x: rw / 2 - 0.004, y: by, z: hl > 0.12 ? z1 + hl * 0.72 : Math.min(bEnd - 0.05, z1 + 0.06) };
    const under = hl > 0.12 && !m.pump ? { y: by - hh / 2 - (hs === 'f' ? hh * 0.4 : 0.002), z: z1 + hl * 0.5 } : null;
    accessories(g, a, side, under, out);
    out.muzzle = { y: by, z: mz }; out.sightY = sightY; out.support = hl > 0.1 ? z1 + hl * 0.5 : m.pump ? m.pump[0] : z1 + 0.04;
    // where the hands go for a reload (game/reloads.js): the magazine (its base, and the well it goes into),
    // the charging handle or bolt, the loading port (shells), the feed cover (belts)
    out.reload = {
        kind: mtype === 'belt' ? 'belt' : m.tube ? 'tube' : m.bolt !== undefined ? 'bolt' : 'mag', mtype,
        mag: { y: mtop - mlen * 0.85, z: mzp, top: mtop }, charge: { y: by + rh * 0.35, z: m.bolt !== undefined ? m.bolt : z0 + 0.05 },
        port: { y: by - rh * 0.3, z: z1 - 0.04 }, cover: { y: top + 0.01, z: (z0 + z1) / 2 },
    };
}

// What is swung, poured, thrown and sprayed (the catalogue's melee weapons and tools):
// held by the grip at the origin, the business end along +z like a gun's barrel.
function handTool(g, m, out) {
    const b = g.b, t = m.t;
    const RED = 0xb3261c, YEL = 0xd8b020, GLS = 0x3d6b3a, CLOTH = 0xd9d2c0;
    let tip = 0.3, y = 0;
    if (t === 'bat') {
        g.cz(0.016, 0.3, 0, 0, 0.1, WOOD, M_WOOD, 0.02); g.cz(0.02, 0.34, 0, 0, 0.42, WOOD, M_WOOD, 0.034); g.cz(0.034, 0.2, 0, 0, 0.69, WOOD, M_WOOD, 0.03);
        g.cz(0.024, 0.02, 0, 0, -0.06, WOOD, M_WOOD); g.cz(0.019, 0.16, 0, 0, 0.03, RUB, M_POLY);
        tip = 0.79;
    } else if (t === 'knife') {
        b(0.022, 0.03, 0.11, 0, 0, 0, RUB, M_POLY); b(0.012, 0.06, 0.014, 0, 0, 0.062, GREY, M_METAL);
        b(0.004, 0.032, 0.13, 0, 0.002, 0.135, STEEL, M_BRIGHT); b(0.004, 0.024, 0.05, 0, 0.004, 0.215, STEEL, M_BRIGHT, 0.22); b(0.018, 0.026, 0.014, 0, 0, -0.06, GREY, M_METAL);
        tip = 0.24;
    } else if (t === 'crowbar') {
        g.cz(0.011, 0.56, 0, 0, 0.2, 0x2a3f8a, M_METAL); b(0.02, 0.012, 0.09, 0, -0.012, 0.515, 0x2a3f8a, M_METAL, 0.35);
        b(0.022, 0.012, 0.08, 0, 0.03, -0.1, 0x2a3f8a, M_METAL, -0.9); b(0.022, 0.012, 0.06, 0, 0.075, -0.1, 0x2a3f8a, M_METAL, -1.57); b(0.024, 0.008, 0.03, 0, -0.022, 0.56, STEEL, M_BRIGHT, 0.35);
        tip = 0.57;
    } else if (t === 'can') {
        // a jerry can hanging from the hand by its handle
        b(0.14, 0.3, 0.3, 0, -0.24, 0.1, RED, M_POLY); b(0.15, 0.02, 0.31, 0, -0.16, 0.1, 0x8f1d15, M_POLY); b(0.15, 0.02, 0.31, 0, -0.3, 0.1, 0x8f1d15, M_POLY);
        b(0.03, 0.03, 0.16, 0, -0.03, 0.08, RED, M_POLY); b(0.03, 0.07, 0.03, 0, -0.06, 0.01, RED, M_POLY); b(0.03, 0.07, 0.03, 0, -0.06, 0.16, RED, M_POLY);
        g.cz(0.022, 0.1, 0, -0.07, 0.27, YEL, M_POLY, 0.014); g.cy(0.026, 0.03, 0, -0.08, 0.2, BLK, M_POLY);
        tip = 0.32; y = -0.07;
    } else if (t === 'lighter') {
        b(0.012, 0.03, 0.055, 0, 0, 0.03, STEEL, M_BRIGHT); b(0.013, 0.031, 0.02, 0, 0, 0.066, STEEL, M_BRIGHT); b(0.008, 0.012, 0.012, 0, 0.006, 0.08, GREY, M_METAL);
        b(0.004, 0.008, 0.02, 0, 0.006, 0.095, 0xffb040, M_GLOW);
        tip = 0.1;
    } else if (t === 'bottle') {
        g.cz(0.036, 0.17, 0, 0, 0.05, GLS, M_GLASS); g.cz(0.034, 0.1, 0, 0, 0.02, 0xb89a3a, M_GLASS); g.cz(0.036, 0.04, 0, 0, 0.155, GLS, M_GLASS, 0.014); g.cz(0.014, 0.07, 0, 0, 0.21, GLS, M_GLASS);
        b(0.02, 0.02, 0.07, 0, 0, 0.27, CLOTH, M_WOOD, 0.3); b(0.016, 0.016, 0.05, 0, 0.012, 0.31, 0xffa030, M_GLOW, 0.5);
        tip = 0.3;
    } else if (t === 'spray') {
        g.cz(0.03, 0.17, 0, 0, 0.05, 0x2e6fd0, M_BRIGHT); g.cz(0.031, 0.03, 0, 0, 0.05, WHITE, M_POLY); g.cz(0.024, 0.02, 0, 0, 0.145, STEEL, M_BRIGHT);
        g.cz(0.012, 0.03, 0, 0, 0.17, WHITE, M_POLY); b(0.008, 0.014, 0.008, 0, 0.012, 0.175, RED, M_POLY);
        tip = 0.18;
    } else if (EX_HAND[t]) {
        // what is thrown and placed (game/ordnance.js)
        const r = EX_HAND[t](g, b);
        tip = r[0]; y = r[1] || 0;
    } else {
        // lock picks: a tension wrench and a rake
        b(0.004, 0.012, 0.13, 0.006, 0, 0.06, STEEL, M_BRIGHT); b(0.004, 0.012, 0.03, 0.006, 0.012, 0.12, STEEL, M_BRIGHT, -1.2);
        b(0.003, 0.008, 0.15, -0.006, 0, 0.07, GREY, M_METAL); b(0.003, 0.012, 0.012, -0.006, 0.006, 0.14, GREY, M_METAL); b(0.016, 0.02, 0.05, 0, 0, -0.01, RUB, M_POLY);
        tip = 0.15;
    }
    out.muzzle = { y, z: tip }; out.sightY = 0.05; out.support = 0.1; out.hand = t;
}

// Grenades, charges and mines in the hand (and in flight or stuck where they were put:
// game/ordnance.js uses the same meshes). Each returns [tip, y].
const OD = 0x4c5638, OD2 = 0x3a4229, TANC = 0xc2ad84, REDL = 0xff2a1a, GRNL = 0x40ff60;
const EX_HAND = {
    frag: (g, b) => { g.cz(0.033, 0.075, 0, 0, 0.05, OD, M_POLY, 0.033, 12); g.cz(0.026, 0.014, 0, 0, 0.012, OD, M_POLY, 0.033, 12); g.cz(0.027, 0.014, 0, 0, 0.088, OD, M_POLY, 0.02, 12); g.cz(0.012, 0.02, 0, 0, 0.1, GREY, M_METAL); b(0.008, 0.012, 0.09, 0, 0.034, 0.06, GREY, M_METAL, 0.12); g.cx(0.011, 0.003, 0.016, 0.02, 0.112, STEEL, M_BRIGHT); return [0.12]; },
    pipe: (g, b) => { g.cz(0.022, 0.2, 0, 0, 0.08, GREY, M_METAL, 0.022, 10); g.cz(0.027, 0.024, 0, 0, -0.02, STEEL, M_BRIGHT, 0.027, 8); g.cz(0.027, 0.024, 0, 0, 0.18, STEEL, M_BRIGHT, 0.027, 8); b(0.003, 0.003, 0.05, 0, 0.012, 0.21, 0xd8c890, M_WOOD, -0.5); b(0.006, 0.006, 0.006, 0, 0.03, 0.23, 0xffa030, M_GLOW); return [0.22]; },
    can18: (g, b) => { g.cz(0.031, 0.13, 0, 0, 0.06, 0x56604a, M_POLY, 0.031, 12); g.cz(0.032, 0.025, 0, 0, 0.1, 0xe8e8d8, M_POLY, 0.032, 12); g.cz(0.014, 0.02, 0, 0, 0.135, GREY, M_METAL); b(0.008, 0.01, 0.11, 0, 0.034, 0.07, GREY, M_METAL); return [0.15]; },
    stun: (g, b) => { g.cz(0.025, 0.12, 0, 0, 0.06, 0x30343a, M_METAL, 0.025, 12); for (const z of [0.03, 0.06, 0.09]) g.cz(0.026, 0.008, 0, 0, z, 0x111111, M_POLY, 0.026, 12); g.cz(0.012, 0.02, 0, 0, 0.13, GREY, M_METAL); b(0.008, 0.01, 0.1, 0, 0.028, 0.07, STEEL, M_BRIGHT); return [0.14]; },
    gascan: (g, b) => { g.cz(0.031, 0.13, 0, 0, 0.06, 0x8a8f94, M_METAL, 0.031, 12); g.cz(0.032, 0.02, 0, 0, 0.09, 0xb3261c, M_POLY, 0.032, 12); g.cz(0.014, 0.02, 0, 0, 0.135, GREY, M_METAL); b(0.008, 0.01, 0.11, 0, 0.034, 0.07, GREY, M_METAL); return [0.15]; },
    c4: (g, b) => { b(0.075, 0.04, 0.14, 0, 0, 0.06, TANC, M_POLY); b(0.077, 0.006, 0.1, 0, 0.0, 0.06, 0x3a3a3a, M_POLY); b(0.03, 0.016, 0.03, 0, 0.026, 0.06, BLK, M_POLY); b(0.008, 0.006, 0.008, 0.006, 0.036, 0.06, REDL, M_GLOW); b(0.004, 0.004, 0.06, -0.012, 0.024, 0.1, 0xc02020, M_POLY); b(0.004, 0.004, 0.06, 0.012, 0.024, 0.1, 0x2040c0, M_POLY); return [0.14]; },
    sticky: (g, b) => { b(0.08, 0.035, 0.08, 0, 0, 0.04, 0x262a30, M_POLY); b(0.082, 0.012, 0.06, 0, 0.006, 0.04, 0xb3261c, M_POLY); b(0.012, 0.008, 0.012, 0, 0.022, 0.04, GRNL, M_GLOW); return [0.09]; },
    mine: (g, b) => { g.cy(0.085, 0.035, 0, -0.01, 0.07, OD, M_POLY); g.cy(0.06, 0.012, 0, 0.012, 0.07, OD2, M_POLY); b(0.012, 0.01, 0.012, 0, 0.022, 0.07, REDL, M_GLOW); return [0.16]; },
    satchel: (g, b) => { b(0.2, 0.14, 0.09, 0, -0.1, 0.06, OD, M_WOOD); b(0.2, 0.05, 0.095, 0, -0.04, 0.06, OD2, M_WOOD); b(0.03, 0.08, 0.01, 0, 0.0, 0.06, OD2, M_WOOD); b(0.03, 0.02, 0.02, 0.06, -0.06, 0.11, BLK, M_POLY); b(0.01, 0.008, 0.008, 0.06, -0.048, 0.12, REDL, M_GLOW); return [0.12, -0.08]; },
    // the detonator: a phone-sized remote with an aerial
    remote: (g, b) => { b(0.05, 0.016, 0.1, 0, 0, 0.05, 0x2a2d33, M_POLY); b(0.03, 0.004, 0.022, 0, 0.009, 0.07, 0xb3261c, M_POLY); b(0.008, 0.004, 0.008, 0.014, 0.009, 0.03, GRNL, M_GLOW); g.cz(0.003, 0.08, 0.016, 0, 0.13, BLK, M_POLY); return [0.17]; },
};

// Launchers (game/ordnance.js): the RPG-7 with its warhead, the homing launcher's fat
// tube and sight box, the M32's six-round cylinder.
function launcher(g, m, a, out) {
    const b = g.b, t = m.t;
    if (t === 'rpg') {
        g.cz(0.032, 0.95, 0, 0.07, 0.0, OD2, M_METAL, 0.032, 12);
        g.cz(0.045, 0.14, 0, 0.07, -0.52, OD2, M_METAL, 0.032, 12);            // the venturi at the back
        b(0.07, 0.07, 0.22, 0, 0.07, 0.05, WOOD, M_WOOD);                        // the wooden heat guard
        g.cz(0.035, 0.12, 0, 0.07, 0.5, 0x5a6248, M_POLY, 0.035, 10);           // the rocket's tail
        g.cz(0.05, 0.12, 0, 0.07, 0.62, 0x5a6248, M_POLY, 0.05, 12);            // the warhead
        g.cz(0.05, 0.14, 0, 0.07, 0.75, 0x5a6248, M_POLY, 0.012, 12);
        b(0.024, 0.09, 0.03, 0, -0.01, 0.0, BLK, M_POLY, -0.25); b(0.024, 0.09, 0.03, 0, -0.01, 0.2, BLK, M_POLY, -0.15);     // two pistol grips
        b(0.016, 0.05, 0.05, 0.03, 0.12, 0.12, BLK, M_METAL);                     // the sight
        out.muzzle = { y: 0.07, z: 0.82 }; out.sightY = 0.12; out.support = 0.2;
    } else if (t === 'homing') {
        g.cz(0.058, 1.1, 0, 0.08, 0.02, 0x4a4e44, M_POLY, 0.058, 14);
        g.cz(0.064, 0.05, 0, 0.08, 0.56, BLK, M_POLY, 0.064, 14); g.cz(0.064, 0.05, 0, 0.08, -0.52, BLK, M_POLY, 0.064, 14);
        b(0.06, 0.07, 0.16, 0.08, 0.1, 0.08, 0x30343a, M_METAL); b(0.05, 0.05, 0.004, 0.08, 0.1, 0.002, GLASS, M_GLASS);   // the seeker's sight box
        b(0.024, 0.1, 0.035, 0, -0.03, 0.0, BLK, M_POLY, -0.2); b(0.03, 0.03, 0.12, 0, 0.0, 0.2, BLK, M_POLY);
        b(0.006, 0.006, 0.006, 0.08, 0.14, 0.1, GRNL, M_GLOW);
        out.muzzle = { y: 0.08, z: 0.58 }; out.sightY = 0.16; out.support = 0.25;
    } else {
        g.cz(0.068, 0.17, 0, 0.03, 0.02, 0x2b2d33, M_METAL, 0.068, 14);          // the cylinder
        for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3; g.cz(0.02, 0.172, Math.cos(an) * 0.045, 0.03 + Math.sin(an) * 0.045, 0.02, 0x14161a, M_METAL); }
        g.cz(0.026, 0.32, 0, 0.075, 0.27, 0x2b2d33, M_METAL); b(0.05, 0.05, 0.2, 0, 0.075, 0.24, 0x4c5638, M_POLY);
        b(0.03, 0.03, 0.3, 0, 0.11, 0.12, BLK, M_METAL); b(0.028, 0.1, 0.03, 0, -0.06, -0.1, BLK, M_POLY, -0.2);
        b(0.04, 0.05, 0.26, 0, 0.0, -0.28, 0x2b2d33, M_POLY); b(0.03, 0.09, 0.04, 0, -0.02, 0.3, BLK, M_POLY);
        out.muzzle = { y: 0.075, z: 0.44 }; out.sightY = 0.14; out.support = 0.3;
    }
    out.reload = { kind: 'mag', mtype: 'box', mag: { y: 0.0, z: 0.05, top: 0.07 }, charge: { y: 0.08, z: 0.0 }, port: { y: 0.05, z: 0.3 }, cover: { y: 0.1, z: 0.0 } };
    void a;
}

// The list of parts for a gun (an entry of the catalogue) with these attachments, and
// where things are on it (unscaled): muzzle, line of sight, the laser's and the light's lens.
export function gunParts(gun, att) {
    const a = { ...partsOf(gun), ...(att || {}) };
    const g = maker();
    const out = { P: g.P, muzzle: { y: 0.04, z: 0.2 }, sightY: 0.06, laser: null, light: null, support: 0.2 };
    const m = gun.mesh || {};
    if (gun.melee) handTool(g, m, out);
    else if (m.t === 'rpg' || m.t === 'homing' || m.t === 'mgl') launcher(g, m, a, out);
    else if (m.t === 'pistol') pistol(g, m, a, out);
    else if (m.t === 'revolver') revolver(g, m, a, out);
    else longGun(g, m, a, out);
    if (a.fin && gunHooks.finish) gunHooks.finish(gun, a, out);      // finishes from a body shop or the gunsmith (gunfinish.js)
    return out;
}

export function gunGeometry(spec) {
    const S = GUN_SCALE, parts = [];
    for (const p of spec.P) {
        if (p.k === 'b') parts.push(box(p.w * S, p.h * S, p.d * S, p.col, p.x * S, p.y * S, p.z * S, p.m, p.rx));
        else if (p.k === 'cz') parts.push(cyl(p.r * S, p.len * S, p.col, p.x * S, p.y * S, p.z * S, p.m, p.seg, Math.PI / 2, 0, 0, p.r2 * S));
        else if (p.k === 'cy') parts.push(cyl(p.r * S, p.len * S, p.col, p.x * S, p.y * S, p.z * S, p.m, 8, p.rx, 0, p.rz));
        else parts.push(cyl(p.r * S, p.len * S, p.col, p.x * S, p.y * S, p.z * S, p.m, 14, 0, 0, Math.PI / 2));
    }
    return merge(parts);
}

let sharedMat = null;
export function gunMaterial() {
    if (!sharedMat) {
        sharedMat = hintedMaterial();
        sharedMat.userData.uNight.value = 1;     // the glowing bits (dot, laser lens) always glow
    }
    return sharedMat;
}

// The gun seen from its left side, muzzle to the right, drawn to fit the box
// (x, y, w, h) of a 2D canvas.
export function drawGun(ctx, spec, x, y, w, h, color = '#f4f8ff') {
    let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    const polys = [];
    for (const p of spec.P) {
        let pts;
        if (p.k === 'cx') pts = { c: [p.z, p.y, p.r] };
        else {
            const hd = (p.k === 'b' ? p.d : p.k === 'cz' ? p.len : p.r * 2) / 2, hh = (p.k === 'b' ? p.h : p.k === 'cz' ? p.r * 2 : p.len) / 2;
            const hf = p.k === 'cz' ? p.r2 : hh;      // a taper: the front end of a cone
            const rx = p.rx || 0, c = Math.cos(rx), s = Math.sin(rx);
            const cs = p.k === 'cz' ? [[-hd, -hh], [hd, -hf], [hd, hf], [-hd, hh]] : [[-hd, -hh], [hd, -hh], [hd, hh], [-hd, hh]];
            pts = cs.map(([dz, dy]) => [p.z + dy * s + dz * c, p.y + dy * c - dz * s]);
        }
        polys.push(pts);
        const each = pts.c ? [[pts.c[0] - pts.c[2], pts.c[1] - pts.c[2]], [pts.c[0] + pts.c[2], pts.c[1] + pts.c[2]]] : pts;
        for (const [zz, yy] of each) { z0 = Math.min(z0, zz); z1 = Math.max(z1, zz); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
    }
    const k = Math.min(w / (z1 - z0), h / (y1 - y0));
    const ox = x + (w - (z1 - z0) * k) / 2 - z0 * k, oy = y + (h + (y1 - y0) * k) / 2 + y0 * k;
    ctx.fillStyle = color;
    const path = (pts) => {
        ctx.beginPath();
        if (pts.c) ctx.arc(ox + pts.c[0] * k, oy - pts.c[1] * k, pts.c[2] * k, 0, Math.PI * 2);
        else pts.forEach(([zz, yy], i) => (i ? ctx.lineTo(ox + zz * k, oy - yy * k) : ctx.moveTo(ox + zz * k, oy - yy * k)));
        ctx.fill();
    };
    for (const pts of polys) path(pts);
    // a gun with a finish: its finished parts in their colours over the outline
    if (spec.fin) {
        const a0 = ctx.globalAlpha;
        ctx.globalAlpha = a0 * 0.8;
        spec.P.forEach((p, i) => { if (p.tint) { ctx.fillStyle = p.tint; path(polys[i]); } });
        ctx.globalAlpha = a0;
    }
}

// An open hand for the "unarmed" sector of the wheel.
export function drawFist(ctx, x, y, w, h, color = '#f4f8ff') {
    const s = Math.min(w, h) / 2, cx = x + w / 2, cy = y + h / 2;
    ctx.fillStyle = color;
    // (roundRect is missing from older Safari: plain corners there)
    const rr = (px, py, pw, ph, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, r); else ctx.rect(px, py, pw, ph); ctx.fill(); };
    rr(cx - s * 0.55, cy - s * 0.25, s * 1.0, s * 0.95, s * 0.2);
    for (let i = 0; i < 4; i++) rr(cx - s * 0.55 + i * s * 0.26, cy - s * 0.62, s * 0.22, s * 0.5, s * 0.1);
    rr(cx + s * 0.38, cy - s * 0.05, s * 0.3, s * 0.55, s * 0.12);
}

void THREE;
