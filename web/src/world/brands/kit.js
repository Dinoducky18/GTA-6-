// (round 30, details) The shapes of the small branded things: crisp packets, cans, bottles, boxes, cups, paper bags,
// newspapers, sheets and panels, each with its label from the brand texture (atlas.js) on its front. Every function
// returns geometry parts in the form of core/geom.js (position, normal, colour, aMat, uv), to be merged into one
// geometry with geom.js merge(): a whole stocked shelf is one geometry, drawn once per kind of shelf.
//
// A part with no label samples the brand texture's white cell (its colour is its vertex colour), so plain parts and
// labelled ones share one material.
//
//   plain(part)                              the white cell's uv on a plain part (box(), cyl() of geom.js)
//   lbox(w, h, d, id, x, y, z, o)            a box with the label on its front (+z) and back; the sides in its edge colour
//   lcyl(r, h, id, x, y, z, o)               a cylinder with the label wrapped round (its middle facing +z)
//   chipBag, can, bottle, cereal, carton, cup, ffBag, bar, paper, sheet ...   (x, y, z: the foot; ry: turn about y)

import * as THREE from 'three';
import { part, box, cyl } from '../../core/geom.js';
import { cell, WHITE_UV, TONE } from './atlas.js';
import { MINI } from '../../core/edition.js';

const MAT = [0, 0.6, 0, 0], FOIL = [0, 0.35, 0.4, 0], METAL = [0, 0.32, 0.35, 0], GLOSS = [0, 0.15, 0, 0];
const BOXG = new THREE.BoxGeometry(1, 1, 1);
const BAGG = new THREE.BoxGeometry(1, 1, 1, 1, 2, 1);
const CYLG = new Map();
const cylg = (seg, top = 1, open = false) => { const k = seg + ':' + top + ':' + open; let g = CYLG.get(k); if (!g) { g = new THREE.CylinderGeometry(top, 1, 1, seg, 1, open); CYLG.set(k, g); } return g; };

export function plain(g) {
    const uv = g.attributes.uv.array;
    for (let i = 0; i < uv.length; i += 2) { uv[i] = WHITE_UV[0]; uv[i + 1] = WHITE_UV[1]; }
    return g;
}
export const pbox = (...a) => plain(box(...a));
export const pcyl = (...a) => plain(cyl(...a));

// the label on the faces looking along z; every other face a thin strip at the cell's left edge (its edge colour)
function mapBox(g, id, back = true) {
    const [u0, v0, u1, v1] = cell(id), nor = g.attributes.normal.array, uv = g.attributes.uv.array, n = uv.length / 2;
    const su = u0 + (u1 - u0) * 0.04, sv = (v0 + v1) / 2;
    for (let i = 0; i < n; i++) {
        const nz = nor[i * 3 + 2];
        if (nz > 0.5 || (back && nz < -0.5)) { uv[i * 2] = u0 + uv[i * 2] * (u1 - u0); uv[i * 2 + 1] = v0 + uv[i * 2 + 1] * (v1 - v0); }
        else { uv[i * 2] = su; uv[i * 2 + 1] = sv; }
    }
    return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
// built standing at the origin (labels worked out there), then turned and moved into place
function place(g, x, y, z, rx, ry, rz) {
    if (!rx && !ry && !rz && !x && !y && !z) return g;
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0, 'YXZ')), _one);
    g.applyMatrix4(_m);
    return g;
}
export function lbox(w, h, d, id, x, y, z, o = {}) {
    // (o.lie: lying on its back, the label facing up: built round its middle, laid down, its foot on y)
    const g = part(o.bag ? BAGG : BOXG, o.col ?? 0xffffff, 0, o.lie ? 0 : h / 2, 0, 0, 0, 0, o.mat || MAT, w, h, d);
    if (o.bag) {
        // a packet: pinched flat at its top and bottom seams, full in the middle
        const p = g.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) { const ly = p[i + 1] / h + (o.lie ? 0.5 : 0); if (ly < 0.02 || ly > 0.98) p[i + 2] *= 0.12; }
        g.computeVertexNormals();
    }
    mapBox(g, id, o.back !== false);
    if (o.lie) return place(g, x, y + d / 2, z, -Math.PI / 2, o.ry, o.rz);
    return place(g, x, y, z, o.rx, o.ry, o.rz);
}
// the label wrapped round the side of a cylinder, its middle facing +z (turned by ry); the ends plain (their colour)
export function lcyl(r, h, id, x, y, z, o = {}) {
    const seg = o.seg || 10, top = o.top ?? 1;
    const g = part(cylg(seg, top, !!o.open), o.col ?? 0xffffff, 0, h / 2, 0, 0, Math.PI, 0, o.mat || METAL, r, h, r);
    const [u0, v0, u1, v1] = cell(id), uv = g.attributes.uv.array, nor = g.attributes.normal.array, n = uv.length / 2;
    const side = seg * 6;          // the side's vertices come first (non-indexed: 6 per segment)
    for (let i = 0; i < n; i++) {
        if (i < side && Math.abs(nor[i * 3 + 1]) < 0.95) { uv[i * 2] = u0 + uv[i * 2] * (u1 - u0); uv[i * 2 + 1] = v0 + uv[i * 2 + 1] * (v1 - v0); }
        else { uv[i * 2] = WHITE_UV[0]; uv[i * 2 + 1] = WHITE_UV[1]; }
    }
    if (o.capCol !== undefined) {
        const col = g.attributes.color.array, cc = new THREE.Color(o.capCol);
        for (let i = side; i < n; i++) { col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; }
    }
    return place(g, x, y, z, o.rx, o.ry, o.rz);
}

