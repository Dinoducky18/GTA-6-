// Where the facade shader draws things, worked out again in JavaScript: the same bays,
// storeys, windows, shop fronts and doors (world/pbr/facade.js), so that an opening cut
// into a wall is exactly where its painted window was. Also: what kind of place a
// building is (flats, offices, a shop, a shed), by rule from its record and its style,
// never from where it stands.
//
// A face of a box: 0 looks north (-z), 1 east (+x), 2 south (+z), 3 west (-x). A point
// on a face is (a, y): a metres along it (the shader's vFac.x), y metres above the
// building's ground.

import { FAC, FAC_INFO, SHOP_H } from '../styles.js';

export const WALL_T = 0.26;                     // thickness of an outer wall
export const FACE_N = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // outward normal (x, z)
export const FACE_T = [[1, 0], [0, 1], [-1, 0], [0, -1]];      // direction of growing a

// The face of a building that a street is nearest to (0 to 3, as FACE_N), set on the record while its lot is built (lots.js faceToStreet), or
// worked out here once from the road beside it (a building of the static content, a lot with no street): the facade draws its front door there (world/pbr/facade.js) and the registry cuts the real one
// in the same place. A building with no road within 120 m gets the face towards the south.
export function frontFace(plan, b) {
    if (b._ff !== undefined && b._ff >= 0) return b._ff;
    const nr = plan.nearestRoad(b.x, b.z, 120);
    let f = 2;
    if (nr) {
        const dx = (nr.x - b.x) / (b.w / 2 + 0.5), dz = (nr.z - b.z) / (b.d / 2 + 0.5);
        f = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
    }
    return (b._ff = f);
}

// The shader's integer hash (hh1): the same number for the same three integers.
export function hh1(x, y, z) {
    const qx = (Math.floor(x + 0.5) + 4096) >>> 0, qy = (Math.floor(y + 0.5) + 4096) >>> 0, qz = (Math.floor(z + 0.5) + 4096) >>> 0;
    let h = (Math.imul(qx, 1597334677) ^ Math.imul(qy, 3812015801) ^ Math.imul(qz, 2798796415)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 2246822519) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    return (h & 0xffffff) / 16777216;
}
const fract = (v) => v - Math.floor(v);
// floor(seed * 9973.0) as the shader computes it (32-bit floats)
export const seedKey = (seed) => Math.floor(Math.fround(Math.fround(seed) * Math.fround(9973)));

// What the shader needs to know of a style to place its openings. type: 0 windows in a
// wall, 1 curtain wall, 2 shed, 3 hangar, 4 factory windows. win: half width, half
// height, sill height, frame width. strength: how much a wall section takes (kJ).
const G = {};
const def = (id, o) => { if (id !== undefined) G[id] = o; };
def(FAC.GLASS_BLUE, { type: 1, frame: 0xc8d0d8, mat: 'glass' });
def(FAC.GLASS_TEAL, { type: 1, frame: 0xb8c4c2, mat: 'glass' });
def(FAC.DARK_GOLD, { type: 1, frame: 0xa07a3c, mat: 'glass' });
def(FAC.OFFICE, { type: 0, win: [1.22, 1.0, 0.85, 0.06], frame: 0x55595e, mat: 'concrete' });
def(FAC.CONCRETE, { type: 0, win: [0.9, 0.72, 1.0, 0.06], frame: 0x3c4046, mat: 'concrete' });
def(FAC.BRICK_RED, { type: 0, win: [0.72, 1.0, 0.8, 0.07], frame: 0xf2efe6, mat: 'brick' });
def(FAC.BRICK_BROWN, { type: 0, win: [0.78, 1.05, 0.8, 0.07], frame: 0xe8e2d2, mat: 'brick' });
def(FAC.STUCCO, { type: 0, win: [0.7, 0.88, 0.85, 0.06], frame: 0xffffff, mat: 'plaster' });
def(FAC.HOTEL, { type: 0, win: [1.4, 1.2, 0.12, 0.06], frame: 0xf8f4ee, mat: 'plaster' });
def(FAC.METAL_SHED, { type: 2, frame: 0x5d646a, mat: 'metal' });
def(FAC.FACTORY, { type: 4, win: [1.75, 1.55, 1.1, 0.07], frame: 0x34383a, mat: 'brick' });
def(FAC.HOUSE, { type: 0, win: [0.66, 0.74, 0.9, 0.06], frame: 0xffffff, mat: 'wood' });
def(FAC.MODERN, { type: 0, win: [1.42, 0.9, 0.7, 0.05], frame: 0x2c3036, mat: 'plaster' });
def(FAC.HANGAR, { type: 3, frame: 0x6c757b, mat: 'metal' });
def(FAC.WOOD, { type: 0, win: [0.62, 0.6, 1.0, 0.07], frame: 0x4a3222, mat: 'wood' });
const DEFAULT_GEOM = { type: 0, win: [0.8, 0.85, 0.85, 0.06], frame: 0xdddddd, mat: 'plaster' };

