// The car body generator. A body is lofted through cross-sections (carshape.js: rings of
// 22 points a side) placed along the car; the grid is then cut into panels: the shell,
// the bonnet, the boot lid (or hatch, or tailgate), each door, the two bumpers. Windows
// are grid cells left out of the paint and filled with glass; shut lines and window
// rubbers are drawn along the cuts. Lamps, grilles and plates are laid on the two faces
// (carface.js), fittings are hung on (carfit.js), a cabin and an underside put in
// (carcabin.js).
//
// Everything is emitted in the vertex format the car material understands (carkit.js).
//
//   lod 0  full: panels as separate hinged parts, real glass, cabin, underside
//   lod 1  mid:  one mesh, fewer sections, dark glass, lamps and grille only
//   lod 2  far:  a few sections with the wheels baked in (buildFarBody)

import * as THREE from 'three';
import { merge, box, cyl } from '../core/geom.js';
import { PROFILES } from './carprofiles.js';
import { carShape, NK, K } from './carshape.js';
import { Bucket, LAMPK, PAINT, TRIM, CHROME, RUBBER, CLOTH, GLASSM, GLOSSBLK, hexCol, C_WHITE, C_GLASS, C_DARK, C_LINE, C_UNDER } from './carkit.js';
import { addFaces } from './carface.js';
import { addFittings } from './carfit.js';
import { addCabin, addUnderside } from './carcabin.js';
import { addEngineBay } from './carengine.js';
import { indexed } from './carpack.js';
import { applyAo, aoFactor, aoOfMerged } from './carao.js';
import { MINI } from '../core/edition.js';
import { addDetail, finishBody } from './cardetail.js';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
// (round 21) a city's own police cars (data/cities/<id>.js colors.police with three colours: the body, and two stripes along the
// side, vehicles/carfit.js); with two colours or none the cars keep the game's black and white
const CITY_COP = CITYMAP && CITY_DEF.colors && Array.isArray(CITY_DEF.colors.police) && CITY_DEF.colors.police.length >= 3 ? hexCol(parseInt(String(CITY_DEF.colors.police[0]).replace('#', ''), 16)) : null;

export { LAMPK, carShape };
const RW = NK * 2 - 2;

// ------------------------------------------------------------------ the body
// Bodies are kept once made. The full ones are large (a few megabytes each with their
// panels), so only the most recently used are kept; mid and far bodies are small and stay.
const cache = new Map();
// (the Mini edition keeps fewer: a dozen models drive about, and memory is what it is short of)
const KEEP_FULL = MINI ? 8 : 26, KEEP_WHOLE = MINI ? 12 : 64;
// Kinds that are spawned on demand in one frame (the police, the characters' cars): their
// full bodies are grown ahead (prebuild) and never trimmed, or traffic would evict them.
const PINNED = new Set();
export function pinBody(id) { PINNED.add(id); }
const unpinnedFull = (k) => k.endsWith(':0') && !PINNED.has(k.slice(0, -2));
function trim(map, pick, keep) {
    let n = 0;
    for (const k of map.keys()) if (pick(k)) n++;
    for (const k of map.keys()) { if (n <= keep) break; if (pick(k)) { map.delete(k); n--; } }
}
export function buildBody(id, lod = 0) {
    const key = id + ':' + lod;
    let m = cache.get(key);
    // (a full body trimmed from this cache may still be held whole: taken back from there, not grown again)
    if (!m && lod === 0 && wholeCache.has(key)) { m = wholeCache.get(key).model; cache.set(key, m); trim(cache, unpinnedFull, KEEP_FULL); }
    if (!m) { m = lod >= 2 ? buildFarBody(id) : build(id, lod); applyAo(id, lod, m); if (lod === 0 && !MINI) finishBody(m); cache.set(key, m); if (lod === 0) trim(cache, unpinnedFull, KEEP_FULL); }
    else if (lod === 0) { cache.delete(key); cache.set(key, m); }      // most recently used last
    return m;
}
export function hasProfile(id) { return !!PROFILES[id]; }
// has it doors that open (without growing its body to find out)?
export function hasDoors(id) { return !!PROFILES[id] && shapeOf(id).doors.length > 0; }
export function isBuilt(id, lod) { return cache.has(id + ':' + lod) || (lod === 0 && wholeCache.has(id + ':0')); }
// a body made elsewhere (the worker that grows them ahead of need: carprebuild.js)
export function adoptBody(id, lod, model, whole) {
    model.profile = PROFILES[id]; model.shape = shapeOf(id);
    cache.set(id + ':' + lod, model);
    if (lod === 0) trim(cache, unpinnedFull, KEEP_FULL);
    if (whole) { wholeCache.set(id + ':' + lod, { geometry: whole.geometry, glass: whole.glass, model }); trim(wholeCache, unpinnedFull, KEEP_WHOLE); }
}
// Still wanted (a car of this kind is near): its full body counts as just used, so that the
// bodies trimmed are those of kinds no longer about. (Without this the cache dropped bodies
// in the order they were made: with more kinds near than it keeps, a car that woke into a
// physics car now and then found its body gone and grew it in that frame, 80 to 110 ms.)
export function touchBody(id) {
    const k = id + ':0';
    const m = cache.get(k);
    if (m) { cache.delete(k); cache.set(k, m); }
    const w = wholeCache.get(k);
    if (w) { wholeCache.delete(k); wholeCache.set(k, w); }
}
export function dropBody(id, lod) { cache.delete(id + ':' + lod); wholeCache.delete(id + ':' + lod); }
export function hasWhole(id, lod) { return lod === 0 ? wholeCache.has(id + ':0') : cache.has(id + ':' + lod); }

// The roof line as the first specs had it ([share of the length from the tail, height]) and the
// roof's width as a share of the body's: the soft-body solver builds its cage from these.
const shapes = new Map();
export function shapeOf(id) { if (!shapes.has(id)) shapes.set(id, carShape(PROFILES[id])); return shapes.get(id); }
export function topProfile(id, n = 24) {
    const P = PROFILES[id], S = shapeOf(id), top = [];
    for (let i = 0; i <= n; i++) { const t = i / n; top.push([t, +S.top(P.L * (1 - t)).toFixed(3)]); }
    const hs = P.H - P.crown - S.belt((S.roofX0 + S.roofX1) / 2);
    const roofK = Math.max(0.5, Math.min(0.98, 1 - (P.shoulder + hs * Math.tan(P.tumble * Math.PI / 180)) / (P.W / 2)));
    return { top, roofK: +roofK.toFixed(3) };
}