// ------------------------------------------------------------------ products (sizes in metres; x, y, z the foot)
const tone = (id, k, def) => (TONE[id] ? TONE[id][k] : def);
export const chipBag = (id, x, y, z, ry = 0, s = 1) => [lbox(0.2 * s, 0.29 * s, 0.075 * s, id, x, y, z, { ry, bag: true, mat: FOIL })];
export const tube = (id, x, y, z, ry = 0) => [lcyl(0.038, 0.24, id, x, y, z, { ry, capCol: 0xd0021b, seg: 8 })];
export const can = (id, x, y, z, ry = 0, tall = false) => {
    const h = tall ? 0.155 : 0.122, r = tall ? 0.029 : 0.033;
    return [lcyl(r, h, id, x, y, z, { ry, capCol: 0xc8ccd0, seg: 8 })];
};
export const bottle = (id, x, y, z, ry = 0, s = 1) => {
    const liq = tone(id, 0, 0x3a1208), capc = tone(id, 1, 0xe41e2b), r = 0.034 * s, h = 0.24 * s;
    return [
        pcyl(r, h * 0.62, liq, x, y + h * 0.31, z, GLOSS, 8),
        lcyl(r * 1.03, h * 0.22, id, x, y + h * 0.3, z, { ry, mat: GLOSS, seg: 8, open: true }),
        pcyl(r * 0.45, h * 0.3, liq, x, y + h * 0.77, z, GLOSS, 6, 0, 0, 0, r * 0.3),
        pcyl(r * 0.36, h * 0.07, capc, x, y + h * 0.95, z, MAT, 6),
    ];
};
export const jug = (id, x, y, z, ry = 0) => [lbox(0.12, 0.26, 0.12, id, x, y, z, { ry, mat: GLOSS }), pbox(0.06, 0.03, 0.06, 0xf4f4f0, x, y + 0.275, z, MAT, 0, ry, 0)];
export const cereal = (id, x, y, z, ry = 0, s = 1) => [lbox(0.19 * s, 0.28 * s, 0.065 * s, id, x, y, z, { ry })];
export const smallBox = (id, x, y, z, ry = 0) => [lbox(0.09, 0.12, 0.04, id, x, y, z, { ry })];
export const carton = (id, x, y, z, ry = 0) => [lbox(0.095, 0.2, 0.095, id, x, y, z, { ry }), pbox(0.095, 0.035, 0.07, 0xf4f4f4, x, y + 0.215, z, MAT, 0, ry, 0)];
export const cup = (id, x, y, z, ry = 0, s = 1) => [lcyl(0.032 * s, 0.14 * s, id, x, y, z, { ry, top: 1.35, mat: MAT, capCol: 0xf2f0ea }), pcyl(0.045 * s, 0.014 * s, 0xf4f4f4, x, y + 0.145 * s, z, MAT, 10)];
export const sodaCup = (id, x, y, z, ry = 0, s = 1) => [lcyl(0.04 * s, 0.17 * s, id, x, y, z, { ry, top: 1.3, mat: MAT }), pcyl(0.054 * s, 0.01 * s, 0xf4f4f4, x, y + 0.172 * s, z, MAT, 10), pcyl(0.004, 0.09 * s, 0xe8e8e8, x + 0.01, y + 0.2 * s, z, MAT, 4)];
export const ffBag = (id, x, y, z, ry = 0, s = 1) => [lbox(0.2 * s, 0.26 * s, 0.12 * s, id, x, y, z, { ry, mat: MAT }), pbox(0.2 * s, 0.035 * s, 0.07 * s, 0xa07a4a, x, y + 0.275 * s, z, MAT, 0.35, ry, 0)];
export const bar = (id, x, y, z, ry = 0) => [lbox(0.13, 0.045, 0.02, id, x, y, z, { ry, mat: FOIL })];
export const flatBar = (id, x, y, z, ry = 0) => [lbox(0.13, 0.045, 0.016, id, x, y, z, { ry, lie: true, mat: FOIL })];
export const flatBag = (id, x, y, z, ry = 0, s = 1) => [lbox(0.2 * s, 0.29 * s, 0.05 * s, id, x, y, z, { ry, lie: true, bag: true, mat: FOIL })];
// a sheet lying flat (a newspaper, a receipt, a ticket): its label facing up
export const sheet = (id, w, d, x, y, z, ry = 0) => [lbox(w, d, 0.004, id, x, y, z, { ry, lie: true })];
// a can lying on its side (litter, a car's floor)
export const canDown = (id, x, y, z, ry = 0) => [lcyl(0.033, 0.122, id, x, y + 0.033, z, { ry, rx: Math.PI / 2, rz: 0, capCol: 0xc8ccd0, seg: 10 })];
export const cupDown = (id, x, y, z, ry = 0) => [lcyl(0.032, 0.14, id, x, y + 0.036, z, { ry, rx: Math.PI / 2, top: 1.35, mat: MAT, capCol: 0xf2f0ea })];
// a panel standing up (a sign, a poster, a sticker, a machine's front): its label facing +z (turned by ry)
export const panel = (id, w, h, x, y, z, ry = 0, d = 0.01, back = false) => [lbox(w, h, d, id, x, y, z, { ry, back })];

