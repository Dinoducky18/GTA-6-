// Wheels: a tyre with a real section (bead, bulging sidewall, rounded shoulder, a tread
// with grooves and blocks, lettering on the sidewall) round a rim with a barrel, a lip, a
// hub with wheel nuts and one of eighteen designs; a ventilated brake disc sits behind
// the spokes. The caliper and the suspension are separate pieces because they do not
// turn with the wheel.
//
// The axle is the x axis and the outer face looks towards +x.

import * as THREE from 'three';
import { part, merge, box, cyl } from '../core/geom.js';
import { LAMPK, code, Bucket, tube, hexCol } from './carkit.js';
import { TYRE_RECT } from './cardecals.js';
import { MINI } from '../core/edition.js';

const RUBBER = [0, 0.88, 0, 0], STEEL = [0, 0.35, 0.9, 0], DARK = [0, 0.6, 0.4, 0], TREAD = [0, 0.92, 0, code(LAMPK.TREAD)];
export const RIM_DESIGNS = ['five', 'five2', 'six', 'seven', 'ten', 'multi', 'mesh', 'turbine', 'blade', 'dish', 'tele', 'minilite', 'wire', 'aero', 'steel', 'steelie', 'cap', 'truck'];
const ALIAS = { split: 'five2', classic: 'steel' };
// what the tuning garage calls them
export const RIM_NAMES = { five: 'five-spoke', five2: 'split five-spoke', six: 'six-spoke', seven: 'seven-spoke', ten: 'ten-spoke', multi: 'multi-spoke', mesh: 'cross-lace mesh', turbine: 'turbine', blade: 'Y-spoke', dish: 'deep dish', tele: 'teledial', minilite: 'eight-spoke rally', wire: 'wire', aero: 'aero disc', steel: 'steel with hub cap', steelie: 'bare steel', cap: 'wheel cover', truck: 'truck steel' };
const TAU = Math.PI * 2;

// how much of the wheel's radius is rim
function rimShare(rim, r, w) {
    if (rim === 'truck') return 0.56;
    if (rim === 'steel' || rim === 'steelie' || rim === 'wire' || rim === 'minilite' || rim === 'cap') return 0.63;
    if (r > 0.45) return 0.58;
    return w > 0.29 ? 0.75 : w > 0.25 ? 0.72 : 0.69;
}

// one vertex of the tyre: a point of the section (radius, axial) and its normal turned to the angle whose cos and sin are c, sn
function tv(bk, pt, nn, c, sn, along, col, mat, tr) { bk.v(pt[1], pt[0] * c, pt[0] * sn, nn[1], nn[0] * c, nn[0] * sn, col, mat, tr ? along : 0, tr ? pt[1] : 0); }