function build(id, lod) {
    const P = PROFILES[id];
    const S = shapeOf(id);
    const { L, xMid, fax, rax, archR, cowlX, roofX0, roofX1, rwX, twoBox } = S;
    const full = lod === 0;
    // (round 20) the full body is lofted on a finer grid: each step round the cross-section split in FINE
    // along a smooth curve (rounded edges and creases instead of facets), stations closer along the car and
    // round the arches. The rules that cut panels, doors and glass read the original step (baseK), so every
    // cut stays where it was. Its shading is baked for this grid by web/tools/bake_ao.mjs. Mini as it was.
    const FINE = full && !MINI && P.style !== 'bus' ? 2 : 1;      // (buses are boxes: not worth it)
    // which steps round the section are split: the lower and upper side, the shoulder and the edge to the bonnet
    // or the glass, the rail and the roof's edge (flat glass, the floor and the roof's middle are left as they were)
    // (round 27) a car with its own body definition (carbodydef.js) is lofted on a denser grid still: about one and a half
    // times the points round the section and twice the stations, so its creases, edges and arches are crisp
    const DENSE = full && !MINI && !!P.body;
    const SEG = DENSE ? DENSE_SEGS : FINE > 1 ? FINE_SEGS : null;
    // ---------------------------------------------------------------- stations
    const xs = [];
    const add = (list, gap) => { for (const x of list) if (x >= 0 && x <= L && xs.every((q) => Math.abs(q - x) > gap)) xs.push(x); };
    const gm = 0.035;
    const must = [0, L, S.faceF, S.faceR, S.lipF + 0.02, cowlX - 0.04, cowlX, S.dloF, roofX0 - gm, roofX0, roofX1, roofX1 + gm, rwX - gm, S.dloR, S.bumpF, S.bumpR];
    if (!twoBox) must.push(rwX, rwX + 0.04);
    for (const d of S.doors) must.push(d.x0, d.x1);
    for (const p of S.pillars) must.push(p - 0.045, p + 0.045);
    if (P.bed) must.push(S.bedX0, S.bedX0 + 0.02, L - 0.05, L - 0.07);
    if (P.sunroof) must.push(roofX0 + 0.16, roofX0 + 0.16 + (P.sunroof === true ? 0.72 : P.sunroof));
    if (P.glassRoof) must.push(roofX0 + 0.12, roofX1 - 0.08);
    if (P.body) for (const l of P.body.lines || []) must.push(l.y[0][0], l.y[l.y.length - 1][0]);
    add(must, full ? 0.012 : 0.05);
    const na = full ? (DENSE ? 26 : FINE > 1 ? 18 : 14) : 4;
    for (const ax of [fax, rax]) {
        const a0 = Math.asin(Math.max(-0.95, Math.min(0, (S.sill - P.wr) / archR)));
        const arch = [];
        for (let i = 0; i <= na; i++) arch.push(ax - archR * Math.cos(a0 + (i / na) * (Math.PI - 2 * a0)));
        add(arch, full ? 0.012 : 0.03);
        add([ax - archR - 0.05, ax + archR + 0.05], full ? 0.03 : 0.08);
    }
    // the ends, wherever the profile turns
    const ends = [];
    for (const f of [S.top, S.bot]) for (const x of f.xs) if (x < S.lean + 0.25 || x > L - S.tailLean - 0.25) ends.push(x);
    add(ends, full ? 0.009 : 0.075);
    const turns = [];
    for (const x of S.top.xs) if (x > S.lean + 0.25 && x < L - S.tailLean - 0.25) turns.push(x);
    add(turns, full ? (DENSE ? 0.025 : 0.045) : 0.3);
    const even = [];
    for (let x = 0.1; x < L - 0.09; x += full ? (DENSE ? Math.max(0.05, L / 100) : 0.1) : 0.45) even.push(x);
    add(even, full ? (DENSE ? 0.02 : 0.05) : 0.22);
    xs.sort((a, b) => a - b);
    const NS = xs.length;
    // ---------------------------------------------------------------- rings and vertices
    const rings = [], ghs = [], inArch = [];
    const info = [0];
    for (let i = 0; i < NS; i++) { const r = new Float32Array(NK * 2); ghs.push(S.ring(xs[i], r, info)); inArch.push(info[0]); rings.push(r); }
    const NKF = SEG ? SEG.rows : NK, RWF = NKF * 2 - 2;
    const baseK = (f) => (SEG ? SEG.base[f] : f);
    const firstRow = [];          // the first fine row of each original step
    if (SEG) SEG.base.forEach((k, f) => { if (firstRow[k] === undefined) firstRow[k] = f; });
    const skinRing = (r, x, gh) => { const f = SEG ? fineRing(r, SEG) : r; return S.dress && SEG ? S.dress(f, x, SEG.base, gh) : f; };
    const frings = SEG ? rings.map((r, i) => skinRing(r, xs[i], ghs[i])) : rings;
    const NV = NS * RWF;
    const VP = new Float32Array(NV * 3), VB = new Float32Array(NV * 3);      // as lofted, and with the ends swept back
    const vid = (i, k, s) => (s > 0 || k === 0 || k === NKF - 1 ? i * RWF + k : i * RWF + NKF - 1 + k);
    for (let i = 0; i < NS; i++) for (let k = 0; k < NKF; k++) for (const s of [1, -1]) {
        if (s < 0 && (k === 0 || k === NKF - 1)) continue;
        const o = vid(i, k, s) * 3, lat = frings[i][k * 2];
        VP[o] = VB[o] = s * lat; VP[o + 1] = VB[o + 1] = frings[i][k * 2 + 1]; VP[o + 2] = xMid - xs[i]; VB[o + 2] = xMid - S.bend(xs[i], lat);
    }
    const warp = (px, pz) => xMid - S.bend(xMid - pz, Math.abs(px));
    const W3 = (p) => [p[0], p[1], warp(p[0], p[2])];
    // ---------------------------------------------------------------- classify the grid
    const quads = [];     // { a, b, c, d (ordered for an outward normal), panel, mat, col, pane, reg }
    const doorName = (di, s) => (di === 0 ? 'doorF' : 'doorR') + (s > 0 ? 'L' : 'R');
    const bootKind = P.boot;
    const frontEngine = P.engine !== 'rear';
    const cabCol = P.softTop ? [0.06, 0.06, 0.065] : null;
    const toneHex = P.twoTone ?? P.hardTop ?? (P.roofWhite ? 0xf2f2ee : null);
    const tone = toneHex === null ? null : hexCol(toneHex);
    const pillarMat = P.pillarPaint ? null : GLOSSBLK;
    // crisp edges: normals are not shared across the waist line (a crease) or the edge of the bonnet (boxy cars)
    const crease = !!P.crease, hard = !!P.hardEdge;
    const regOf = (k) => (crease && k >= K.WAIST ? 1 : 0) + (hard && k >= K.EDGE ? 2 : 0);
    // the mid body skips every other line of the ring
    const KQ = full ? Array.from({ length: NKF }, (_, k) => k) : [0, 1, 2, 4, 7, 10, 11, 14, 15, 17, 19, 21];
    const sunX0 = roofX0 + 0.16, sunX1 = sunX0 + (P.sunroof === true ? 0.72 : P.sunroof || 0);
    const bonnetX0 = S.lipF + 0.02, bonnetX1 = cowlX - 0.04;
    for (let i = 0; i < NS - 1; i++) {
        const xm = (xs[i] + xs[i + 1]) / 2, g0 = Math.min(ghs[i], ghs[i + 1]), g1 = Math.max(ghs[i], ghs[i + 1]);
        const whole = g0 > 0.999, flat = g1 < 0.001;
        const inBed = P.bed && xm > S.bedX0 && xm < L - 0.05;
        const arch = inArch[i] && inArch[i + 1];
        let di = -1;
        for (let d = 0; d < S.doors.length; d++) if (xm > S.doors[d].x0 && xm < S.doors[d].x1) di = d;
        const atPillar = S.pillars.some((p) => Math.abs(xm - p) < 0.045);
        for (const s of [1, -1]) for (let j = 0; j < KQ.length - 1; j++) {
            const f = KQ[j], f2 = KQ[j + 1], k = full ? baseK(f) : f;
            if (k === 1 && arch) continue;                    // the wheel is here
            if (P.open && k >= K.GLASS && g1 > 0.001 && xm > roofX0 - gm) continue;      // an open car: no roof, no side glass
            let panel = 'shell', mat = PAINT, col = C_WHITE, pane = null, glass = false;
            // the lower half of each face is made of the same rows as the floor: there they are bumper, not underside
            const lowFace = k <= 1 && (xm < S.chinX + 0.012 || xm > L - S.diffX - 0.012);
            if (k <= 1 && !lowFace) { mat = RUBBER; col = C_UNDER; }
            else if (k === 2 && !arch && xm > S.bumpF && xm < S.bumpR) { mat = TRIM; col = C_DARK; }
            if (P.cladding && ((k >= 2 && k <= 4) || (arch && k <= 5))) { mat = TRIM; col = C_DARK; }
            // bumpers: the face below a line, and round the corners below the waist as far as the arches
            if ((k >= 2 || lowFace) && (xm < S.faceF || (xm < S.bumpF && k < (P.bumperK ?? K.WAIST)))) panel = 'bumperF';
            if ((k >= 2 || lowFace) && (xm > S.faceR || (xm > S.bumpR && k < (P.bumperK ?? K.WAIST)))) panel = 'bumperR';
            if (panel !== 'shell' && P.blackBumpers) { mat = TRIM; col = C_DARK; }
            // doors: from the rocker to the top of the glass
            if (di >= 0 && k >= K.ROCKER && k < K.RAIL) panel = doorName(di, s);
            // side glass
            if (k >= K.GLASS && k < K.RAIL && whole && xm > S.dloF && xm < S.dloR && !P.open) {
                if (atPillar) { if (pillarMat) { mat = pillarMat; col = C_DARK; } }
                else { glass = true; pane = di >= 0 ? panel : 'q' + (s > 0 ? 'L' : 'R'); }
            }
            // windscreen and rear window
            if (k >= K.ROOF && whole && xm > S.dloF - 0.001 && xm < roofX0 - gm + 0.001) { glass = true; pane = 'ws'; }
            if (k >= K.ROOF && whole && xm > roofX1 + gm - 0.001 && xm < rwX - gm + 0.001 && P.rearGlass !== false && !P.panel) { glass = true; pane = 'rw'; }
            if (P.glassRoof && k >= K.ROOF + 1 && whole && xm > roofX0 + 0.12 && xm < roofX1 - 0.08) { glass = true; pane = 'roof'; }
            if (P.sunroof && k >= K.ROOF + 2 && whole && xm > sunX0 && xm < sunX1) { glass = true; pane = 'sun'; }
            // the scuttle under the windscreen
            if (k >= K.ROOF && !whole && !flat && xm < roofX0) { mat = TRIM; col = C_DARK; }
            if (cabCol && k >= K.EDGE && g1 > 0.001 && xm > roofX0 - 0.1 && !glass) { mat = CLOTH; col = cabCol; }
            // bonnet and boot
            if (k >= K.GLASS + 1 && flat && xm > bonnetX0 && xm < bonnetX1) panel = 'bonnet';
            if (bootKind === 'lid' && k >= K.GLASS + 1 && flat && xm > rwX + 0.04 && xm < S.faceR) panel = 'boot';
            if (bootKind === 'hatch' && k >= K.GLASS + 1 && xm > roofX1 + 0.02 && xm < S.faceR) panel = 'boot';
            if (bootKind === 'tailgate' && k >= K.EDGE && xm > L - 0.07 && xm < S.faceR) panel = 'boot';
            if (inBed && k >= K.GLASS) { mat = TRIM; col = [0.07, 0.07, 0.075]; }
            // liveries
            if (mat === PAINT && P.police) {
                const door = di >= 0 && k < K.EDGE;
                col = CITY_COP ? CITY_COP : door ? [0.95, 0.95, 0.95] : [0.04, 0.045, 0.05]; mat = [0, 0.28, 0.4, 0];
            }
            if (mat === PAINT && P.stripes && (k === NK - 3 || k === NK - 4) && !glass) { col = [0.95, 0.95, 0.95]; mat = [0, 0.3, 0.2, 0]; }
            if (mat === PAINT && P.steel) { mat = [0, 0.3, 0.95, 0]; col = [0.6, 0.61, 0.63]; }
            if (mat === PAINT && tone && k >= K.EDGE && g1 > 0.001 && xm > cowlX) { mat = [0, 0.35, 0.3, 0]; col = tone; }
            if (glass) { mat = GLASSM; col = C_GLASS; }
            const a = vid(i, f, s), b = vid(i, f2, s), c = vid(i + 1, f, s), d = vid(i + 1, f2, s);
            // (round 27) on the denser grid the hidden lining inside the panels is laid on the original steps only: one quad per
            // step of the section instead of three or four (it sits 2 cm behind the skin; finer would cost vertices for nothing)
            let lin = null;
            if (DENSE) {
                if (f === firstRow[k]) { const g2 = firstRow[k + 1] ?? NKF - 1, la = vid(i, f, s), lb = vid(i, g2, s), lc = vid(i + 1, f, s), ld = vid(i + 1, g2, s); lin = s > 0 ? [la, lc, lb, ld] : [la, lb, lc, ld]; }
                else lin = false;
            }
            quads.push(s > 0 ? { a, b: c, c: b, d, panel, mat, col, pane, glass, xm, k, s, reg: regOf(k), lin } : { a, b, c, d, panel, mat, col, pane, glass, xm, k, s, reg: regOf(k), lin });
        }
    }
    // smooth normals over the grid (taken from the swept shape), kept apart across crisp edges
    const NR = (crease ? 2 : 1) * (hard ? 2 : 1) > 1 ? 4 : 1;
    const VN = new Float32Array(NR * NV * 3);
    const acc = (i0, i1, i2, r) => {
        const ax = VB[i0 * 3], ay = VB[i0 * 3 + 1], az = VB[i0 * 3 + 2];
        const e1x = VB[i1 * 3] - ax, e1y = VB[i1 * 3 + 1] - ay, e1z = VB[i1 * 3 + 2] - az;
        const e2x = VB[i2 * 3] - ax, e2y = VB[i2 * 3 + 1] - ay, e2z = VB[i2 * 3 + 2] - az;
        const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        const o = r * NV * 3;
        for (const i of [i0, i1, i2]) { VN[o + i * 3] += nx; VN[o + i * 3 + 1] += ny; VN[o + i * 3 + 2] += nz; }
        return nx * nx + ny * ny + nz * nz;
    };
    for (const q of quads) { const r = NR > 1 ? q.reg : 0; q.ok1 = acc(q.a, q.b, q.c, r) > 1e-16; q.ok2 = acc(q.c, q.b, q.d, r) > 1e-16; }
    for (let i = 0; i < VN.length; i += 3) { const l = Math.hypot(VN[i], VN[i + 1], VN[i + 2]) || 1; VN[i] /= l; VN[i + 1] /= l; VN[i + 2] /= l; }
    // ---------------------------------------------------------------- emit
    const B = {};    // panel -> { skin, rest, glass }
    const bk = (panel) => B[panel] || (B[panel] = { skin: new Bucket(warp), rest: new Bucket(warp), glass: new Bucket(warp) });
    const put = (bkt, i, col, mat, r = 0, off = 0, u = 0, w = 0) => {
        const o = (NR > 1 ? r : 0) * NV * 3 + i * 3;
        bkt.v(VP[i * 3] + VN[o] * off, VP[i * 3 + 1] + VN[o + 1] * off, VP[i * 3 + 2] + VN[o + 2] * off, VN[o], VN[o + 1], VN[o + 2], col, mat, u, w);
    };
    const paneUV = {};
    const linerOf = (q) => full && q.k >= 2 && !q.glass && (q.panel !== 'shell' ? !q.panel.startsWith('bumper') : q.xm > cowlX - 0.05 && q.xm < S.cabEnd + 0.05);
    const LINER = P.liner ? hexCol(P.liner) : [0.1, 0.1, 0.105];
    for (const q of quads) {
        const pb = bk(full ? q.panel : 'shell');
        if (q.glass && full) {
            // uv: a 0..1 box over each pane, for the crack pattern
            const g = pb.glass, pu = paneUV[q.pane] || (paneUV[q.pane] = { z0: 1e9, z1: -1e9, y0: 1e9, y1: -1e9, x0: 1e9, x1: -1e9, list: [] });
            pu.list.push({ g, at: g.count, n: 6, panel: q.panel });
            for (const i of [q.a, q.b, q.c, q.c, q.b, q.d]) put(g, i, C_GLASS, GLASSM, q.reg);
            for (let v = g.count - 6; v < g.count; v++) {
                const x = g.p[v * 3], y = g.p[v * 3 + 1], z = g.p[v * 3 + 2];
                pu.z0 = Math.min(pu.z0, z); pu.z1 = Math.max(pu.z1, z); pu.y0 = Math.min(pu.y0, y); pu.y1 = Math.max(pu.y1, y); pu.x0 = Math.min(pu.x0, x); pu.x1 = Math.max(pu.x1, x);
            }
            continue;
        }
        const t = pb.skin;
        if (q.ok1) { put(t, q.a, q.col, q.mat, q.reg); put(t, q.b, q.col, q.mat, q.reg); put(t, q.c, q.col, q.mat, q.reg); }
        if (q.ok2) { put(t, q.c, q.col, q.mat, q.reg); put(t, q.b, q.col, q.mat, q.reg); put(t, q.d, q.col, q.mat, q.reg); }
        if (q.lin !== false && linerOf(q)) {
            const r = pb.rest, o = -0.02;
            const [a, b, c, d] = q.lin || [q.a, q.b, q.c, q.d], ok1 = q.lin ? true : q.ok1, ok2 = q.lin ? true : q.ok2;
            if (ok1) { put(r, a, LINER, CLOTH, q.reg, o); put(r, c, LINER, CLOTH, q.reg, o); put(r, b, LINER, CLOTH, q.reg, o); }
            if (ok2) { put(r, c, LINER, CLOTH, q.reg, o); put(r, d, LINER, CLOTH, q.reg, o); put(r, b, LINER, CLOTH, q.reg, o); }
        }
    }
    // pane uvs (the wider of the pane's two horizontal extents against its height)
    const panes = {};
    for (const [name, pu] of Object.entries(paneUV)) {
        const alongX = pu.x1 - pu.x0 > pu.z1 - pu.z0;
        for (const e of pu.list) for (let v = 0; v < e.n; v++) {
            const o = (e.at + v) * 3;
            const h = alongX ? (e.g.p[o] - pu.x0) / Math.max(0.01, pu.x1 - pu.x0) : (e.g.p[o + 2] - pu.z0) / Math.max(0.01, pu.z1 - pu.z0);
            e.g.u[(e.at + v) * 2] = h * 0.5; e.g.u[(e.at + v) * 2 + 1] = (e.g.p[o + 1] - pu.y0) / Math.max(0.01, pu.y1 - pu.y0);
        }
        panes[name] = { c: [(pu.x0 + pu.x1) / 2, (pu.y0 + pu.y1) / 2, (pu.z0 + pu.z1) / 2], size: [pu.x1 - pu.x0, pu.y1 - pu.y0, pu.z1 - pu.z0], ranges: pu.list.map((e) => ({ panel: e.panel, at: e.at, n: e.n })) };
    }
    // the tips: the sliver where the upper and lower lines meet
    // (round 20) in the body's colour, as the bumper round it: on some shapes this "sliver" is the whole lower
    // face of the bumper, and dark it read as a big black box (Mini keeps it as it was)
    const capCol = MINI ? C_DARK : P.blackBumpers ? C_DARK : P.police ? [0.04, 0.045, 0.05] : P.steel ? [0.6, 0.61, 0.63] : C_WHITE;
    const capMat = MINI ? TRIM : P.blackBumpers ? TRIM : P.police ? [0, 0.28, 0.4, 0] : P.steel ? [0, 0.3, 0.95, 0] : PAINT;
    for (const [i, front] of [[0, true], [NS - 1, false]]) {
        const r = frings[i], z = xMid - xs[i], nz = front ? 1 : -1;
        const t = bk(full ? (front ? 'bumperF' : 'bumperR') : 'shell').skin;
        for (let k = 0; k < NKF - 1; k++) {
            const x0 = r[k * 2], y0 = r[k * 2 + 1], x1 = r[k * 2 + 2], y1 = r[k * 2 + 3];
            if (Math.abs(y1 - y0) < 1e-5) continue;
            const A = [-x0, y0], Bq = [x0, y0], Cq = [-x1, y1], D = [x1, y1];
            for (const p of front ? [A, Bq, Cq, Cq, Bq, D] : [A, Cq, Bq, Cq, D, Bq]) t.v(p[0], p[1], z, 0, 0, nz, capCol, capMat);
        }
    }
    // shut lines round every panel and rubbers round every pane (full detail only)
    if (full) {
        const strip = (edges, w, off, col, mat, bucketOf) => {
            for (const e of edges.values()) {
                if (e.n !== 1) continue;
                const t = bucketOf(e), i = e.i, j = e.j, ro = (NR > 1 ? e.reg : 0) * NV * 3;
                const dx = VB[j * 3] - VB[i * 3], dy = VB[j * 3 + 1] - VB[i * 3 + 1], dz = VB[j * 3 + 2] - VB[i * 3 + 2];
                if (dx * dx + dy * dy + dz * dz < 1e-8) continue;
                const side = (v) => {
                    const nx = VN[ro + v * 3], ny = VN[ro + v * 3 + 1], nz = VN[ro + v * 3 + 2];
                    let tx = ny * dz - nz * dy, ty = nz * dx - nx * dz, tz = nx * dy - ny * dx;
                    const l = Math.hypot(tx, ty, tz) || 1; tx *= w / l; ty *= w / l; tz *= w / l;
                    const px = VP[v * 3] + nx * off, py = VP[v * 3 + 1] + ny * off, pz = VP[v * 3 + 2] + nz * off;
                    return [[px - tx, py - ty, pz - tz], [px + tx, py + ty, pz + tz], [nx, ny, nz]];
                };
                const [a0, a1, an] = side(i), [b0, b1, bn] = side(j);
                for (const [p, n] of [[a0, an], [a1, an], [b0, bn], [b0, bn], [a1, an], [b1, bn], [a0, an], [b0, bn], [a1, an], [b0, bn], [b1, bn], [a1, an]]) t.v(p[0], p[1], p[2], n[0], n[1], n[2], col, mat);
            }
        };
        const edgesOf = (keyOf, pick) => {
            const edges = new Map();
            const E = (key, panel, i, j, reg) => { const k2 = key + '|' + (i < j ? i + '_' + j : j + '_' + i); const e = edges.get(k2); if (e) e.n++; else edges.set(k2, { panel, i, j, n: 1, reg }); };
            for (const q of quads) { if (!pick(q)) continue; const key = keyOf(q); E(key, q.panel, q.a, q.b, q.reg); E(key, q.panel, q.b, q.d, q.reg); E(key, q.panel, q.d, q.c, q.reg); E(key, q.panel, q.c, q.a, q.reg); }
            return edges;
        };
        // (round 20: shut lines a little wider, so the panel gaps read from a few metres away; the same vertices, so the baked shading still fits)
        strip(edgesOf((q) => q.panel, (q) => q.panel !== 'shell' && q.k >= 2), MINI ? 0.0026 : 0.0042, 0.003, C_LINE, TRIM, (e) => bk(e.panel).rest);
        const rubCol = P.chromeTrim ? [0.82, 0.84, 0.86] : [0.02, 0.02, 0.022], rubMat = P.chromeTrim ? CHROME : RUBBER;
        strip(edgesOf((q) => q.pane, (q) => q.glass), P.chromeTrim ? 0.009 : 0.011, 0.004, rubCol, rubMat, (e) => bk(e.panel).rest);
    }
    // ---------------------------------------------------------------- everything that is not the loft
    const ctx = { P, S, lod, full, xs, rings, B, bk, warp, W3, extras: {}, lampRanges: [], points: {} };
    const tmp = new Float32Array(NK * 2);
    // the surface point on the side at height y, station x
    const latIn = (r, y) => {
        let best = -1;
        for (let k = 1, nk = r.length / 2; k < nk - 1; k++) {
            const y0 = r[k * 2 + 1], y1 = r[k * 2 + 3];
            if ((y >= y0 && y <= y1) || (y >= y1 && y <= y0)) {
                const u = Math.abs(y1 - y0) < 1e-6 ? 0 : (y - y0) / (y1 - y0);
                best = Math.max(best, r[k * 2] + (r[k * 2 + 2] - r[k * 2]) * u);
            }
        }
        return best;
    };
    // (round 20: on the finer section where the full body has one, so what is laid on it sits on the rounded skin)
    const onSkin = (r, x, gh) => skinRing(r, x, gh);
    ctx.latAt = (x, y) => { const gh = S.ring(x, tmp); return latIn(onSkin(tmp, x, gh), y); };
    // how far in from an end the body first reaches (lat, y): cross-sections over the
    // first 60 cm of each end, closer together towards the tip, are worked out once
    const NT = 56, DEPTH = 0.6, tx = (i) => DEPTH * (i / NT) * (i / NT), table = { true: [], false: [] };
    for (const front of [true, false]) for (let i = 0; i <= NT; i++) { const r = new Float32Array(NK * 2); const xq = front ? tx(i) : L - tx(i), gh = S.ring(xq, r); table[front].push(onSkin(r, xq, gh)); }
    ctx.depth = (front, lat, y) => {
        const t = table[front];
        let prev = latIn(t[0], y);
        if (prev >= lat) return 0;
        for (let i = 1; i <= NT; i++) {
            const cur = latIn(t[i], y);
            if (cur >= lat) return tx(i - 1) + (tx(i) - tx(i - 1)) * (prev < 0 ? 1 : (lat - prev) / Math.max(1e-6, cur - prev));
            prev = cur;
        }
        return null;
    };
    // a piece laid on the side of the body between two stations and two heights (side = 1 left, -1 right):
    // intakes, vents, mouldings, lettering. opts: off (clearance), uv ([u0, v0, u1, v1] or metres), lean (the top is moved along x)
    ctx.sidePatch = (bucket, side, x0, x1, y0, y1, col, mat, opts = {}) => {
        const nx = Math.max(1, Math.ceil(Math.abs(x1 - x0) / 0.07)), ny = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 0.07)), off = opts.off ?? 0.005;
        const pts = [];
        for (let j = 0; j <= ny; j++) {
            const row = [];
            for (let i = 0; i <= nx; i++) {
                const fu = i / nx, fv = j / ny, y = y0 + (y1 - y0) * fv, x = x0 + (x1 - x0) * fu + (opts.lean || 0) * fv;
                let lat = ctx.latAt(x, y);
                if (lat < 0) lat = S.half(x);
                const q = [side * lat, y, xMid - x];
                if (opts.uv) { q.u = opts.uv[0] + (opts.uv[2] - opts.uv[0]) * (side > 0 ? 1 - fu : fu); q.w = opts.uv[1] + (opts.uv[3] - opts.uv[1]) * fv; } else { q.u = (x - x0); q.w = y - y0; }
                row.push(q);
            }
            pts.push(row);
        }
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
            const a = pts[j][Math.max(0, i - 1)], b = pts[j][Math.min(nx, i + 1)], d = pts[Math.max(0, j - 1)][i], e = pts[Math.min(ny, j + 1)][i];
            const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [e[0] - d[0], e[1] - d[1], e[2] - d[2]];
            let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const l = Math.hypot(n[0], n[1], n[2]) || 1;
            n = [n[0] / l, n[1] / l, n[2] / l];
            if (n[0] * side < 0) n = [-n[0], -n[1], -n[2]];
            pts[j][i].n = n;
        }
        const V = (q) => bucket.v(q[0] + q.n[0] * off, q[1] + q.n[1] * off, q[2] + q.n[2] * off, q.n[0], q.n[1], q.n[2], col, mat, q.u, q.w);
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
            const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i], d = pts[j + 1][i + 1];
            const flip = (side > 0) === (x1 > x0) === (y1 > y0);
            if (flip) { V(a); V(c); V(b); V(b); V(c); V(d); } else { V(a); V(b); V(c); V(c); V(b); V(d); }
        }
    };
    addCabin(ctx);
    if (!S.noArch) addWells(ctx);
    addFaces(ctx);
    addFittings(ctx);
    if (full) addUnderside(ctx);
    if (full && !MINI) addEngineBay(ctx);      // (round 28) the engine of the car's real layout under the bonnet or lid
    // ---------------------------------------------------------------- geometries
    const out = { id, lod, profile: P, shape: S, xMid, panes };
    // (round 20) detail added after the shading was baked goes last, so the baked values still
    // fit the vertices before it (carao.js applyAo)
    if (full && !S.noArch && !MINI) addArchLips(ctx);      // (the Mini edition keeps its cars as they were)
    if (full && !MINI) addDetail(ctx);
    const geoOf = (panel) => {
        const b = B[panel];
        if (!b) return null;
        const list = [b.skin.geometry()];
        if (b.rest.count) list.push(b.rest.geometry());
        if (b.tail && b.tail.count) list.push(b.tail.geometry());
        const g = merge(list);
        g.userData.skinVerts = b.skin.count;
        if (b.tail && b.tail.count) g.userData.tailVerts = b.tail.count;
        return g;
    };
    const glassOf = (panel) => {
        const b = B[panel];
        if (!b || !b.glass.count) return null;
        return b.glass.plain();
    };
    out.geometry = geoOf('shell');
    out.bodyVerts = B.shell.skin.count;
    out.glass = glassOf('shell');
    out.parts = {};
    if (full) {
        const edgeAt = (x) => { S.ring(x, tmp); return [tmp[K.EDGE * 2], tmp[K.EDGE * 2 + 1], tmp[K.WAIST * 2], tmp[K.ROCKER * 2 + 1]]; };
        for (const name of Object.keys(B)) {
            if (name === 'shell') continue;
            const part = { name, geometry: geoOf(name), glass: glassOf(name) };
            if (name.startsWith('door')) {
                const d = S.doors[name[4] === 'F' ? 0 : 1], s = name[5] === 'L' ? 1 : -1;
                const [, yE, lw, yRock] = edgeAt(d.x0 + 0.02);
                part.hinge = W3([s * (lw - 0.02), 0.7, xMid - d.x0]); part.axis = [0, 1, 0]; part.sign = -s; part.max = P.doorMax ?? 1.15;
                part.centre = W3([s * lw, (yRock + yE) / 2, xMid - (d.x0 + d.x1) / 2]);
                const hx = d.x1 - 0.17, hy = S.belt(hx) - 0.085;
                part.handle = W3([s * (ctx.latAt(hx, hy) + 0.02), hy, xMid - hx]);
                part.sill = yRock; part.top = S.top((d.x0 + d.x1) / 2); part.x0 = d.x0; part.x1 = d.x1;
            } else if (name === 'bonnet') {
                // hinged at the scuttle; a rear-engined car's front lid is hinged the same way
                part.hinge = [0, S.top(bonnetX1), xMid - bonnetX1];
                part.axis = [1, 0, 0]; part.sign = -1; part.max = 0.95;
                part.centre = [0, S.top(cowlX / 2), xMid - cowlX / 2];
            } else if (name === 'boot') {
                if (bootKind === 'lid') { part.hinge = [0, S.top(rwX + 0.04), xMid - (rwX + 0.04)]; part.sign = 1; part.max = 1.2; }
                else if (bootKind === 'hatch') { part.hinge = [0, S.top(roofX1 + 0.02), xMid - (roofX1 + 0.02)]; part.sign = 1; part.max = 1.25; }
                else { part.hinge = [0, S.top(L - 0.07) - (P.bed || 0.5), xMid - (L - 0.03)]; part.sign = -1; part.max = 1.5; }
                part.axis = [1, 0, 0];
                part.centre = [0, P.deckH, xMid - (L - 0.3)];
            } else if (name.startsWith('bumper')) {
                part.loose = true;
                part.centre = [0, name === 'bumperF' ? S.tipH : S.tailTip, name === 'bumperF' ? xMid - 0.1 : xMid - L + 0.1];
            } else if (name.startsWith('mirror')) {
                part.loose = true;
                part.centre = ctx.extras[name];
            }
            out.parts[name] = part;
        }
        // per door, in the car's frame: the outside handle, the lock under it (on keyed cars),
        // the middle of its window, the sill; the driver's (front left) also under plain names
        const doors = {};
        for (const [name, key] of [['doorFL', 'fl'], ['doorFR', 'fr'], ['doorRL', 'rl'], ['doorRR', 'rr']]) {
            const part = out.parts[name];
            if (!part) continue;
            const d = S.doors[name[4] === 'F' ? 0 : 1], sd = name[5] === 'L' ? 1 : -1;
            const hx = d.x1 - 0.17, hy = S.belt(hx) - 0.085, wx = (d.x0 + d.x1) / 2 + 0.05, wy = (S.belt(wx) + S.top(wx)) / 2;
            const v = (a) => ({ x: +a[0].toFixed(3), y: +a[1].toFixed(3), z: +a[2].toFixed(3) });
            doors[key] = {
                handle: v(part.handle),
                lock: (P.securityLevel || 3) <= 2 && key[0] === 'f' ? v(W3([sd * (ctx.latAt(hx, hy - 0.045) + 0.006), hy - 0.045, xMid - (hx + 0.05)])) : null,
                window: v(W3([sd * Math.max(0.2, ctx.latAt(wx, wy) - 0.02), wy, xMid - wx])),
                hinge: v(part.hinge), sill: +part.sill.toFixed(3),
            };
        }
        ctx.points.doors = doors;
        if (doors.fl) { ctx.points.doorHandle = doors.fl.handle; ctx.points.doorLock = doors.fl.lock; ctx.points.windowDriver = doors.fl.window; }
    }
    // (round 20) lamps laid in a panel's tail count from the start of the rest, as the others do (carparts.js breakLamp)
    for (const l of ctx.lampRanges) if (l.tail) { const b = B[full && B[l.panel] ? l.panel : 'shell']; l.start += b.rest.count; delete l.tail; }
    out.lamps = ctx.lampRanges;
    out.spec = null;
    out.wheels = [];
    for (const [a, ax] of [[0, rax], [1, fax]]) for (const s of [-1, 1]) {
        // (a tractor's front wheels are smaller than its rear ones)
        const r = a === 1 ? P.wrF ?? P.wr : P.wr, w = a === 1 ? P.twF ?? P.tw : P.tw;
        out.wheels.push({ x: s * ((a === 1 ? P.trackF ?? P.track : P.track) / 2), y: r, z: xMid - ax, r, w, front: a === 1, left: s > 0 });
    }
    // wheels that are only there to be seen: twin rear wheels, further axles
    out.extraWheels = [];
    if (P.duals) for (const s of [-1, 1]) out.extraWheels.push({ x: s * (P.track / 2 - P.tw * 1.08), y: P.wr, z: xMid - rax, r: P.wr, w: P.tw, left: s > 0, like: s > 0 ? 1 : 0, inner: true });
    for (const ax of P.axles || []) for (const s of [-1, 1]) {
        out.extraWheels.push({ x: s * (P.track / 2), y: P.wr, z: xMid - ax, r: P.wr, w: P.tw, left: s > 0, like: s > 0 ? 1 : 0 });
        if (P.duals) out.extraWheels.push({ x: s * (P.track / 2 - P.tw * 1.08), y: P.wr, z: xMid - ax, r: P.wr, w: P.tw, left: s > 0, like: s > 0 ? 1 : 0, inner: true });
    }
    const headY = ctx.headY ?? P.noseH - 0.1, tailY = ctx.tailY ?? P.tailH - 0.1;
    out.lights = { headY, tailY, zF: xMid, zR: xMid - L };
    // where people sit and what they hold
    const seatX = ctx.seatX, seatY = ctx.seatY, seatLat = ctx.seatLat;
    out.seats = [{ x: seatLat, y: seatY, z: xMid - seatX }, { x: -seatLat, y: seatY, z: xMid - seatX }];
    out.steer = ctx.steer;
    out.engineAt = frontEngine ? [0, S.top(cowlX * 0.5), xMid - cowlX * 0.5] : [0, S.top(L - 0.5), xMid - (L - 0.6)];
    out.exhaustAt = ctx.exhaustAt || [0, 0.3, xMid - L];
    out.bonnetCam = { x: 0, y: S.top(cowlX + 0.1) + 0.4, z: xMid - (cowlX + 0.12) };
    out.eyeCam = { x: seatLat, y: seatY + 0.62, z: xMid - seatX + 0.08 };
    out.plateAt = ctx.plateAt;
    out.points = ctx.points;
    out.moving = ctx.moving || {};       // small pieces the car turns itself: steering wheel, needles (full detail)
    return out;
}