// a bag's, a can's ... worth of room on a shelf (width along the shelf, depth into it)
export const FOOT = { bag: [0.21, 0.09], tube: [0.085, 0.085], can: [0.072, 0.072], tall: [0.064, 0.064], bottle: [0.075, 0.075], jug: [0.13, 0.13], cereal: [0.2, 0.075], small: [0.1, 0.05], carton: [0.1, 0.1], bar: [0.14, 0.03] };
export const HT = { bag: 0.29, tube: 0.24, can: 0.122, tall: 0.155, bottle: 0.24, jug: 0.26, cereal: 0.28, small: 0.12, carton: 0.2, bar: 0.045 };
// a product as a single labelled box its size (Mini's, and the rows behind the front one, of which little is seen)
// (Light and Full: a crisp packet keeps its pillow shape, pinched at the seams (20 triangles), and a Pringles tube is a six-sided
// cylinder (24); Mini has boxes)
export const simple = (kind, id, x, y, z, ry = 0) => {
    if (!MINI && kind === 'bag') return [lbox(FOOT.bag[0] * 0.92, HT.bag, FOOT.bag[1] * 0.85, id, x, y, z, { ry, bag: true, mat: FOIL })];
    if (!MINI && kind === 'tube') return [lcyl(0.038, HT.tube, id, x, y, z, { ry, capCol: 0xd0021b, seg: 6 })];
    return [lbox(FOOT[kind][0] * 0.9, HT[kind], FOOT[kind][1] * 0.9, id, x, y, z, { ry })];
};
const MAKE = { bag: chipBag, tube, can, tall: (id, x, y, z, ry) => can(id, x, y, z, ry, true), bottle, jug, cereal, small: smallBox, carton, bar: (id, x, y, z, ry) => bar(id, x, y, z, ry) };

// A row of products along x, centred at (x, z) on a shelf at height y, facing +z (ry 0) or -z (ry PI): from the
// list, in blocks of `block` facings of the same product, `deep` rows deep. Returns the parts.
export function facing(kind, list, x, y, z, width, o = {}) {
    const [fw, fd] = FOOT[kind], n = Math.max(1, Math.floor(width / fw)), out = [], make = MAKE[kind];
    const dir = o.ry ? -1 : 1, deep = o.deep || 1, block = o.block || 2, off = o.off || 0;
    for (let i = 0; i < n; i++) {
        const id = list[(Math.floor(i / block) + off) % list.length];
        const px = x - width / 2 + fw * (i + 0.5);
        for (let k = 0; k < deep; k++) {
            if (o.gaps && ((i * 7 + k * 3 + off) % 11) === 0) continue;          // a gap where one has been sold
            out.push(...(k > 0 && kind !== 'bag' ? simple(kind, id, px, y, z - dir * k * fd, o.ry || 0) : make(id, px, y, z - dir * k * fd, o.ry || 0)));
        }
    }
    return out;
}