// kJ a wall section of each material takes before it falls, how well it burns (0 to 1),
// and the colour of what is left of it.
export const WALL_MAT = {
    glass: { strength: 45, burn: 0.15, rubble: 0x9aa4ad, inner: 0xd8dde2 },
    concrete: { strength: 520, burn: 0.1, rubble: 0x8d8b86, inner: 0xd9d6cf },
    brick: { strength: 300, burn: 0.2, rubble: 0x8a4a38, inner: 0xe0d8cc },
    plaster: { strength: 220, burn: 0.3, rubble: 0xb8ae9c, inner: 0xe8e2d6 },
    metal: { strength: 110, burn: 0.15, rubble: 0x6c757b, inner: 0x8a9298 },
    wood: { strength: 70, burn: 0.9, rubble: 0x7a5a3e, inner: 0xe6dcc8 },
};

// The name a style has in FAC (so a style added later can be recognised by its name).
const FAC_NAME = {};
for (const k of Object.keys(FAC)) FAC_NAME[FAC[k]] = k;
export const styleName = (id) => FAC_NAME[id] || `STYLE${id}`;

let shaderTable = null;       // the table of the facade material itself, when it offers one
export function useShaderStyles(table) { shaderTable = table || null; }

export function styleGeom(style) {
    let g = G[style];
    if (!g) {
        // a style this file has not seen: by its name, or a plain wall with windows
        const n = styleName(style);
        g = { ...DEFAULT_GEOM };
        if (/SHED|BARN|SILO|FARM|WAREHOUSE/.test(n)) { g.type = 2; g.mat = /BARN|FARM/.test(n) ? 'wood' : 'metal'; }
        else if (/HANGAR/.test(n)) { g.type = 3; g.mat = 'metal'; }
        else if (/GLASS|CURTAIN/.test(n)) { g.type = 1; g.mat = 'glass'; }
        else if (/BRICK/.test(n)) g.mat = 'brick';
        else if (/WOOD|CABIN|HOUSE|SIDING|RANCH/.test(n)) g.mat = 'wood';
        else if (/CONCRETE|MALL|PETROL|GAS|STATION/.test(n)) g.mat = 'concrete';
        G[style] = g;
    }
    const s = shaderTable && shaderTable[style];
    if (s && !g.synced) {
        // the shader's own numbers win over this file's copy
        g.synced = true;
        if (typeof s.type === 'number') g.type = s.type;
        if (s.win) g.win = s.win.slice();
        if (typeof s.frame === 'number') g.frame = s.frame;
    }
    return g;
}
export const floorHOf = (style) => (FAC_INFO[style] ? FAC_INFO[style].floorH : 3.4);
export const bayWOf = (style) => (FAC_INFO[style] ? FAC_INFO[style].bayW : 3.4);