// ------------------------------------------------------------------ the finer cross-section (round 20)
// A ring of NK points made NK-1 times `fine` steps: a Hermite curve through the points, its tangents
// along the neighbours but no longer than the shorter step beside them (so it rounds a corner without
// bulging past tight steps such as an arch lip)
const FINE_SEGS = (() => {
    const split = new Set([5, 6, 7, 8, 9, 10, 14, 15, 16, 17]), counts = [], base = [];
    for (let k = 0; k < NK - 1; k++) { const c = split.has(k) ? 2 : 1; counts.push(c); for (let j = 0; j < c; j++) base.push(k); }
    base.push(NK - 1);
    return { counts, base, rows: base.length };
})();
// (round 27) the denser section of a car with its own body definition: the side (sill to the edge of the bonnet or
// belt) in three, the shoulder, rail, roof edge and roof in two, the flat side glass as it was
const DENSE_SEGS = (() => {
    const counts = [], base = [];
    for (let k = 0; k < NK - 1; k++) { const c = k <= 1 ? 1 : k <= 9 ? 3 : k >= 11 && k <= 13 ? 1 : 2; counts.push(c); for (let j = 0; j < c; j++) base.push(k); }
    base.push(NK - 1);
    // the ledge from the body's edge in to the foot of the glass is straight (a curve through it folded under itself)
    return { counts, base, rows: base.length, linear: new Set([K.EDGE]) };
})();
function fineRing(r, seg) {
    const out = new Float32Array(seg.rows * 2);
    const P = (k) => { k = Math.max(0, Math.min(NK - 1, k)); return [r[k * 2], r[k * 2 + 1]]; };
    const tan = (k) => {
        const a = P(k - 1), b = P(k), c = P(k + 1);
        let dx = c[0] - a[0], dy = c[1] - a[1]; const l = Math.hypot(dx, dy);
        if (l < 1e-9) return [0, 0];
        const m = Math.min(Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e9, Math.hypot(c[0] - b[0], c[1] - b[1]) || 1e9);
        return [dx / l * m, dy / l * m];
    };
    let o = 0;
    for (let k = 0; k < NK - 1; k++) {
        const p1 = P(k), p2 = P(k + 1), lin = seg.linear && seg.linear.has(k), t1 = lin ? [0, 0] : tan(k), t2 = lin ? [0, 0] : tan(k + 1), fine = seg.counts[k];
        for (let j = 0; j < fine; j++) {
            const t = j / fine, t2_ = t * t, t3 = t2_ * t;
            const h1 = 2 * t3 - 3 * t2_ + 1, h2 = t3 - 2 * t2_ + t, h3 = -2 * t3 + 3 * t2_, h4 = t3 - t2_;
            out[o++] = h1 * p1[0] + h2 * t1[0] + h3 * p2[0] + h4 * t2[0];
            out[o++] = h1 * p1[1] + h2 * t1[1] + h3 * p2[1] + h4 * t2[1];
        }
    }
    out[o++] = r[(NK - 1) * 2]; out[o++] = r[(NK - 1) * 2 + 1];
    return out;
}