// The tyre: a section swept round the axle. The tread carries uv (along and across, in
// metres) for the shader's block pattern; the sidewall carries lettering.
function tyre(bk, r, w, ri, seg, burst, letters) {
    const hw = w / 2, sh = Math.min(0.32 * w, (r - ri) * 0.55), bulge = burst ? 0.03 : 0.013;
    const prof = [];    // [radius, axial, tread]
    const V = (rad, ax, tr = 0) => prof.push([rad, ax, tr]);
    // (round 20) the sidewall as a curve (three points) rather than one crease, so it bulges like a real tyre's
    V(ri - 0.006, -hw * 0.8); V(ri + 0.01, -hw * 0.9);
    for (const f of MINI ? [0.5] : [0.22, 0.5, 0.78]) V(ri + (r - ri) * f, -hw - bulge * Math.sin(f * Math.PI) - (f < 0.5 ? (0.5 - f) * -0.01 : 0));
    for (let k = 0; k <= 4; k++) { const a = (k / 4) * Math.PI / 2; V(r - sh + Math.sin(a) * sh, -hw + sh - Math.cos(a) * sh, k === 4 ? 1 : 0); }
    const tw = hw - sh;
    if (seg > 14) for (const g of [-0.62, -0.2, 0.2, 0.62]) { const c = g * tw; V(r, c - 0.011, 1); V(r - 0.009, c - 0.007, 1); V(r - 0.009, c + 0.007, 1); V(r, c + 0.011, 1); }
    for (let k = 0; k <= 4; k++) { const a = (k / 4) * Math.PI / 2; V(r - sh + Math.cos(a) * sh, hw - sh + Math.sin(a) * sh, k === 0 ? 1 : 0); }
    for (const f of MINI ? [0.5] : [0.78, 0.5, 0.22]) V(ri + (r - ri) * f, hw + bulge * Math.sin(f * Math.PI) + (f < 0.5 ? (0.5 - f) * -0.01 : 0));
    V(ri + 0.01, hw * 0.9); V(ri - 0.006, hw * 0.8);
    const n = prof.length, col = [0.07, 0.07, 0.072];
    // normals of the section
    const nrm = prof.map((p, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)]; const dr = b[0] - a[0], da = b[1] - a[1], l = Math.hypot(dr, da) || 1; return [-da / l, dr / l]; });   // [radial, axial]
    for (let s = 0; s < seg; s++) {
        const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        for (let i = 0; i < n - 1; i++) {
            const p = prof[i], q = prof[i + 1], tr = p[2] && q[2], mat = tr ? TREAD : RUBBER;
            // (round 28: written straight out, the same six vertices A C B B C D; the four eight-number arrays and the list a
            // quad were most of the garbage of a new wheel shape, about a megabyte a wheel)
            const np = nrm[i], nq = nrm[i + 1];
            tv(bk, p, np, c0, s0, a0 * r, col, mat, tr); tv(bk, p, np, c1, s1, a1 * r, col, mat, tr); tv(bk, q, nq, c0, s0, a0 * r, col, mat, tr);
            tv(bk, q, nq, c0, s0, a0 * r, col, mat, tr); tv(bk, p, np, c1, s1, a1 * r, col, mat, tr); tv(bk, q, nq, c1, s1, a1 * r, col, mat, tr);
        }
    }
    // lettering round the outer sidewall, twice round
    if (letters && !burst) {
        const rm = ri + (r - ri) * 0.52, hh = Math.min(0.016, (r - ri) * 0.16), x = hw + bulge * 0.9 + 0.0015, m = [0, 0.8, 0, LAMPK.DECAL], c = [0.5, 0.5, 0.5];
        const N = 40;
        for (let s = 0; s < N; s++) {
            const a0 = (s / N) * TAU, a1 = ((s + 1) / N) * TAU;
            // (round 20) the text runs clockwise as seen from outside, so it reads the right way round at the top
            const u0 = TYRE_RECT[2] - (TYRE_RECT[2] - TYRE_RECT[0]) * ((s / N * 2) % 1), u1 = u0 - (TYRE_RECT[2] - TYRE_RECT[0]) * (2 / N);
            const q = (a, rr, u, v) => [x, Math.cos(a) * rr, Math.sin(a) * rr, u, v];
            const A = q(a0, rm - hh, u0, TYRE_RECT[1]), B = q(a1, rm - hh, u1, TYRE_RECT[1]), C = q(a1, rm + hh, u1, TYRE_RECT[3]), D = q(a0, rm + hh, u0, TYRE_RECT[3]);
            for (const v of [A, B, C, A, C, D]) bk.v(v[0], v[1], v[2], 1, 0, 0, c, m, v[3], v[4]);
        }
    }
}