// The storeys of one box: [{ y, h, shop }] with y above the box's ground.
export function partStoreys(b) {
    const g = styleGeom(b.style);
    const H = b.h - b.bury;
    const out = [];
    const shop = (b.flags & 1) === 1;
    let y0 = 0;
    if (shop) {
        const sh = Math.min(SHOP_H, H);
        out.push({ y: 0, h: sh, shop: true });
        y0 = SHOP_H;
        if (H - SHOP_H < 1.6) return out;
    }
    if (g.type === 2 || g.type === 3) {
        if (!shop) out.push({ y: 0, h: H, hall: true }); else out[0].h = H;
        return out;
    }
    const hgt = Math.max(H - y0, 0.5);
    const nf = Math.max(1, Math.floor(hgt / floorHOf(b.style) + 0.5));
    for (let s = 0; s < nf; s++) out.push({ y: y0 + s * hgt / nf, h: hgt / nf, shop: false });
    return out;
}

// The cells of one storey along one face, each with its openings.
//   cell: { a0, a1, y0, y1, ops: [{ a0, a1, y0, y1, kind }] }
//   kind: 'win' a window, 'shopwin' shop glazing, 'door' a painted shop door, 'roller'
//   a roller door, 'slide' hangar doors. Openings are in face coordinates.
export function faceCells(b, f, st) {
    const g = styleGeom(b.style);
    const Wf = f === 0 || f === 2 ? b.w : b.d;
    const H = b.h - b.bury;
    const key = seedKey(b.seed) + f * 17;
    const cells = [];
    if (st.shop) {
        const nS = Math.max(1, Math.floor(Wf / 9 + 0.5)), bw = Wf / nS, pil = 0.28;
        const top = Math.min(st.h, H);
        for (let i = 0; i < nS; i++) {
            const a0 = i * bw, h = hh1(i, -7, key);
            const cell = { a0, a1: a0 + bw, y0: st.y, y1: st.y + st.h, ops: [] };
            const awn = fract(h * 29) >= 0.45;
            const gTop = Math.min(awn ? 2.95 : 3.39, top - 0.1);
            const door = pil + 0.4 + fract(h * 3.3) * (bw - 2 * pil - 2.1);
            const dTop = Math.min(2.5, top - 0.1);
            // (in order along the wall: glass, the door, glass)
            if (gTop > 1.2 && door - pil > 0.5) cell.ops.push({ a0: a0 + pil + 0.05, a1: a0 + door - 0.06, y0: 0.48, y1: gTop, kind: 'shopwin' });
            cell.ops.push({ a0: a0 + door, a1: a0 + door + 1.1, y0: 0, y1: dTop, kind: 'door' });
            if (gTop > 1.2 && bw - pil - (door + 1.1) > 0.5) cell.ops.push({ a0: a0 + door + 1.16, a1: a0 + bw - pil - 0.05, y0: 0.48, y1: gTop, kind: 'shopwin' });
            cells.push(cell);
        }
        return cells;
    }
    if (g.type === 2) {
        const nb = Math.max(1, Math.floor(Wf / 8 + 0.5)), cw = Wf / nb;
        for (let i = 0; i < nb; i++) {
            const cell = { a0: i * cw, a1: (i + 1) * cw, y0: st.y, y1: st.y + st.h, ops: [] };
            const h = hh1(i, 3, key);
            if (st.y < 0.01 && h < 0.6 && H > 4.6) cell.ops.push({ a0: (i + 0.5) * cw - 1.72, a1: (i + 0.5) * cw + 1.72, y0: 0, y1: 3.72, kind: 'roller' });
            cells.push(cell);
        }
        return cells;
    }
    if (g.type === 3) {
        // one cell per 4.2 m leaf; the painted doors cover the middle 84 % up to 72 % of the height
        const nb = Math.max(3, Math.round(Wf / 4.2)), cw = Wf / nb;
        for (let i = 0; i < nb; i++) cells.push({ a0: i * cw, a1: (i + 1) * cw, y0: st.y, y1: st.y + st.h, ops: [] });
        return cells;
    }
    const nb = Math.max(1, Math.floor(Wf / bayWOf(b.style) + 0.5)), cw = Wf / nb, ch = st.h;
    const curtain = g.type === 1;
    const win = g.win || DEFAULT_GEOM.win;
    const bottom = curtain ? 0.95 : win[2];
    const hw = curtain ? cw * 0.5 - 0.035 : Math.min(win[0], cw * 0.5 - 0.3);
    const hh = curtain ? (ch - bottom - 0.05) * 0.5 : Math.min(win[1], (ch - bottom - 0.35) * 0.5);
    for (let i = 0; i < nb; i++) {
        const cell = { a0: i * cw, a1: (i + 1) * cw, y0: st.y, y1: st.y + st.h, ops: [] };
        if (hw > 0.15 && hh > 0.15) cell.ops.push({ a0: (i + 0.5) * cw - hw, a1: (i + 0.5) * cw + hw, y0: st.y + bottom, y1: st.y + bottom + 2 * hh, kind: 'win' });
        cells.push(cell);
    }
    return cells;
}