// ------------------------------------------------------------------ arch lips (round 20)
// The rolled edge of each wheel arch: a half-round bead that turns from the outside of the
// wing over the edge into the well, so the opening catches a line of light as a real
// wing's pressed lip does. In the body colour (dark on cars with cladding or a livery
// there). Skipped where a door's cut runs through the arch, so nothing stays behind when it
// opens. It is part of the shell, so it follows the soft-body cage and the dents.
function addArchLips(ctx) {
    const { P, S } = ctx, { xMid, archR } = S;
    const t = ctx.bk('shell').tail || (ctx.bk('shell').tail = new Bucket(ctx.warp));
    const dark = P.cladding || P.police || P.blackArches;
    const col = dark ? C_DARK : P.steel ? [0.6, 0.61, 0.63] : C_WHITE, mat = dark ? TRIM : P.steel ? [0, 0.3, 0.95, 0] : PAINT;
    const NA = 16, NP = 5, rr = Math.min(0.012, archR * 0.035), R = archR + 0.003;
    const a0 = Math.asin(Math.max(-0.95, Math.min(0.2, (S.sill + 0.02 - P.wr) / archR)));
    const inDoor = (x) => S.doors.some((d) => x > d.x0 - 0.01 && x < d.x1 + 0.01);
    const ring = new Array(NP + 1);
    for (const ax of [S.fax, S.rax]) for (const s of [1, -1]) {
        let prev = null;
        for (let i = 0; i <= NA; i++) {
            const a = a0 + (i / NA) * (Math.PI - 2 * a0), ca = Math.cos(a), sa = Math.sin(a);
            const x = ax - R * ca, y = P.wr + R * sa;
            if (inDoor(x)) { prev = null; continue; }
            let lat = ctx.latAt(x, y + 0.012);
            if (!(lat > 0)) lat = S.half(x) + S.flare;
            // local frame: out (sideways, away from the car), rad (away from the wheel's centre)
            const rx = 0, ry = sa, rz = ca;
            const cx = s * (lat - rr * 0.6), cy = y + ry * rr * 0.4, cz = xMid - x + rz * rr * 0.4;
            const cur = [];
            for (let k = 0; k <= NP; k++) {
                const th = -0.5 + (k / NP) * (Math.PI + 0.5);      // from the wing's face, over the edge, into the well
                const ox = Math.cos(th), orad = -Math.sin(th);
                const nx = s * ox + rx * orad, ny = ry * orad, nz = rz * orad;
                cur.push([cx + nx * rr, cy + ny * rr, cz + nz * rr, nx, ny, nz]);
            }
            if (prev) for (let k = 0; k < NP; k++) {
                const A = prev[k], B2 = prev[k + 1], C = cur[k], D = cur[k + 1];
                const quad = s > 0 ? [A, C, B2, B2, C, D] : [A, B2, C, C, B2, D];
                for (const q of quad) t.v(q[0], q[1], q[2], q[3], q[4], q[5], col, mat);
            }
            prev = cur;
        }
    }
    void ring;
}