const cache = new Map();
// detail: 0 full, 1 instanced near, 2 simple
// rimK: the rim one size up (above 1, a lower tyre) or down (a body shop's wheel size)
export function buildWheel(r, w, rimName = 'five', rimColor = 0xc8ccd0, detail = 0, burst = false, rimK = 1) {
    const rim = ALIAS[rimName] || (RIM_DESIGNS.includes(rimName) ? rimName : 'five');
    const key = `${r.toFixed(3)}|${w.toFixed(3)}|${rim}|${rimColor}|${detail}|${burst ? 1 : 0}${rimK !== 1 ? '|' + rimK : ''}`;
    if (cache.has(key)) return cache.get(key);
    const parts = [];
    const ri = r * Math.min(0.86, rimShare(rim, r, w) * rimK);
    const rt = burst ? r * 0.9 : r;
    if (detail >= 2) {
        parts.push(cyl(r, w, 0x141414, 0, 0, 0, RUBBER, 12, 0, 0, Math.PI / 2));
        parts.push(cyl(ri, 0.02, rimColor, w / 2 + 0.004, 0, 0, [0, 0.25, 0.9, 0], 10, 0, 0, Math.PI / 2));
        parts.push(cyl(ri * 0.55, 0.02, 0x222222, w / 2 + 0.008, 0, 0, DARK, 8, 0, 0, Math.PI / 2));
        const g2 = merge(parts);
        cache.set(key, g2);
        return g2;
    }
    const full = detail === 0;
    const seg = full ? (MINI ? 30 : 36) : 12;      // (traffic close by: twelve sides are enough at the distances it is seen from)
    const bk = new Bucket();
    tyre(bk, rt, w, ri, seg, burst, full);
    parts.push(bk.geometry());
    const painted = rim === 'steelie' || rim === 'truck';
    const RM = rim === 'steel' || rim === 'cap' ? [0, 0.4, 0.7, 0] : painted ? [0, 0.5, 0.5, 0] : [0, 0.16, 0.95, 0];
    const rc = rim === 'steelie' ? 0x18181a : rimColor;
    const deep = rim === 'dish' ? 0.11 : rim === 'truck' ? 0.1 : rim === 'steel' || rim === 'steelie' ? 0.05 : 0.035;
    const face = w / 2 - deep;       // where the spokes meet the rim
    // barrel (seen from outside through the spokes: its inside), lip
    const barrel = new THREE.CylinderGeometry(ri, ri, w * 0.86, seg, 1, true);
    barrel.scale(-1, 1, 1);          // inside out
    parts.push(part(barrel, 0x33353a, 0, 0, 0, 0, 0, Math.PI / 2, [0, 0.4, 0.8, 0]));
    const lipCol = rim === 'dish' || rim === 'mesh' || rim === 'wire' ? 0xdfe2e6 : rc, lipMat = rim === 'dish' || rim === 'mesh' || rim === 'wire' ? [0, 0.06, 1, 0] : RM;
    parts.push(part(new THREE.TorusGeometry(ri, 0.013, 5, seg), lipCol, w / 2 - 0.012, 0, 0, 0, Math.PI / 2, 0, lipMat));
    if (deep > 0.06) {
        // the stepped lip of a deep dish
        const lip = new THREE.CylinderGeometry(ri, ri * 0.94, deep - 0.012, seg, 1, true);
        lip.scale(-1, 1, 1);
        parts.push(part(lip, lipCol, w / 2 - deep / 2 - 0.006, 0, 0, 0, 0, Math.PI / 2, lipMat));
    }
    // brake disc behind the spokes: a vented rotor on a hat
    const dr = ri * (rim === 'truck' ? 0.7 : 0.84);
    parts.push(cyl(dr, 0.026, 0x8a8d92, face - 0.075, 0, 0, STEEL, seg, 0, 0, Math.PI / 2));
    parts.push(cyl(dr * 0.52, 0.06, 0x2a2a2c, face - 0.05, 0, 0, DARK, 12, 0, 0, Math.PI / 2));
    if (full) parts.push(part(new THREE.TorusGeometry(dr * 0.76, 0.004, 3, seg), 0x3a3c40, face - 0.061, 0, 0, 0, Math.PI / 2, 0, DARK, 1, 1, 1));
    // a spoke: a tapered bar from r0 to r1 (shares of the rim's radius), leaning by `sweep`, set back by d0 at the hub and d1 at the rim
    const spoke = (a, w0, w1, r0 = 0.16, r1 = 1, thick = 0.028, sweep = 0, d0 = 0.02, d1 = 0, col = rc, mat = RM) => {
        const len = ri * (r1 - r0) - (r1 >= 1 ? 0.006 : 0), c = ri * r0 + len / 2;
        const g = new THREE.BoxGeometry(thick, 1, len);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const t = (p.getZ(i) / len) + 0.5; p.setY(i, p.getY(i) * (w0 + (w1 - w0) * t) * ri); p.setX(i, p.getX(i) - d0 * (1 - t) - d1 * t); }
        g.translate(0, 0, c);
        g.rotateX(-(a + sweep));
        g.computeVertexNormals();
        parts.push(part(g, col, face, 0, 0, 0, 0, 0, mat));
    };
    const hub = (rad, colr = rc, mt = RM, x = 0.012, h = 0.05) => parts.push(cyl(ri * rad, h, colr, face + x - (rim === 'dish' ? 0.03 : 0), 0, 0, mt, 14, 0, 0, Math.PI / 2));
    const nuts = (n, rad) => { if (full) for (let k = 0; k < n; k++) { const a = (k / n) * TAU + 0.3; parts.push(cyl(0.0105, 0.022, 0x9a9da2, face + 0.03 - (rim === 'dish' ? 0.03 : 0), Math.sin(a) * ri * rad, Math.cos(a) * ri * rad, STEEL, 6, 0, 0, Math.PI / 2)); } };
    const holes = (n, rad, size, x = 0.004) => { for (let k = 0; k < n; k++) { const a = k / n * TAU; parts.push(cyl(ri * size, 0.012, 0x08080a, face + x, Math.sin(a) * ri * rad, Math.cos(a) * ri * rad, [0, 0.8, 0, 0], full ? 10 : 6, 0, 0, Math.PI / 2)); } };
    const disc = (rad, colr, mt, x = 0, h = 0.018) => parts.push(cyl(ri * rad, h, colr, face + x, 0, 0, mt, seg, 0, 0, Math.PI / 2));
    switch (rim) {
        case 'five': for (let k = 0; k < 5; k++) spoke(k / 5 * TAU, 0.2, 0.3, 0.14, 1, 0.032, 0, 0.03); hub(0.2); nuts(5, 0.3); break;
        case 'five2': for (let k = 0; k < 5; k++) for (const o of [-0.17, 0.17]) spoke(k / 5 * TAU + o, 0.085, 0.1, 0.2, 1, 0.028, -o * 0.6, 0.03); hub(0.24); nuts(5, 0.32); break;
        case 'six': for (let k = 0; k < 6; k++) spoke(k / 6 * TAU, 0.24, 0.3, 0.2, 1, 0.04, 0, 0.02); hub(0.26); nuts(6, 0.36); break;
        case 'seven': for (let k = 0; k < 7; k++) spoke(k / 7 * TAU, 0.15, 0.2, 0.16, 1, 0.03, 0, 0.03); hub(0.2); nuts(5, 0.3); break;
        case 'ten': for (let k = 0; k < 10; k++) spoke(k / 10 * TAU, 0.075, 0.1, 0.16, 1, 0.026, 0, 0.035); hub(0.2); nuts(5, 0.3); break;
        case 'multi': { const n = full ? 15 : 10; for (let k = 0; k < n; k++) spoke(k / n * TAU, 0.05, 0.075, 0.18, 1, 0.024, 0, 0.03); hub(0.22); nuts(5, 0.31); break; }
        case 'mesh': { const n = full ? 12 : 8; for (let k = 0; k < n; k++) { spoke(k / n * TAU, 0.045, 0.05, 0.24, 1, 0.02, 0.36, 0.02); spoke(k / n * TAU, 0.045, 0.05, 0.24, 1, 0.02, -0.36, 0.02); } hub(0.26, 0xb09030, [0, 0.3, 0.9, 0]); nuts(full ? 10 : 0, 0.2); break; }
        case 'turbine': { const n = full ? 9 : 7; for (let k = 0; k < n; k++) spoke(k / n * TAU, 0.13, 0.22, 0.2, 1, 0.026, 0.45, 0.03); hub(0.22); nuts(5, 0.31); break; }
        case 'blade': for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; spoke(a, 0.13, 0.11, 0.16, 0.58, 0.03, 0, 0.035, 0.012); for (const o of [-0.26, 0.26]) spoke(a + o * 0.52, 0.07, 0.085, 0.52, 1, 0.026, o * 0.9, 0.012, 0); } hub(0.2); nuts(5, 0.3); break;
        case 'dish': for (let k = 0; k < 5; k++) spoke(k / 5 * TAU, 0.2, 0.26, 0.16, 0.94, 0.03, 0, 0.02, 0, rc, RM); hub(0.2); nuts(5, 0.3); break;
        case 'tele': disc(0.97, rc, RM, -0.004); holes(5, 0.62, 0.17); hub(0.24, rc, RM, 0.01, 0.03); nuts(5, 0.34); break;
        case 'minilite': for (let k = 0; k < 8; k++) spoke(k / 8 * TAU, 0.2, 0.17, 0.3, 1, 0.034, 0, 0.012); hub(0.34); nuts(4, 0.2); break;
        case 'wire': { const n = full ? 24 : 12; for (let k = 0; k < n; k++) { spoke(k / n * TAU, 0.012, 0.012, 0.14, 1, 0.008, 0.5, 0.045, 0, 0xdfe2e6, [0, 0.1, 1, 0]); spoke(k / n * TAU, 0.012, 0.012, 0.1, 1, 0.008, -0.5, 0.01, 0, 0xdfe2e6, [0, 0.1, 1, 0]); } hub(0.16, 0xdfe2e6, [0, 0.06, 1, 0], 0.03, 0.08); if (full) for (const a of [0, Math.PI]) spoke(a, 0.07, 0.03, 0.05, 0.36, 0.014, 0, -0.07, -0.07, 0xdfe2e6, [0, 0.06, 1, 0]); break; }
        case 'aero': disc(0.97, rc, [0, 0.3, 0.8, 0], -0.002); for (let k = 0; k < 5; k++) spoke(k / 5 * TAU + 0.3, 0.035, 0.05, 0.4, 0.95, 0.004, 0.35, -0.012, -0.012, 0x08080a, [0, 0.8, 0, 0]); hub(0.2, 0x1a1a1c, DARK, 0.012, 0.03); break;
        case 'cap': disc(0.97, 0xc4c8cc, [0, 0.35, 0.7, 0], 0.004, 0.022); for (let k = 0; k < 8; k++) spoke(k / 8 * TAU, 0.05, 0.11, 0.42, 0.93, 0.004, 0.2, -0.018, -0.018, 0x0a0a0c, [0, 0.8, 0, 0]); hub(0.26, 0xb8bcc0, [0, 0.3, 0.8, 0], 0.016, 0.03); break;
        case 'truck': disc(0.97, rc, RM, -0.02, 0.03); holes(full ? 8 : 5, 0.72, 0.085, -0.004); hub(0.46, rc, RM, 0.01, 0.07); hub(0.22, 0x9a9da2, STEEL, 0.05, 0.08); nuts(10, 0.37); break;
        case 'steelie': disc(0.97, rc, RM, -0.01, 0.022); holes(full ? 10 : 6, 0.72, 0.07, 0.002); hub(0.3, 0x9a9da2, [0, 0.3, 0.9, 0], 0.006, 0.03); nuts(5, 0.2); break;
        default: {      // steel: a painted wheel with a chrome hub cap
            disc(0.97, 0x24262a, [0, 0.5, 0.6, 0], -0.01, 0.022); holes(8, 0.76, 0.075, 0.002);
            const cap = new THREE.SphereGeometry(ri * 0.52, 14, 5, 0, TAU, 0, Math.PI / 2);
            parts.push(part(cap, 0xd4d8dc, face, 0, 0, 0, 0, -Math.PI / 2, [0, 0.08, 1, 0], 1, 0.28, 1));
        }
    }
    const g = merge(parts);
    cache.set(key, g);
    return g;
}