// The world position of a point on a face of box b, `out` metres outside the wall.
export function facePoint(b, f, a, out = 0, o = {}) {
    const Wf = f === 0 || f === 2 ? b.w : b.d, half = f === 0 || f === 2 ? b.d / 2 : b.w / 2;
    o.x = b.x + FACE_N[f][0] * (half + out) + FACE_T[f][0] * (a - Wf / 2);
    o.z = b.z + FACE_N[f][1] * (half + out) + FACE_T[f][1] * (a - Wf / 2);
    return o;
}
export const faceWidth = (b, f) => (f === 0 || f === 2 ? b.w : b.d);

// ------------------------------------------------------------------ what a building is
// A class of use from the record alone: its style (by name, so new styles fall into
// place), its size, whether it has shop fronts, and its seed for the tenant.
//   house, flats, offices, shop, restaurant, bar, bank, hotel, warehouse, factory,
//   hangar, barn, silo, petrol, mall, parking, cabin
export function classify(b, storeys) {
    const n = styleName(b.style);
    const g = styleGeom(b.style);
    const shop = (b.flags & 1) === 1;
    const area = b.w * b.d;
    const r = fract(b.seed * 7919.13);
    if (/PETROL|GAS_STATION|FUEL/.test(n)) return 'petrol';
    if (/SILO/.test(n)) return 'silo';
    if (/BARN|FARM/.test(n)) return 'barn';
    if (/STRIP|MALL/.test(n)) return 'mall';
    if (g.type === 3) return 'hangar';
    if (g.type === 2) return 'warehouse';
    if (g.type === 4) return 'factory';
    if (/HOTEL/.test(n)) return 'hotel';
    if (/WOOD|CABIN/.test(n)) return 'cabin';
    if (/HOUSE|RANCH/.test(n)) return 'house';
    if (!shop && /CONCRETE/.test(n) && area > 900 && storeys <= 6) return 'parking';
    if (g.type === 1 || /OFFICE|MODERN|CONCRETE|GOLD/.test(n)) {
        if (!shop && storeys <= 2 && area < 260) return 'house';
        return 'offices';
    }
    if (storeys <= 2 && area < 240 && !shop) return 'house';
    void r;
    return 'flats';
}

// Who has the ground floor of a building with shop fronts.
export function tenantOf(b, cls) {
    const r = fract(b.seed * 4513.7);
    if (cls === 'hotel') return 'lobby';
    if (cls === 'petrol') return 'petrol';
    if (r < 0.44) return 'shop';
    if (r < 0.66) return 'restaurant';
    if (r < 0.73) return 'bar';
    if (r < 0.8) return 'club';
    if (r < 0.87) return 'bank';
    if (r < 0.93) return 'clinic';
    return 'shop';
}