// ------------------------------------------------------------------ wheel wells
function addWells(ctx) {
    const { P, S, full } = ctx, { xMid, archR } = S;
    const t = ctx.bk('shell').rest;
    const na = full ? 10 : 4;
    for (const ax of [S.fax, S.rax]) for (const s of [1, -1]) {
        const xo = s * (S.half(ax) + S.flare - 0.02), xi = s * S.wellIn;
        const R = archR + 0.01;
        for (let i = 0; i < na; i++) {
            const a0 = (i / na) * Math.PI, a1 = ((i + 1) / na) * Math.PI;
            const z0 = xMid - (ax - R * Math.cos(a0)), y0 = P.wr + R * Math.sin(a0), z1 = xMid - (ax - R * Math.cos(a1)), y1 = P.wr + R * Math.sin(a1);
            const n0 = [0, -Math.sin(a0), -Math.cos(a0)], n1 = [0, -Math.sin(a1), -Math.cos(a1)];
            const q = [[xo, y0, z0, n0], [xi, y0, z0, n0], [xo, y1, z1, n1], [xi, y1, z1, n1]];
            const order = s > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 2, 1, 3];
            for (const k of order) t.v(q[k][0], q[k][1], q[k][2], q[k][3][0], q[k][3][1], q[k][3][2], C_UNDER, RUBBER);
            // inner wall
            const c = [xi, P.wr, xMid - ax];
            const w = s > 0 ? [c, [xi, y0, z0], [xi, y1, z1]] : [c, [xi, y1, z1], [xi, y0, z0]];
            for (const p of w) t.v(p[0], p[1], p[2], s, 0, 0, C_UNDER, RUBBER);
        }
        // the lower ends of the tub, down to the sill
        for (const e of [-1, 1]) {
            const z = xMid - (ax + e * R), y0 = S.sill, y1 = P.wr;
            const q = [[xo, y0, z], [xi, y0, z], [xo, y1, z], [xi, y1, z]];
            const order = (s > 0) === (e < 0) ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 2, 1, 3];
            for (const k of order) t.v(q[k][0], q[k][1], q[k][2], 0, 0, e, C_UNDER, RUBBER);
        }
    }
}