// The caliper, fixed to the upright: it grips the disc at the back of the wheel.
const calCache = new Map();
export function buildCaliper(r, w, color = 0xc01818, rim = 'five') {
    const key = `${r.toFixed(3)}|${w.toFixed(3)}|${color}|${rim}`;
    if (calCache.has(key)) return calCache.get(key);
    const name = ALIAS[rim] || rim, ri = r * rimShare(name, r, w), deep = name === 'dish' ? 0.11 : name === 'truck' ? 0.1 : name === 'steel' || name === 'steelie' ? 0.05 : 0.035, face = w / 2 - deep;
    const dr = ri * 0.84, parts = [];
    // an arc of four blocks over the rear upper quarter of the disc
    for (let i = 0; i < 4; i++) {
        const a = -0.55 - i * 0.2;
        parts.push(box(0.075, dr * 0.3, dr * 0.2, color, face - 0.075, Math.cos(a) * dr * 0.84, Math.sin(a) * dr * 0.84, [0, 0.35, 0.3, 0], a));
    }
    const g = merge(parts);
    calCache.set(key, g);
    return g;
}

// What holds a wheel to the car, seen under it and through the arch: a lower arm, an
// upright, a coil spring over a damper, a track rod on a steered wheel, a drive shaft on a
// driven one (or a beam axle under a truck). Built round the hub (x outwards, as the
// wheel); the car swings it about the hub as the wheel rises and falls, so its inner ends
// stay with the body.
const susCache = new Map();
export function buildSuspension(r, w, { front = false, driven = false, beam = false, reach = 0.42 } = {}) {
    const key = `${r.toFixed(2)}|${w.toFixed(2)}|${front ? 1 : 0}|${driven ? 1 : 0}|${beam ? 1 : 0}|${reach.toFixed(2)}`;
    if (susCache.has(key)) return susCache.get(key);
    const parts = [], x0 = w / 2 - 0.14, xi = x0 - reach, ARM = [0, 0.5, 0.7, 0];
    parts.push(box(0.06, r * 0.75, 0.09, 0x2a2c30, x0, 0, 0, ARM));                                       // the upright
    if (beam) parts.push(tube([[x0, 0, 0], [xi - 0.2, 0, 0]], 0.05, 6, 0x1c1c1e, ARM));                  // a beam axle
    else {
        parts.push(tube([[x0, -r * 0.32, 0], [xi, -r * 0.3, 0.17]], 0.018, 5, 0x1c1c1e, ARM), tube([[x0, -r * 0.32, 0], [xi, -r * 0.3, -0.17]], 0.018, 5, 0x1c1c1e, ARM));   // the lower wishbone
        parts.push(tube([[x0, r * 0.34, 0], [xi + 0.12, r * 0.36, 0.1]], 0.012, 4, 0x1c1c1e, ARM), tube([[x0, r * 0.34, 0], [xi + 0.12, r * 0.36, -0.1]], 0.012, 4, 0x1c1c1e, ARM));   // the upper one
    }
    // damper and coil spring
    const s0 = [x0 - 0.1, -r * 0.25, 0], s1 = [x0 - 0.2, r * 1.15, -0.02];
    parts.push(tube([s0, s1], 0.022, 6, 0x1a1a1c, [0, 0.4, 0.6, 0]));
    const coil = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * TAU * 5, cx = s0[0] + (s1[0] - s0[0]) * (0.3 + 0.6 * t), cy = s0[1] + (s1[1] - s0[1]) * (0.3 + 0.6 * t), cz = s0[2] + (s1[2] - s0[2]) * (0.3 + 0.6 * t); coil.push([cx + Math.cos(a) * 0.05, cy, cz + Math.sin(a) * 0.05]); }
    parts.push(tube(coil, 0.008, 4, front ? 0x202226 : 0x1a1a1c, [0, 0.4, 0.7, 0]));
    if (front) parts.push(tube([[x0, 0.02, 0.12], [xi, 0.03, 0.14]], 0.009, 4, 0x3a3c40, ARM));         // the track rod
    if (driven && !beam) {
        parts.push(tube([[x0, 0, 0], [xi - 0.05, 0.01, 0]], 0.016, 6, 0x4a4c50, STEEL));
        for (const x of [x0 - 0.06, xi + 0.02]) parts.push(cyl(0.04, 0.07, 0x0a0a0c, x, 0, 0, RUBBER, 8, 0, 0, Math.PI / 2, 0.022));      // the gaiters
    }
    const g = merge(parts);
    susCache.set(key, g);
    return g;
}
void hexCol;