// ------------------------------------------------------------------ the far body
const FAR_K = [2, 7, 10, 12, 14, 15, 21];
function buildFarBody(id) {
    const P = PROFILES[id], S = shapeOf(id), { L, xMid } = S;
    const cand = [0.012, Math.max(0.06, S.lean), S.cowlX - 0.05, S.dloF, S.roofX0, S.roofX1, S.rwX - 0.03, S.twoBox ? L - S.tailLean - 0.01 : S.rwX + 0.04, L - Math.max(0.06, S.tailLean), L - 0.012];
    const xs = cand.filter((x, i, a) => i === 0 || x > a[i - 1] + 0.03);
    const tmp = new Float32Array(NK * 2);
    const bk = new Bucket();
    const rings = xs.map((x) => { const gh = S.ring(x, tmp); return { gh, r: FAR_K.map((k) => [tmp[k * 2] + (k < K.EDGE ? S.flare : 0), Math.max(tmp[k * 2 + 1], k === 2 ? S.sill : 0), xMid - S.bend(x, tmp[k * 2])]) }; });
    const polP = P.police;
    const paint = (xm, k) => (polP ? [xm > S.cowlX && xm < S.rwX && k < 2 ? [0.95, 0.95, 0.95] : [0.04, 0.045, 0.05], [0, 0.28, 0.4, 0]] : P.steel ? [[0.6, 0.61, 0.63], [0, 0.3, 0.95, 0]] : [C_WHITE, PAINT]);
    for (let i = 0; i < xs.length - 1; i++) {
        const a = rings[i], b = rings[i + 1], xm = (xs[i] + xs[i + 1]) / 2, whole = Math.min(a.gh, b.gh) > 0.99;
        for (const s of [1, -1]) for (let k = 0; k < FAR_K.length - 1; k++) {
            let [col, mat] = paint(xm, k);
            const glass = whole && (((k === 3) && xm > S.dloF && xm < S.dloR) || (k === 5 && (xm < S.roofX0 || (xm > S.roofX1 && !P.panel && P.rearGlass !== false))));
            if (glass) { col = C_GLASS; mat = GLASSM; }
            const p = [[s * a.r[k][0], a.r[k][1], a.r[k][2]], [s * a.r[k + 1][0], a.r[k + 1][1], a.r[k + 1][2]], [s * b.r[k][0], b.r[k][1], b.r[k][2]], [s * b.r[k + 1][0], b.r[k + 1][1], b.r[k + 1][2]]];
            const o = s > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 2, 1, 3];
            bk.tri(p[o[0]], p[o[1]], p[o[2]], col, mat); bk.tri(p[o[3]], p[o[4]], p[o[5]], col, mat);
        }
    }
    for (const [i, front] of [[0, true], [xs.length - 1, false]]) {
        const r = rings[i].r, [col, mat] = paint(-1, 9);
        for (let k = 0; k < FAR_K.length - 1; k++) {
            const A = [-r[k][0], r[k][1], r[k][2]], Bq = [r[k][0], r[k][1], r[k][2]], Cq = [-r[k + 1][0], r[k + 1][1], r[k + 1][2]], D = [r[k + 1][0], r[k + 1][1], r[k + 1][2]];
            if (front) { bk.tri(A, Bq, Cq, col, mat); bk.tri(Cq, Bq, D, col, mat); } else { bk.tri(A, Cq, Bq, col, mat); bk.tri(Cq, D, Bq, col, mat); }
        }
    }
    const parts = [bk.geometry()];
    const hw = P.W / 2;
    for (const s of [1, -1]) {
        parts.push(box(0.34, 0.1, 0.05, 0xfff8e8, s * hw * 0.62, P.noseH - 0.1, xMid - S.lean * 0.8 - 0.04, [0, 0.1, 0.5, LAMPK.HEAD], -0.5));
        parts.push(box(0.34, 0.1, 0.05, 0xff1808, s * hw * 0.64, S.knee - 0.1, xMid - L + S.tailLean * 0.8 + 0.04, [0, 0.2, 0.2, LAMPK.TAIL], 0.4));
        for (const ax of [S.fax, S.rax, ...(P.axles || [])]) { const r = ax === S.fax ? P.wrF ?? P.wr : P.wr, w = ax === S.fax ? P.twF ?? P.tw : P.tw; parts.push(cyl(r, w, 0x121212, s * (P.track / 2), r, xMid - ax, RUBBER, 8, 0, 0, Math.PI / 2)); }
    }
    if (P.box) { const b = P.box; parts.push(box(b.w, b.y1 - b.y0, b.x1 - b.x0, b.col ?? 0xf4f4f0, 0, (b.y0 + b.y1) / 2, xMid - (b.x0 + b.x1) / 2, [0, 0.5, 0.05, 0])); }
    if (P.police) parts.push(box(1.1, 0.12, 0.28, 0x3040c0, 0, P.H + 0.08, xMid - (S.roofX0 + S.roofX1) / 2, [0, 0.2, 0, LAMPK.SIREN_B]));
    if (P.taxi) parts.push(box(0.74, 0.2, 0.26, 0xfff2b0, 0, P.H + 0.1, xMid - (S.roofX0 + S.roofX1) / 2, [0, 0.4, 0, LAMPK.GLOW]));
    const geometry = merge(parts);
    return { id, lod: 2, profile: P, shape: S, xMid, geometry, bodyVerts: bk.count, parts: {}, glass: null, wheels: [], lights: {} };
}

// One opaque geometry (and one glass geometry) for a whole car with every panel shut:
// what instanced cars are drawn from.
const wholeCache = new Map();
// The near body of traffic and parked cars is the full body in one mesh, less what cannot
// be seen from outside a closed car: the underside between the wheels, and whatever is
// inside the cabin below the waist (pedals, the column and its wires, the lower dash, the
// door cards and liners), and the inner side of the shut lines and rubbers. The dashboard,
// the steering wheel, whatever faces up (seat cushions, the floor) and the wheel wells stay.
function trafficCut(g, m, ao = null) {
    const S = m.shape, xMid = m.xMid, P = m.profile;
    if (!S || !P) return g;
    const LINER = P.liner ? hexCol(P.liner) : [0.1, 0.1, 0.105];
    const pos = g.attributes.position.array, n = pos.length / 9;
    const ring = new Float32Array(NK * 2);
    const x0 = S.cowlX - 0.1, x1 = S.cabEnd + 0.1;
    let lastX = NaN;
    const latAt = (x, y) => {
        if (x !== lastX) { S.ring(x, ring); lastX = x; }
        let best = -1;
        for (let k = 1; k < NK - 1; k++) {
            const ya = ring[k * 2 + 1], yb = ring[k * 2 + 3];
            if ((y >= ya && y <= yb) || (y >= yb && y <= ya)) { const u = Math.abs(yb - ya) < 1e-6 ? 0 : (y - ya) / (yb - ya); best = Math.max(best, ring[k * 2] + (ring[k * 2 + 2] - ring[k * 2]) * u); }
        }
        return best;
    };
    const archY = P.wr + S.archR + 0.06;
    const nearArch = (x, y) => y < archY && (Math.abs(x - S.fax) < S.archR + 0.08 || Math.abs(x - S.rax) < S.archR + 0.08 || (P.axles || []).some((a) => Math.abs(x - a) < S.archR + 0.08));
    const keep = new Uint8Array(n);
    const nor = g.attributes.normal.array;
    let col = g.attributes.color.array;
    // (with the baked shading the colours are darker: the tests below read them as they were grown)
    if (ao) { col = col.slice(); for (let v = 0; v < ao.length; v++) { const k = aoFactor(ao[v]); col[v * 3] /= k; col[v * 3 + 1] /= k; col[v * 3 + 2] /= k; } }
    let kept = 0;
    for (let t = 0; t < n; t++) {
        const o = t * 9;
        // the inner side of the shut lines and the rubbers round the glass (they are drawn
        // both ways for a door that opens): dark, and wound against their own normal
        if (col[o] < 0.025 && col[o + 1] < 0.025) {
            const ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2];
            const bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
            const fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx;
            if (fx * nor[o] + fy * nor[o + 1] + fz * nor[o + 2] < 0) continue;
        }
        const cx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3, cy = (pos[o + 1] + pos[o + 4] + pos[o + 7]) / 3, cz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
        const ymax = Math.max(pos[o + 1], pos[o + 4], pos[o + 7]);
        const x = Math.round((xMid - cz) * 50) / 50;      // (stations 2 cm apart, so the ring is reused)
        let drop = false;
        // the lining of the panels: only where it shows through the glass
        const liner = Math.abs(col[o] - LINER[0]) < 0.002 && Math.abs(col[o + 1] - LINER[1]) < 0.002 && Math.abs(col[o + 2] - LINER[2]) < 0.002;
        if (liner && (x < S.cowlX - 0.05 || x > S.cabEnd + 0.05 || ymax < S.belt(x) + 0.01)) continue;
        if (!nearArch(x, cy)) {
            if (ymax < S.sill + 0.035) { const l = latAt(x, S.sill + 0.06); drop = l > 0 && Math.abs(cx) < l - 0.08; }
            else if (x > x0 && x < x1 && ymax < S.belt(x) - 0.06 && nor[o + 1] + nor[o + 4] + nor[o + 7] < 1.8) { const l = latAt(x, cy); drop = l > 0 && Math.abs(cx) < l - 0.012; }
        }
        if (!drop) { keep[t] = 1; kept++; }
    }
    if (kept === n) return g;
    const out = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
        const k = a.itemSize, src = a.array, dst = new src.constructor(kept * 3 * k);
        let w = 0;
        for (let t = 0; t < n; t++) if (keep[t]) { dst.set(src.subarray(t * 3 * k, (t + 1) * 3 * k), w); w += 3 * k; }
        out.setAttribute(name, new THREE.BufferAttribute(dst, k));
    }
    out.computeBoundingSphere(); out.computeBoundingBox();
    return out;
}

export function wholeBody(id, lod, weld = false) {
    const key = id + ':' + lod;
    if (wholeCache.has(key)) return wholeCache.get(key);
    const m = buildBody(id, lod);
    let geometry = m.geometry, glass = m.glass;
    if (lod === 0) {
        const parts = Object.values(m.parts);
        const pieces = [m.geometry, ...parts.map((p) => p.geometry)];
        geometry = trafficCut(merge(pieces), m, aoOfMerged(pieces));
        const gl = [m.glass, ...parts.map((p) => p.glass)].filter(Boolean);
        if (gl.length) {
            let n = 0;
            for (const g of gl) n += g.attributes.position.count;
            const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
            let o = 0;
            for (const g of gl) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
            glass = new THREE.BufferGeometry();
            glass.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            glass.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
            glass.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        }
    }
    if (weld) { geometry = indexed(geometry); if (glass) glass = indexed(glass); }
    const out = { geometry, glass, model: m };
    wholeCache.set(key, out);
    if (lod === 0) trim(wholeCache, (k) => k.endsWith(':0'), KEEP_WHOLE);
    return out;
}
void CHROME; void GLOSSBLK;
