// The Miami quarter in the game's world: the real map (world/miami/data.js, made from
// OpenStreetMap) laid into the plan of the land at 1:1, south of the Florida Keys
// (world/miami/consts.js says where).
//
// The plan asks it, at the steps where it makes the rest of the land:
//   applyTerrain(plan)   after the natural terrain: the heights, districts and "metres
//                        inland" of the quarter from its land and water (8 m cells: the
//                        coast, the river and canals, beaches), and the bay round it
//                        shallow (Biscayne Bay is two to four metres deep)
//   appendRoads(plan)    after the lattice streets: the quarter's streets as more nodes
//                        and edges of the same network (the same classes, junctions,
//                        signals, arms to the four sides), and the two causeways across the
//                        strait to the Keys (Big Pine Key, Islamorada)
//   nearestEdge(...)     the nearest of its streets to a point (plan.nearestRoad asks)
//   survey(plan, ch)     what of it belongs to a chunk of 200 m: its streets, junctions,
//                        buildings, named places, trees (world/lots.js builds them,
//                        world/miami/build.js)
// Nothing here makes a mesh: node.js runs it (web/test/miami.mjs, districts.mjs).

import { parseMiami } from './format.js';
import { miamiBytes } from './data.js';
import { MIAMI, MIAMI_DISTRICTS, MIAMI_D0, KEYS_Z1, inMiami, toGame } from './consts.js';
import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';
import { fbm2 } from '../../core/rng.js';
import { FIELDS as AIR_FIELDS, fieldLevel } from '../cities/airfield.js';
import { CREEKS_ON, prepareCreeks, creekLevel, riverAt } from '../cities/creeks.js';
import { xpAdd, xpPartAt, xpRim } from '../expanse/index.js';

// land classes of the data's raster (web/tools/miami/convert.mjs LC)
export const LC = { SEA: 0, LAND: 1, PARK: 2, BEACH: 3, PORT: 4, WATER: 5, WOOD: 6, PAVED: 7, GOLF: 8, CEMETERY: 9, SPORT: 10 };
const isLand = (v) => v !== LC.SEA && v !== LC.WATER && v !== 255;
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const CH = 200;     // the chunk size of world/lots.js
// (round 22) the paved width of a freeway's one-way carriageway (two lanes and the shoulders) and of a ramp (one lane)
export const FW_W = (e) => (e.cls === 4 ? 11.6 : 7.2);
const ckey = (ci, cj) => (cj + 512) * 1024 + ci + 512;
// the strait's causeways: from a Keys street near x (the southernmost on land with no road
// to the south), to the quarter's street on its north shore nearest to qx (world x)
const CAUSEWAYS = [{ x: -3700, qx: -3300, name: 'Sandbar Causeway' }, { x: 3900, qx: 5850, name: 'Coral Reach Causeway' }];

let cached;
export function loadMiami() {
    if (cached !== undefined) return cached;
    const b = miamiBytes();
    cached = b ? new MiamiRegion(parseMiami(b)) : null;
    return cached;
}

export class MiamiRegion {
    constructor(data) {
        this.data = data;
        this.x0 = MIAMI.x0; this.z0 = MIAMI.z0;
        this.w = data.w; this.h = data.h;
        const L = data.land;
        this.W = L.W; this.H = L.H; this.cell = L.cell;
        this.lab = L.a;
        // the districts of the data (by name) as the game's district ids
        const byName = new Map(MIAMI_DISTRICTS.map((d, i) => [d.name, MIAMI_D0 + i]));
        const map = data.dist.names.map((n) => byName.get(n) ?? MIAMI_D0);
        this.dist = new Uint8Array(L.a.length);
        for (let k = 0; k < this.dist.length; k++) { const v = data.dist.a[k]; this.dist[k] = v === 255 || !isLand(L.a[k]) ? 255 : map[v]; }
        this.sdfBuild();
        this.edgeIds = null;
        // (a city) ground made level for a landmark: data/cities/<id>.js landmarks[] with `flat: <radius in metres>` (and `flatEdge`,
        // the width of the slope back to the natural ground, 60 m; `dig`: a basin that deep inside it, for a lake's bed)
        this.flats = null;
        if (CITYMAP) { const F = (CITY_DEF.landmarks || []).filter((l) => l.flat > 0).map((l) => { const [x, z] = toGame(l.lat, l.lon); return { x, z, r: l.flat, m: l.flatEdge || 60, dig: l.dig || 0, h: null }; }); if (F.length) this.flats = F; }
    }
    // the height h of the ground at (x, z) with the city's level places laid in (raw: the natural height at a point)
    level(x, z, h, raw) {
        const F = this.flats;
        for (let i = 0; i < F.length; i++) {
            const f = F[i], dx = x - f.x, dz = z - f.z, d2 = dx * dx + dz * dz, R = f.r + f.m;
            if (d2 >= R * R) continue;
            if (f.h === null) f.h = raw(f.x, f.z);
            const d = Math.sqrt(d2);
            h += (f.h - (f.dig ? f.dig * sstep(f.r, f.r - 12, d) : 0) - h) * sstep(R, f.r, d);
        }
        return h;
    }

    // ------------------------------------------------------------------ land and water
    // Signed distance to the shore (metres; positive on land) on the cell centres, by two
    // passes of a chamfer distance each way.
    sdfBuild() {
        const { W, H, cell, lab } = this, n = W * H, INF = 1e9;
        const dl = new Float32Array(n), dw = new Float32Array(n);
        for (let k = 0; k < n; k++) { const l = isLand(lab[k]); dl[k] = l ? INF : 0; dw[k] = l ? 0 : INF; }
        const a = cell, b = cell * Math.SQRT2;
        const pass = (d) => {
            for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
                const k = j * W + i; let v = d[k]; if (v === 0) continue;
                if (i > 0) v = Math.min(v, d[k - 1] + a);
                if (j > 0) { v = Math.min(v, d[k - W] + a); if (i > 0) v = Math.min(v, d[k - W - 1] + b); if (i < W - 1) v = Math.min(v, d[k - W + 1] + b); }
                d[k] = v;
            }
            for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
                const k = j * W + i; let v = d[k]; if (v === 0) continue;
                if (i < W - 1) v = Math.min(v, d[k + 1] + a);
                if (j < H - 1) { v = Math.min(v, d[k + W] + a); if (i < W - 1) v = Math.min(v, d[k + W + 1] + b); if (i > 0) v = Math.min(v, d[k + W - 1] + b); }
                d[k] = v;
            }
        };
        pass(dl); pass(dw);
        const s = this.sd = new Float32Array(n);
        for (let k = 0; k < n; k++) s[k] = isLand(lab[k]) ? Math.min(dl[k], 3000) - cell / 2 : -(Math.min(dw[k], 3000) - cell / 2);
    }
    // (x, z in the quarter's own metres)
    cellAt(mx, mz) {
        const i = Math.floor(mx / this.cell), j = Math.floor(mz / this.cell);
        if (i < 0 || j < 0 || i >= this.W || j >= this.H) return -1;
        return j * this.W + i;
    }
    classAt(x, z) { const k = this.cellAt(x - this.x0, z - this.z0); return k < 0 ? 255 : this.lab[k]; }
    districtAt(x, z) { const k = this.cellAt(x - this.x0, z - this.z0); return k < 0 ? 255 : this.dist[k]; }
    // signed distance to the shore at a point (bilinear between cell centres)
    sdf(mx, mz) {
        const { W, H, cell, sd } = this;
        const fx = mx / cell - 0.5, fz = mz / cell - 0.5;
        let i = Math.floor(fx), j = Math.floor(fz);
        const tx = fx - i, tz = fz - j;
        const at = (a, b) => (a < 0 || b < 0 || a >= W || b >= H ? -400 : sd[b * W + a]);
        return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - tz) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * tz;
    }
    // The open sea east of Miami Beach is deeper than the bay. (another city: no such sea)
    oceanF(x) { return CITYMAP ? 0 : sstep(MIAMI.x0 + 10300, MIAMI.x0 + 11100, x); }
    // (a city's data) the real height of the ground above the sea at a point of the region, from the data's
    // height raster (bilinear); 0 without one
    demAt(mx, mz) {
        const G = this.data.hght; if (!G) return 0;
        const fx = Math.max(0, Math.min(G.W - 1.001, mx / G.cell)), fz = Math.max(0, Math.min(G.H - 1.001, mz / G.cell));
        const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, a = G.a, k = j * G.W + i;
        return ((a[k] * (1 - tx) + a[k + 1] * tx) * (1 - tz) + (a[k + G.W] * (1 - tx) + a[k + G.W + 1] * tx) * tz) / 10;
    }
    // The height of the ground at a point of the quarter (game x, z).
    heightAt(x, z) {
        const mx = x - this.x0, mz = z - this.z0;
        const s = this.sdf(mx, mz);
        const k = this.cellAt(mx, mz), c = k < 0 ? LC.SEA : this.lab[k];
        if (s >= 0) {
            if (c === LC.BEACH) return 0.35 + 2.0 * sstep(0, 90, s);
            // seawalls along the bay, then flat: Miami stands two or three metres above the sea
            // (a city with real heights: the land rises to them away from the shore)
            return 0.9 + 1.5 * sstep(0, 10, s) + 0.45 * sstep(30, 500, s) + (this.data.hght ? Math.max(0, this.demAt(mx, mz) - 2.5) * sstep(6, 90, s) : 0);
        }
        const d = -s;
        if (c === LC.WATER) return -0.4 - 2.8 * sstep(0, 18, d);
        // (a city's rivers and harbour: deep enough for boats, the channel in the middle)
        if (CITYMAP) return -0.6 - 3.0 * sstep(0, 40, d) - 5 * sstep(60, 300, d);
        return -0.6 - 3.0 * sstep(0, 60, d) - 10 * this.oceanF(x) * sstep(150, 900, d);
    }
    // The bay round the quarter (outside its rectangle): shallow near it, the open sea further out.
    bayDepth(x, z) {
        const dx = Math.max(this.x0 - x, 0, x - this.x0 - this.w), dz = Math.max(this.z0 - z, 0, z - this.z0 - this.h);
        const dr = Math.hypot(dx, dz);
        return -3.6 - 26 * sstep(200, 2000, dr) - 10 * this.oceanF(x);
    }

    // After the plan's natural terrain: write the quarter into the height map, the map of
    // districts and the map of metres inland.
    applyTerrain(plan, WORLD, HM_NX, HM_NZ, D) {
        const hm = plan.hm, cell = WORLD.cell;
        const X0 = this.x0, Z0 = this.z0, X1 = X0 + this.w, Z1 = Z0 + this.h;
        // the heights (4 m), with the sea between the island and the quarter made shallow
        // (only south of the Keys' zone: their sea floor stays theirs; the bay comes up over 300 m)
        const i0 = Math.max(0, Math.floor((X0 - 2600 - WORLD.x0) / cell)), i1 = Math.min(HM_NX - 1, Math.ceil((X1 + 2600 - WORLD.x0) / cell));
        const j0 = Math.max(0, Math.ceil((KEYS_Z1 - WORLD.z0) / cell)), j1 = HM_NZ - 1;
        for (let j = j0; j <= j1; j++) {
            const z = WORLD.z0 + j * cell, f = sstep(KEYS_Z1, KEYS_Z1 + 300, z);
            for (let i = i0; i <= i1; i++) {
                const x = WORLD.x0 + i * cell, k = j * HM_NX + i;
                if (x > X0 && x < X1 && z > Z0 && z < Z1) hm[k] = this.heightAt(x, z);
                else if (hm[k] < 0) hm[k] = Math.max(hm[k], hm[k] + (this.bayDepth(x, z) - hm[k]) * f);
            }
        }
        // the districts and metres inland (16 m cells)
        const C = 16;
        for (let j = 0; j < plan.dH; j++) {
            const z = WORLD.z0 + j * C + C / 2;
            if (z < Math.max(Z0 - 600, KEYS_Z1) || z > Z1 + 600) continue;
            for (let i = 0; i < plan.dW; i++) {
                const x = WORLD.x0 + i * C + C / 2;
                if (x < X0 - 600 || x > X1 + 600) continue;
                const k = j * plan.dW + i;
                if (x > X0 && x < X1 && z > Z0 && z < Z1) {
                    const d = this.districtAt(x, z), s = this.sdf(x - X0, z - Z0);
                    plan.dmap[k] = d === 255 || s < 0 ? D.SEA : d;
                    plan.smap[k] = s;
                } else if (plan.smap[k] < 0) {
                    // (the sea round it: as far out as the nearest shore of the quarter, roughly)
                    const dx = Math.max(X0 - x, 0, x - X1), dz = Math.max(Z0 - z, 0, z - Z1);
                    plan.smap[k] = Math.max(plan.smap[k], -Math.hypot(dx, dz) - 100);
                }
            }
        }
    }

    // ------------------------------------------------------------------ a city: the whole world
    // (round 21) In a city of the registry the region is the middle of the world and the plan has no
    // other land: this writes every height, district and "metres inland" of the world. Inside the
    // region's rectangle the map's own; round it the belt (data/cities/<id>.js `belt`): the edge of
    // the map carried outwards, so land goes on as land (a district of the belt's kind for that side,
    // with the game's lattice streets) and a river or the bay goes on as water to the world's edge.
    // The belt's land rolls a little and ends in the rim (hills) the roads cannot climb.
    // BELT_D0: the id of the first belt district (north, east, south, west: -1 where a side has none).
    beltSide(x, z) {
        const dx = x < this.x0 ? this.x0 - x : x > this.x0 + this.w ? x - this.x0 - this.w : 0;
        const dz = z < this.z0 ? this.z0 - z : z > this.z0 + this.h ? z - this.z0 - this.h : 0;
        if (dx === 0 && dz === 0) return -1;
        return dx >= dz ? (x < this.x0 ? 3 : 1) : (z < this.z0 ? 0 : 2);
    }
    applyCity(plan, WORLD, HM_NX, HM_NZ, D, beltIds, seed, beltParts) {
        const hm = plan.hm, cell = WORLD.cell;
        const X0 = this.x0, Z0 = this.z0, X1 = X0 + this.w, Z1 = Z0 + this.h;
        const B = CITY_DEF.belt || {}, depth = B.depth || 1800;
        // (the rim of each side: the belt's own `rim`, or that side's)
        const RIMS = { hills: 70, mountains: 160, desert: 45, forest: 55, plain: 18, sea: 0 };
        const RIMK = ['n', 'e', 's', 'w'].map((sd) => RIMS[xpRim(sd) || (B[sd] && B[sd].rim) || B.rim || 'hills'] ?? 60);
        const IN = 6;       // (the edge's own cells can be half a cell: a little inside)
        const edge = this._edge = (x, z, o) => {
            const cx = Math.max(X0 + IN, Math.min(X1 - IN, x)), cz = Math.max(Z0 + IN, Math.min(Z1 - IN, z));
            o[0] = cx; o[1] = cz; o[2] = Math.hypot(x - cx, z - cz);
            return o;
        };
        const o = [0, 0, 0];
        // (a city whose belt's sides have depths of their own, or `roll`: how far it is to where the belt ends on the
        // nearest side stands for "how far out" in the rim; the land rolls more. Every other city: as it was)
        const sideDepth = ['n', 'e', 's', 'w'].map((k) => (B[k] && B[k].depth) || depth);
        const shaped = sideDepth.some((v) => v !== depth), ROLL = B.roll || 1;
        const rimOld = shaped ? (x, z, d) => { const left = Math.min(x - (X0 - sideDepth[3]), X1 + sideDepth[1] - x, z - (Z0 - sideDepth[0]), Z1 + sideDepth[2] - z); return sstep(depth * 0.22, -60, left) * sstep(0, 200, d); }
            : (x, z, d) => sstep(depth * 0.78, depth + 60, d);
        // (round 26) the world expanse (world/expanse/): beyond the map's edge on a side that grows, the rim is where the new
        // land ends; everywhere else it is exactly where it was, so the old belt keeps its heights (and its streets)
        const xpS = xpAdd('s'), xpE = xpAdd('e');
        const sideDepthXp = [sideDepth[0], sideDepth[1] + xpE, sideDepth[2] + xpS, sideDepth[3]];
        const rimNew = (x, z, d) => { const left = Math.min(x - (X0 - sideDepthXp[3]), X1 + sideDepthXp[1] - x, z - (Z0 - sideDepthXp[0]), Z1 + sideDepthXp[2] - z); return sstep(depth * 0.22, -60, left) * sstep(0, 200, d); };
        // (the old belt's rim gives way to the new land's over the last 520 m of the old belt: the streets there are numbered
        // with the new land's, world/plan.js; every height closer to the map is exactly as it was)
        const zA = Z1 + sideDepth[2] - 520, zB = zA + 300, xA = X1 + sideDepth[1] - 520, xB = xA + 300;
        const rimAt = !xpS && !xpE ? rimOld : (x, z, d) => {
            const t = Math.max(xpS ? sstep(zA, zB, z) : 0, xpE ? sstep(xA, xB, x) : 0);
            return t <= 0 ? rimOld(x, z, d) : t >= 1 ? rimNew(x, z, d) : rimOld(x, z, d) * (1 - t) + rimNew(x, z, d) * t;
        };
        // (round 23) a coast the map does not reach: data/cities/<id>.js belt.w.coast = { out, from, to, beach, top, keep }.
        // On the belt's west side, `out` metres beyond the map's edge, the land ends in a sandy beach `beach` metres deep
        // (rising from the water's edge to `top` metres) and the sea beyond it, along the part of the side from `from` to
        // `to` (0 the map's north edge, 1 its south edge); past those ends the shore bends out to sea in a headland, so the
        // belt's other sides keep their land. `keep` metres of shore are left to the city's own builder: no lattice street
        // and no lot there (metres inland counts from `keep` in). coastE(x, z): metres inland from the water's edge
        // (negative at sea), Infinity where there is no coast. Every city without the field: as it was.
        const CO = B.w && B.w.coast;
        const coastE = this.coastE = !CO ? () => Infinity : (x, z) => {
            if (x >= X0) return Infinity;
            const zA = Z0 + CO.from * this.h, zB = Z0 + CO.to * this.h, past = Math.max(zA - z, z - zB, 0);
            const c = CO.out + past * past / 480 + 14 * fbm2(z / 900, 3.7, 2, seed + 331);
            return c - (X0 - x);
        };
        const CB = (CO && CO.beach) || 120, CT = (CO && CO.top) || 3.2;
        this.coastLine = !CO ? null : (z) => X0 - (CO.out + 14 * fbm2(z / 900, 3.7, 2, seed + 331));      // (where the water's edge is, inside the span)
        this.coastSpan = !CO ? null : [Z0 + CO.from * this.h, Z0 + CO.to * this.h];
        const coastH = (e, h) => {
            if (e < 0) return Math.max(-16, -0.45 + e * 0.035);                 // the sea floor, shelving out
            const top = 0.35 + (CT - 0.35) * Math.pow(Math.min(1, e / CB), 0.85);
            return e < CB ? top : top + (h - top) * sstep(CB, CB + 450, e);    // (the beach meets the land behind it)
        };
        // the height of the belt at a point outside the rectangle
        // (round 23: the point on the map's edge a belt point is taken back to is the same for a whole row of the belt's sides east
        // and west: its water and height are worked out once for it, not for every point of the row)
        let mx = NaN, mz = NaN, ms = 0, mh = 0;
        const beltH = this.beltHeight = (x, z) => {
            edge(x, z, o);
            if (o[0] !== mx || o[1] !== mz) { mx = o[0]; mz = o[1]; ms = this.sdf(mx - X0, mz - Z0); mh = this.heightAt(mx, mz); }
            const s = ms, d = o[2];
            const h0 = mh;
            if (s < 0) return h0;                               // the water goes on
            const land = sstep(0, 40, s);                       // (the bank keeps its slope)
            // (round 23: the noise is asked for only where its weight is not nought: the same heights, a third of the time.
            // Within 120 m of the map's edge the land does not roll, and the rim rises only in the belt's outer part)
            const kRoll = sstep(120, 800, d) * ROLL;
            const roll = kRoll !== 0 ? (2.5 + 4 * (0.5 + 0.5 * fbm2(x / 620, z / 620, 3, seed + 311))) * kRoll : 0;
            const kRim = (RIMK[this.beltSide(x, z)] || 0) * rimAt(x, z, d);      // (on the rectangle's own line: no side, no rim)
            let rim = 0;
            if (kRim !== 0) { const rr = 1 - Math.abs(fbm2(x / 430, z / 430, 4, seed + 313)); rim = kRim * (0.45 + 0.55 * rr * rr); }
            const h = h0 + (roll + rim) * land;
            if (CO) { const e = coastE(x, z); if (e < CB + 460) return coastH(e, h); }
            return h;
        };
        // (a side with several districts: the nearest of their seeds)
        // (round 26: in the world expanse's added band, its own districts, world/expanse/)
        const partAt = (side, x, z) => { const xd = xpPartAt(x, z); if (xd >= 0) return xd; const P = beltParts && beltParts[side]; if (!P) return beltIds[side]; let b = P[0].id, bd = Infinity; for (const p of P) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < bd) { bd = q; b = p.id; } } return b; };
        const rawAt = (x, z) => (x > X0 && x < X1 && z > Z0 && z < Z1 ? this.heightAt(x, z) : beltH(x, z));
        // (round 23: the city's creeks and rivers, world/cities/creeks.js: their levels from the ground as it will be laid, level places included)
        if (CREEKS_ON) prepareCreeks(WORLD, (x, z) => { let v = rawAt(x, z); if (this.flats) v = this.level(x, z, v, rawAt); if (AIR_FIELDS.length) v = fieldLevel(x, z, v, rawAt); return v; }, this);
        for (let j = 0; j < HM_NZ; j++) {
            const z = WORLD.z0 + j * cell, row = j * HM_NX, inZ = z > Z0 && z < Z1;
            for (let i = 0; i < HM_NX; i++) {
                const x = WORLD.x0 + i * cell;
                let v = inZ && x > X0 && x < X1 ? this.heightAt(x, z) : beltH(x, z);
                if (this.flats) v = this.level(x, z, v, rawAt);
                if (AIR_FIELDS.length) v = fieldLevel(x, z, v, rawAt);      // (round 23: a city's airport field, level)
                if (CREEKS_ON) v = creekLevel(x, z, v);      // (round 23: the creeks' channels and a river's bed)
                hm[row + i] = v;
            }
        }
        // the districts and metres inland (16 m cells)
        const C = 16;
        for (let j = 0; j < plan.dH; j++) {
            const z = WORLD.z0 + j * C + C / 2;
            for (let i = 0; i < plan.dW; i++) {
                const x = WORLD.x0 + i * C + C / 2, k = j * plan.dW + i;
                if (x > X0 && x < X1 && z > Z0 && z < Z1) {
                    const d = this.districtAt(x, z), s = this.sdf(x - X0, z - Z0);
                    plan.dmap[k] = d === 255 || s < 0 ? D.SEA : d;
                    plan.smap[k] = s;
                } else {
                    edge(x, z, o);
                    const s = this.sdf(o[0] - X0, o[1] - Z0), side = this.beltSide(x, z);
                    plan.smap[k] = s;
                    plan.dmap[k] = s < 4 || beltIds[side] < 0 ? D.SEA : partAt(side, x, z);
                    // (round 23: the coast of belt.w.coast: the sea beyond the water's edge; the shore strip kept for the city)
                    if (CO) { const e = coastE(x, z); if (e < Infinity) { if (e < 0) plan.dmap[k] = D.SEA; plan.smap[k] = Math.min(s, e - (CO.keep || 0)); } }
                    // (a side with no belt district: the map's own district carried out a little, then nothing)
                    if (s >= 4 && beltIds[side] < 0) { const d = this.districtAt(o[0], o[1]); plan.dmap[k] = d === 255 || o[2] > 60 ? D.SEA : d; }
                }
                // (round 23) a river of the city's creeks (world/cities/creeks.js) is water
                if (CREEKS_ON) { const r = riverAt(x, z); if (r > 0) { plan.dmap[k] = D.SEA; plan.smap[k] = -r; } }
            }
        }
    }

    // (a city) Where the region's streets go on into the belt's lattice streets: for a street that ends
    // at the map's edge (or passes within 90 m of it with that side free), the nearest lattice point of
    // the belt just outside with the facing side free. plan.buildRoads asks before it numbers the
    // lattice (the belt's networks that get no link are left out), and appendRoads lays the links.
    //   arms(g): the sides of lattice point g that carry a candidate street (bits 1 north, 2 east, 4 south, 8 west)
    planLinks(lx, lz, nx, nz, P, gx0, gz0, arms) {
        const { nodes: DN, edges: DE } = this.data;
        const X0 = this.x0, Z0 = this.z0, W = this.w, H = this.h;
        const used = new Uint8Array(DN.n);
        for (let k = 0; k < DE.n; k++) { const ew = !!(DE.fl[k] & 16); if (DE.fl[k] & 64) { used[DE.a[k]] |= 16; used[DE.b[k]] |= 16; continue; } used[DE.a[k]] |= ew ? 2 : 4; used[DE.b[k]] |= ew ? 8 : 1; }      // (round 22: a freeway's pieces take no side; only a carriageway's end at the map's edge is carried on as a belt street)
        const links = [], taken = new Set();
        const REACH = 90, OUT = 190;
        for (let i = 0; i < DN.n; i++) {
            const mx = DN.x[i], mz = DN.z[i];
            // which edge of the map it stands at, and the side that faces out
            let side = -1;
            if (mz < REACH) side = 0; else if (mx > W - REACH) side = 1; else if (mz > H - REACH) side = 2; else if (mx < REACH) side = 3;
            if (side < 0 || (used[i] & (1 << side)) || !used[i] || (used[i] === 16 && !(DN.f[i] & 4))) continue;
            if (this.sdf(mx, mz) < 12) continue;
            const x = X0 + mx, z = Z0 + mz, back = 1 << ((side + 2) % 4);
            const gi = Math.round((x - gx0) / P), gj = Math.round((z - gz0) / P);
            let best = -1, bd = 1e9;
            for (let dj = -5; dj <= 5; dj++) for (let di = -5; di <= 5; di++) {
                const a = gi + di, b = gj + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
                const g = b * nx + a, am = arms(g);
                if (!am || (am & back) || taken.has(g)) continue;
                const px = lx[g], pz = lz[g];
                // outside the rectangle on this side, not far along the edge from the street's end
                const out = side === 0 ? Z0 - pz : side === 1 ? px - X0 - W : side === 2 ? pz - Z0 - H : X0 - px;
                const along = side === 0 || side === 2 ? Math.abs(px - x) : Math.abs(pz - z);
                if (out < 14 || out > OUT || along > Math.max(30, out * 0.8)) continue;
                const d = out + along * 1.5;
                if (d < bd) { bd = d; best = g; }
            }
            if (best < 0) continue;
            taken.add(best);
            links.push({ r: i, g: best, side });
        }
        return (this.linkPlan = links);
    }
    // (a city) The links themselves, once both networks are numbered: a street from the region's node
    // to the lattice node (pieces of at most 70 m), of the class of the street it carries on.
    cityLinks(plan, ROAD, ROAD_BY_ID, gridNode) {
        this.links = [];
        for (const L of this.linkPlan || []) {
            const q = plan.nodes[this.nodeBase + L.r], gk = gridNode[L.g];
            if (gk < 0 || !q) continue;
            const h = plan.nodes[gk], a = L.side, b = (a + 2) % 4;
            if (q.fw && q.arms[a] >= 0 && h.arms[b] < 0) { const fr = q.arms.indexOf(-1); if (fr >= 0) { q.arms[fr] = q.arms[a]; q.arms[a] = -1; } }
            if (q.arms[a] >= 0 || h.arms[b] >= 0) continue;
            q.fw = false;      // (round 22: a freeway's end that goes on into the belt is a junction)
            const from = q.edges.length ? plan.edges[q.edges[0]] : null;
            const cls = from ? (from.cls === ROAD.HIGHWAY.id ? ROAD.AVENUE.id : from.cls) : ROAD.STREET.id;
            const len = Math.hypot(h.x - q.x, h.z - q.z), pieces = Math.max(1, Math.ceil(len / 70));
            let prev = q;
            for (let s = 1; s <= pieces; s++) {
                let n;
                if (s === pieces) n = h;
                else {
                    const t = s / pieces;
                    n = { id: plan.nodes.length, gi: 900 + (this.links.length % 90), gj: 900 + s, x: q.x + (h.x - q.x) * t, z: q.z + (h.z - q.z) * t, y: q.y + (h.y - q.y) * t, edges: [], arms: [-1, -1, -1, -1], junction: false, signal: false, district: q.district, miami: true, causewayNode: true };
                    plan.nodes.push(n);
                }
                const id = plan.edges.length;
                // (stored from the node whose south or east side it leaves, as every street is)
                const fwd = a === 1 || a === 2, A = fwd ? prev : n, Bn = fwd ? n : prev;
                const e = { id, a: A.id, b: Bn.id, cls, ew: a === 1 || a === 3, len: Math.hypot(n.x - prev.x, n.z - prev.z), district: q.district, miami: true, name: from ? from.name : '', lanes: from ? from.lanes : 2, oneway: 0, overWater: false, causeway: false, link: true };
                plan.edges.push(e);
                prev.edges.push(id); n.edges.push(id);
                prev.arms[a] = id; n.arms[b] = id;
                prev = n;
            }
            this.links.push({ from: { x: q.x, z: q.z, node: q.id }, to: { x: h.x, z: h.z, node: h.id } });
            // (the lattice end: its junction box and lights again, with the new arm)
            const deg = h.edges.length;
            const straight = deg === 2 && ((h.arms[0] >= 0 && h.arms[2] >= 0) || (h.arms[1] >= 0 && h.arms[3] >= 0));
            h.junction = !(straight && plan.edges[h.edges[0]].cls === plan.edges[h.edges[1]].cls);
            let wx = 0, wz = 0;
            for (let k = 0; k < 4; k++) { const ei = h.arms[k]; if (ei < 0) continue; const w = ROAD_BY_ID[plan.edges[ei].cls].width; if (k === 0 || k === 2) wx = Math.max(wx, w); else wz = Math.max(wz, w); }
            h.hx = h.junction ? wx / 2 : 0; h.hz = h.junction ? wz / 2 : 0;
            h.dead = false;
        }
    }

    // (round 22, a city) A tunnel under the water that the map cuts off (at the area's edge, or where the map's own way
    // stops at a border in mid-river) is carried on under the water outside the map. The tubes that stop close together
    // are one tunnel: they meet at a point 60 m further out, and from there one two-way tube runs on
    //   - to the nearest street of the belt on land within 3 km (the last 110 m climb to it in the open), or
    //   - where there is no land that way, to the nearest other cut-off tunnel (out past the map's edge, along it, and in
    //     again: New York's two tunnels to New Jersey are joined under the Hudson).
    // The pieces are tunnels like the map's own (plan edges with `tube`): a floor 6.2 m under the river's bed, a lid.
    cityTubes(plan, ROAD, ROAD_BY_ID) {
        this.tubeLinks = [];
        const base = this.nodeBase ?? 0;
        const cuts = plan.nodes.filter((n) => n.tubeCut && n.edges.length === 1);
        if (!cuts.length) return;
        const X0 = this.x0, Z0 = this.z0, X1 = X0 + this.w, Z1 = Z0 + this.h, DEPTH = 6.2;
        const node = (x, z, lift, ref) => {
            const gy = plan.heightRaw(x, z);
            const n = { id: plan.nodes.length, gi: 960, gj: 900 + (plan.nodes.length % 90), x, z, y: gy + lift, gy, lift, edges: [], arms: [-1, -1, -1, -1], junction: false, signal: false, district: ref.district, miami: true, causewayNode: true };
            plan.nodes.push(n); return n;
        };
        const edge = (A, B, o) => {
            const sa = A.arms.indexOf(-1), sb = B.arms.indexOf(-1); if (sa < 0 || sb < 0) return null;
            const id = plan.edges.length, cls = o.fw ? ROAD.RURAL.id : ROAD.RURAL.id;
            const e = { id, a: A.id, b: B.id, cls, ew: false, len: Math.max(1, Math.hypot(B.x - A.x, B.z - A.z)), district: A.district, miami: true, name: o.name, lanes: 2, oneway: o.fw ? 1 : 0, overWater: false, causeway: false, tunnel: true, tube: !o.open, cut: true };
            if (o.fw) { e.fw = true; e.ramp = true; e.hw = FW_W(e) / 2; e.off = 1.75; }
            plan.edges.push(e); A.edges.push(id); B.edges.push(id); A.arms[sa] = id; B.arms[sb] = id;
            return e;
        };
        // a tube from A to (x, z) in pieces of at most 60 m; returns the last point made (liftAt: the lift at d metres before the end)
        const run = (A, x, z, name, liftAt, last) => {
            const len = Math.hypot(x - A.x, z - A.z), m = Math.max(1, Math.ceil(len / 60));
            let prev = A;
            for (let k = 1; k <= m; k++) {
                const t = k / m, d = len * (1 - t);
                const n = k === m && last ? last : node(A.x + (x - A.x) * t, A.z + (z - A.z) * t, liftAt(d), A);
                edge(prev, n, { name, open: liftAt(d) > -2.2 && liftAt(len * (1 - (k - 1) / m)) > -4.5 });
                prev = n;
            }
            return prev;
        };
        // the tubes that stop close together are one tunnel
        const groups = [];
        for (const c of cuts) { let g = groups.find((q) => Math.hypot(q.x - c.x, q.z - c.z) < 160); if (!g) groups.push(g = { list: [], x: c.x, z: c.z }); g.list.push(c); g.x = g.list.reduce((a, n) => a + n.x, 0) / g.list.length; g.z = g.list.reduce((a, n) => a + n.z, 0) / g.list.length; }
        for (const g of groups) {
            // which way it was going: the mean direction of its tubes at their ends, away from the land
            let ox = 0, oz = 0;
            for (const c of g.list) { const e = plan.edges[c.edges[0]], o = plan.nodes[e.a === c.id ? e.b : e.a], l = Math.hypot(c.x - o.x, c.z - o.z) || 1; ox += (c.x - o.x) / l; oz += (c.z - o.z) / l; }
            const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
            g.name = plan.edges[g.list[0].edges[0]].name || 'Tunnel';
            g.m = node(g.x + ox * 60, g.z + oz * 60, -DEPTH, g.list[0]);
            let far = 60;
            for (const c of g.list) {
                // (a meeting point takes three tubes; a tunnel of more has a second one 30 m further out)
                if (g.m.arms.filter((v) => v >= 0).length >= 3) { far += 30; const nx = node(g.x + ox * far, g.z + oz * far, -DEPTH, g.list[0]); edge(g.m, nx, { name: g.name }); g.m = nx; }
                const e = plan.edges[c.edges[0]]; if (e.b === c.id) edge(c, g.m, { name: g.name, fw: true }); else edge(g.m, c, { name: g.name, fw: true });
            }
            g.ox = ox; g.oz = oz;
            // the nearest street of the belt on land, ahead rather than behind
            let best = null, bd = 3000;
            for (let k = 0; k < base; k++) {
                const n = plan.nodes[k];
                if (n.x > X0 && n.x < X1 && n.z > Z0 && n.z < Z1) continue;
                if (n.arms.indexOf(-1) < 0 || n.bridge || n.y < 2) continue;
                const dx = n.x - g.m.x, dz = n.z - g.m.z, d = Math.hypot(dx, dz), fwd = (dx * ox + dz * oz) / (d || 1);
                if (fwd < 0.3) continue;
                const sc = d * (1.6 - 0.6 * fwd);
                if (sc < bd && this.sdf(Math.max(6, Math.min(this.w - 6, n.x - X0)), Math.max(6, Math.min(this.h - 6, n.z - Z0))) > 30) { bd = sc; best = n; }
            }
            g.land = best;
        }
        const fix = (h) => {
            // (a lattice street's end: its junction box and lights again, with the new arm)
            const deg = h.edges.length;
            const straight = deg === 2 && ((h.arms[0] >= 0 && h.arms[2] >= 0) || (h.arms[1] >= 0 && h.arms[3] >= 0));
            h.junction = !(straight && plan.edges[h.edges[0]].cls === plan.edges[h.edges[1]].cls);
            let wx = 0, wz = 0;
            for (let k = 0; k < 4; k++) { const ei = h.arms[k]; if (ei < 0) continue; const w = ROAD_BY_ID[plan.edges[ei].cls].width; if (k === 0 || k === 2) wx = Math.max(wx, w); else wz = Math.max(wz, w); }
            h.hx = h.junction ? wx / 2 : 0; h.hz = h.junction ? wz / 2 : 0; h.dead = false;
        };
        const deep = () => -DEPTH;
        for (const g of groups) {
            if (!g.land) continue;
            const T = g.land;
            run(g.m, T.x, T.z, g.name, (d) => -DEPTH * sstep(0, 110, d), T);
            fix(T);
            this.tubeLinks.push({ name: g.name, kind: 'land', from: { x: g.m.x, z: g.m.z }, to: { x: T.x, z: T.z, node: T.id }, len: Math.round(Math.hypot(T.x - g.m.x, T.z - g.m.z)) });
            g.done = true;
        }
        // no land that way: joined to the nearest other tunnel that has none either
        const out = (g) => { const dl = g.m.x - X0, dr = X1 - g.m.x, dt = g.m.z - Z0, db = Z1 - g.m.z, m = Math.min(dl, dr, dt, db); return m === dl ? [X0 - 220, g.m.z] : m === dr ? [X1 + 220, g.m.z] : m === dt ? [g.m.x, Z0 - 220] : [g.m.x, Z1 + 220]; };
        for (const g of groups) {
            if (g.done) continue;
            let o = null, od = 1e9;
            for (const q of groups) { if (q === g || q.done) continue; const d = Math.hypot(q.m.x - g.m.x, q.m.z - g.m.z); if (d < od) { od = d; o = q; } }
            if (!o) { this.tubeLinks.push({ name: g.name, kind: 'none', from: { x: g.m.x, z: g.m.z } }); continue; }
            const a = out(g), b = out(o);
            let p = run(g.m, a[0], a[1], g.name, deep, null);
            p = run(p, b[0], b[1], g.name, deep, null);
            run(p, o.m.x, o.m.z, o.name, deep, o.m);
            g.done = o.done = true;
            this.tubeLinks.push({ name: g.name, kind: 'joined', with: o.name, from: { x: g.m.x, z: g.m.z }, to: { x: o.m.x, z: o.m.z }, len: Math.round(Math.hypot(a[0] - g.m.x, a[1] - g.m.z) + Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(o.m.x - b[0], o.m.z - b[1])) });
        }
    }

    // ------------------------------------------------------------------ streets
    appendRoads(plan, ROAD, ROAD_BY_ID, D, DISTRICTS) {
        const { nodes: DN, edges: DE } = this.data;
        const base = plan.nodes.length, ebase = plan.edges.length;
        const X0 = this.x0, Z0 = this.z0;
        const nodes = [], edges = [];
        const LIFT = CITYMAP ? this.data.lift : null;
        for (let i = 0; i < DN.n; i++) {
            const x = X0 + DN.x[i], z = Z0 + DN.z[i];
            let sum = 0;
            for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) sum += plan.heightRaw(x + a * 14, z + b * 14);
            const d = plan.districtNear(x, z);
            const id = base + i;
            const n = { id, gi: 1000 + (i % 4096), gj: 1000 + Math.floor(i / 4096), x, z, y: Math.max(sum / 9, 2.2), edges: [], arms: [-1, -1, -1, -1], junction: false, signal: false, osmSignal: !!(DN.f[i] & 1), district: d === D.SEA ? MIAMI_D0 : d, miami: true };
            // (round 22) a road point on another level: lifted above the ground (a deck, an embankment) or sunk below it
            // (a cutting, a tunnel: below the natural ground, the river's bed under the water). gy: the ground as it was.
            if (LIFT) { const L = LIFT[i]; if (L) { n.gy = sum / 9; n.lift = L; n.y = L > 0 ? n.y + L : Math.min(n.y, sum / 9) + L; } if (DN.f[i] & 2) n.tubeCut = true; if (DN.f[i] & 4) n.fwEnd = true; }
            nodes.push(n);
        }
        const strs = this.data.strs;
        // (round 22: the streets first, then the freeways' pieces, which take whatever side is left where they need one)
        for (let pass = 0; pass < (LIFT ? 2 : 1); pass++) for (let k = 0; k < DE.n; k++) {
            if (LIFT && !!(DE.fl[k] & 64) !== (pass === 1)) continue;
            let A = nodes[DE.a[k]], B = nodes[DE.b[k]];
            const fl = DE.fl[k], ew = !!(fl & 16);
            let armA = ew ? 1 : 2, armB = ew ? 3 : 0;
            const fw = CITYMAP && !!(fl & 64);
            // (round 22: a freeway's piece needs no side of its own between freeway points: any free one)
            if (fw) { if (A.arms[armA] >= 0) armA = A.arms.indexOf(-1); if (B.arms[armB] >= 0) armB = B.arms.indexOf(-1); if (armA < 0 || armB < 0) continue; }
            else if (A.arms[armA] >= 0 || B.arms[armB] >= 0) continue;      // (never two roads to one side)
            const id = ebase + edges.length;
            // (round 22: a freeway's piece is stored the way its traffic runs, so that its lanes, to the right of its line, are always on the same side)
            if (fw && (fl & 3) === 2) { const T = A; A = B; B = T; const ta = armA; armA = armB; armB = ta; }
            const len = Math.hypot(B.x - A.x, B.z - A.z);
            const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, dd = plan.districtNear(mx, mz);
            const e = { id, a: A.id, b: B.id, cls: DE.cls[k], ew, len, district: dd === D.SEA ? A.district : dd, miami: true,
                name: strs[DE.name[k]] || '', lanes: DE.lanes[k], oneway: fw && (fl & 3) ? 1 : (fl & 3) === 1 ? 1 : (fl & 3) === 2 ? -1 : 0, overWater: !!(fl & 4), causeway: !!(fl & 8) };
            if (fl & 32) e.tunnel = true;      // (overWater, not bridge: e.bridge is a Keys bridge, built whole by world/keys/bridges.js)
            // (round 22) fw: a freeway's one-way carriageway or ramp (its own road surface and barriers, no junction boxes);
            // span: carried (a deck on piers, or a road over a cutting): a bridge, the ground under it left alone;
            // tube: a tunnel (a cutting with a lid); cut: below the natural ground
            if (fw) { e.fw = true; e.ramp = e.cls !== ROAD.HIGHWAY.id; e.hw = FW_W(e) / 2; e.off = e.ramp ? 1.75 : 4.4; }
            if (CITYMAP && LIFT) {
                if (fl & 128) { e.span = true; e.bridge = true; e.deckW = fw ? FW_W(e) + 1.2 : ROAD_BY_ID[e.cls].width + 2 * ROAD_BY_ID[e.cls].walk + 0.8; }
                // (a tunnel's floor is the ground; a tunnel that passes over a deeper road, tubeOver, has a floor of its own: a deck inside the ground)
                if ((fl & 32) && !(fl & 8)) { e.tube = true; if (e.span) e.tubeOver = true; e.span = false; e.bridge = false; }
            }
            edges.push(e);
            A.edges.push(id); B.edges.push(id);
            A.arms[armA] = id; B.arms[armB] = id;
        }
        // (a list this long cannot be spread into push(): one by one)
        for (const n of nodes) plan.nodes.push(n);
        for (const e of edges) plan.edges.push(e);
        this.nodeBase = base; this.edgeBase = ebase;
        // (a city) The crossings of the map (a bridge, or a tunnel under the water: the data's `causeway` flag) are bridges
        // in the game, as US-1's are in the Keys (world/keys/bridges.js builds the deck and piers, plan.deckAt is the
        // ground on it): the junctions over the water stand on the deck, which climbs from each shore to 14 m over
        // 140 m, so the river stays open under it and boats pass. The ground under a bridge is left as it is.
        if (CITYMAP) {
            for (const e of edges) {
                if (!e.causeway) continue;
                let wet = false;
                for (const n of [nodes[e.a - base], nodes[e.b - base]]) {
                    const s = this.sdf(n.x - X0, n.z - Z0);
                    if (s < -4) { n.bridge = true; n.y = Math.max(n.y, 2.6 + 11.5 * sstep(0, 140, -s)); wet = true; }
                }
                const ms = this.sdf((nodes[e.a - base].x + nodes[e.b - base].x) / 2 - X0, (nodes[e.a - base].z + nodes[e.b - base].z) / 2 - Z0);
                if (wet || ms < -4) { e.bridge = true; e.river = true; e.deckW = e.fw ? FW_W(e) + 1.2 : ROAD_BY_ID[e.cls].width + 2.6; }
            }
        }
        // (round 22) on hilly ground a carried piece can come out steeper than a road should be (its ends stand on ground
        // of different heights): the lower end is raised (a deck can always be higher)
        // (round 22) a carried piece that the levels left below the ground (a street's bridge over a cutting whose ends dip
        // with the roads beside it): the ground is dug down to it where it is not over the cutting (world/plan.js carveRoads)
        if (CITYMAP && LIFT) for (const e of edges) if (e.span && Math.min(nodes[e.a - base].lift || 0, nodes[e.b - base].lift || 0) < -0.3) e.sunk = true;
        for (const e of edges) if (CITYMAP && LIFT) e.cut = !e.span && Math.min(nodes[e.a - base].lift || 0, nodes[e.b - base].lift || 0) < (e.fw ? -0.25 : -0.5);
        let enforce = null, level = () => {};
        // (round 22) and where two roads cross on two levels the ground they stand on can differ by more than the map's
        // levels allow for: the upper one is raised until 5 m lie between them (the lower one sunk, if it is the one in a cutting)
        if (CITYMAP && LIFT) {
            const GS = 64, grid = new Map(), key = (i, j) => (j + 2000) * 8000 + i + 2000;
            const P2 = (e) => { const A = nodes[e.a - base], B = nodes[e.b - base]; return [A.x, A.z, B.x, B.z]; };
            for (const e of edges) { e.len = Math.max(1, e.len); const [ax, az, bx, bz] = P2(e); for (let i = Math.floor(Math.min(ax, bx) / GS); i <= Math.floor(Math.max(ax, bx) / GS); i++) for (let j = Math.floor(Math.min(az, bz) / GS); j <= Math.floor(Math.max(az, bz) / GS); j++) { const k = key(i, j); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(e); } }
            const EH = (e, t) => { const A = nodes[e.a - base], B = nodes[e.b - base], s = t * t * (3 - 2 * t); return A.y + (B.y - A.y) * (t + (s - t) * 0.5); };
            // (a ramp's strip lies over its carriageway's for a way before it leaves it and after it joins it: there the ramp
            // is brought to the carriageway's height, or the two would be one piece of road on two levels)
            // A change of height at some points (delta, metres) runs out along the roads that pass `pick` at 7 % and is
            // then made: no point is moved alone, which would leave a step no car could climb.
            const spreadApply = (delta, pick) => {
                for (let pass = 0; pass < 12; pass++) {
                    let n = 0;
                    for (const e of edges) {
                        if (!pick(e)) continue;
                        const ia = e.a - base, ib = e.b - base, da = delta[ia], db = delta[ib], dec = 0.07 * e.len;
                        if (da > 0.05 && da - dec > db && db >= 0) { delta[ib] = da - dec; n++; } else if (db > 0.05 && db - dec > da && da >= 0) { delta[ia] = db - dec; n++; }
                        if (da < -0.05 && da + dec < db && db <= 0) { delta[ib] = da + dec; n++; } else if (db < -0.05 && db + dec < da && da <= 0) { delta[ia] = db + dec; n++; }
                    }
                    if (!n) break;
                }
                for (let i = 0; i < nodes.length; i++) { const d = delta[i]; if (!d) continue; const n = nodes[i]; if (d < 0) { if (n.gy === undefined) n.gy = n.y; n.lift = Math.min(n.lift || 0, 0) + d; } n.y += d; }
                for (const e of edges) if (!e.span && !e.tube && pick(e) && Math.min(delta[e.a - base], delta[e.b - base]) < -0.25) e.cut = true;
            };
            level = () => {
                const delta = new Float32Array(nodes.length), rampOnly = new Uint8Array(nodes.length);
                for (let i = 0; i < nodes.length; i++) {
                    const n = nodes[i];
                    if (!n.edges.length) continue;
                    let ramp = true; for (const id of n.edges) { const g = edges[id - ebase]; if (!g.fw || !g.ramp) { ramp = false; break; } }
                    if (!ramp) continue;
                    rampOnly[i] = 1;
                    const l = grid.get(key(Math.floor(n.x / GS), Math.floor(n.z / GS))); if (!l) continue;
                    // (how much of the ramp's strip, 7.2 m wide and 1.75 m to the right of its line, lies on the other piece's strip:
                    // from 1.5 m of overlap on they are one piece of road and must be level; the piece with the most overlap, a carriageway first)
                    let bo = 0, by = 0;
                    for (const f of l) {
                        if (!f.fw || f.a === n.id || f.b === n.id) continue;
                        const A = nodes[f.a - base], B = nodes[f.b - base], ex = (B.x - A.x) / f.len, ez = (B.z - A.z) / f.len;
                        const s = (n.x - A.x) * ex + (n.z - A.z) * ez; if (s < 0 || s > f.len) continue;
                        const L = -(n.x - A.x) * ez + (n.z - A.z) * ex;
                        const ov = Math.min(f.off + f.hw, L + 5.35) - Math.max(f.off - f.hw, L - 1.85) + (f.ramp ? 0 : 0.5);
                        if (ov <= bo) continue;
                        const y = EH(f, s / f.len); if (Math.abs(y - n.y) > 4) continue;
                        bo = ov; by = y;
                    }
                    if (bo > 0) delta[i] = (by - n.y) * sstep(0, 1.5, bo);
                }
                spreadApply(delta, (e) => e.fw && e.ramp && rampOnly[e.a - base] && rampOnly[e.b - base]);
            };
            enforce = (last) => {
            for (let pass = 0; pass < 3; pass++) {
                let fixed = 0, dips = 0; const dip = new Float32Array(nodes.length);
                for (const e of edges) {
                    if (!e.span && !e.fw && !e.cut) continue;
                    const [ax, az, bx, bz] = P2(e), rx = bx - ax, rz = bz - az;
                    for (let i = Math.floor(Math.min(ax, bx) / GS); i <= Math.floor(Math.max(ax, bx) / GS); i++) for (let j = Math.floor(Math.min(az, bz) / GS); j <= Math.floor(Math.max(az, bz) / GS); j++) {
                        const l = grid.get(key(i, j)); if (!l) continue;
                        for (const f of l) {
                            if (f === e || f.a === e.a || f.a === e.b || f.b === e.a || f.b === e.b) continue;
                            if (f.id < e.id && (f.span || f.fw || f.cut)) continue;      // (each pair once)
                            const [cx, cz, dx, dz] = P2(f), sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
                            if (Math.abs(den) < 1e-6) continue;
                            const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
                            if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue;
                            const ye = EH(e, t), yf = EH(f, u), gap = Math.abs(ye - yf);
                            if (gap >= 5 || (gap < 1.2 && ((e.fw && f.fw) || (e.name && e.name === f.name)))) continue;      // (under 1.2 m: two pieces of one road side by side, not a crossing on two levels)
                            const U = ye > yf ? e : f, Dn = U === e ? f : e, need = 5 - gap;
                            const carry = (g) => { if (!g.span && !g.tube) { g.span = g.bridge = true; g.cut = false; g.deckW = g.fw ? FW_W(g) + 1.2 : ROAD_BY_ID[g.cls].width + 2 * ROAD_BY_ID[g.cls].walk + 0.8; } };
                            if (last ? Dn.span : (U.span || (U.fw && !Dn.cut) || !(Dn.cut || Dn.fw))) { nodes[U.a - base].y += need; nodes[U.b - base].y += need; carry(U); fixed++; }
                            else { for (const v of [Dn.a, Dn.b]) dip[v - base] = Math.min(dip[v - base], -need); dips++; carry(U); fixed++; }
                        }
                    }
                }
                // (a lower road sunk under a crossing: its dip runs out along it, and along the roads that meet it on the ground)
                if (dips) spreadApply(dip, (e) => !e.span);
                if (!fixed) break;
            }
            };
        }
        const limit = () => { for (let pass = 0; pass < 40; pass++) {
            let n = 0;
            for (const e of edges) {
                if (!e.span && !(e.fw && e.cut)) continue;
                const A = nodes[e.a - base], B = nodes[e.b - base], m = 0.15 * e.len, d = Math.abs(A.y - B.y);
                if (d <= m) continue;
                const lo = A.y < B.y ? A : B, hi = lo === A ? B : A;
                if (e.span) lo.y += d - m;
                else {
                    // (a freeway in a cutting or a tunnel: the upper end goes deeper, unless a deck stands on it)
                    let deck = false; for (const id of hi.edges) if (edges[id - ebase].span) { deck = true; break; }
                    if (deck) continue;
                    if (hi.gy === undefined) hi.gy = hi.y;
                    hi.y -= d - m; hi.lift = Math.min(hi.lift || 0, 0) - (d - m);
                }
                n++;
            }
            if (!n) break;
        } };
        // (last: where the map leaves too little room for both, the lower road dips under the upper one more steeply than a road should)
        if (CITYMAP && LIFT) { limit(); enforce(false); limit(); level(); limit(); }
        // (round 22) a point where only freeway pieces meet is no junction: the two that run straightest through it take
        // the north and south sides, a ramp that leaves or joins the east or west; a point all of whose roads are carried is on a deck
        if (CITYMAP && LIFT) for (const n of nodes) {
            if (!n.edges.length) continue;
            const es = n.edges.map((id) => edges[id - ebase]);
            if (es.every((e) => e.span)) n.bridge = true;
            if (!es.every((e) => e.fw)) continue;
            n.fw = true;
            const dir = es.map((e) => { const o = nodes[(e.a === n.id ? e.b : e.a) - base], l = Math.hypot(o.x - n.x, o.z - n.z) || 1; return [(o.x - n.x) / l, (o.z - n.z) / l]; });
            let bi = 0, bj = -1, bd = 2;
            for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) { const d = dir[i][0] * dir[j][0] + dir[i][1] * dir[j][1]; if (d < bd) { bd = d; bi = i; bj = j; } }
            n.arms[0] = n.arms[1] = n.arms[2] = n.arms[3] = -1;
            n.arms[0] = es[bi].id; if (bj >= 0) n.arms[2] = es[bj].id;
            let k = 1; for (let i = 0; i < es.length; i++) { if (i === bi || i === bj) continue; n.arms[k] = es[i].id; k += 2; if (k > 3) break; }
        }
        // (a city: its streets go on into the belt's; Miami: the two causeways to the Keys)
        if (CITYMAP) { this.cityLinks(plan, ROAD, ROAD_BY_ID, plan.gridNode); if (LIFT) this.cityTubes(plan, ROAD, ROAD_BY_ID); } else this.causeways(plan, ROAD, D);
        // junctions, their size, signals (as plan.buildRoads does for the lattice)
        const BIG = (cl) => cl === ROAD.AVENUE.id || cl === ROAD.HIGHWAY.id;
        for (let i = base; i < plan.nodes.length; i++) {
            const n = plan.nodes[i], deg = n.edges.length;
            const straight = deg === 2 && ((n.arms[0] >= 0 && n.arms[2] >= 0) || (n.arms[1] >= 0 && n.arms[3] >= 0));
            n.junction = !n.fw && !(straight && plan.edges[n.edges[0]].cls === plan.edges[n.edges[1]].cls);
            let wx = 0, wz = 0;
            for (let k = 0; k < 4; k++) {
                const ei = n.arms[k]; if (ei < 0) continue;
                const w = ROAD_BY_ID[plan.edges[ei].cls].width;
                if (k === 0 || k === 2) wx = Math.max(wx, w); else wz = Math.max(wz, w);
            }
            n.hx = n.junction ? wx / 2 : 0; n.hz = n.junction ? wz / 2 : 0;
            const big = n.edges.filter((ei) => BIG(plan.edges[ei].cls)).length;
            const busy = n.edges.filter((ei) => plan.edges[ei].cls !== ROAD.RESID.id && plan.edges[ei].cls !== ROAD.LANE.id).length;
            // traffic lights where the map has them, and where two main roads cross
            n.signal = n.junction && deg >= 3 && (n.osmSignal || (big >= 1 && busy >= 3 && deg === 4));
            n.phaseOffset = (n.gi * 7 + n.gj * 13) % 4;
            n.dead = deg === 1;
        }
        // each edge's length can be short where a junction was joined: never below a metre
        for (let k = ebase; k < plan.edges.length; k++) plan.edges[k].len = Math.max(1, plan.edges[k].len);
        this.nodeBase = base; this.edgeBase = ebase;
        this.index(plan);
    }

    // The causeways across the strait: a Keys street going south to the shore, a quarter
    // street coming up to its north shore, joined by an avenue on an embankment.
    causeways(plan, ROAD, D) {
        this.links = [];
        const base = this.nodeBaseTmp ?? plan.nodes.length;
        const keyLand = (n) => n.district >= D0K && n.district < MIAMI_D0 && !n.bridge && plan.heightRaw(n.x, n.z) > 0.6;
        const D0K = MIAMI_D0 - 5;           // (the Keys' five districts come just before the quarter's)
        for (const c of CAUSEWAYS) {
            // the Keys' end: the southernmost node on a key near x with no road to the south
            let isl = null;
            for (const n of plan.nodes) {
                if (n.miami || Math.abs(n.x - c.x) > 450 || n.z > KEYS_Z1 || n.arms[2] >= 0 || !keyLand(n)) continue;
                if (!isl || n.z - Math.abs(n.x - c.x) * 0.3 > isl.z - Math.abs(isl.x - c.x) * 0.3) isl = n;
            }
            if (!isl) continue;
            // the quarter's end: a node on land near the north shore near qx with no road to the north
            let q = null, qs = -1e9;
            for (const n of plan.nodes) {
                if (!n.miami || n.causewayNode || n.z > this.z0 + 420 || Math.abs(n.x - c.qx) > 500 || n.arms[0] >= 0 || n.edges.length > 3 || this.districtAt(n.x, n.z) === 255) continue;
                const cl = n.edges.length ? plan.edges[n.edges[0]].cls : 6;
                const score = -Math.abs(n.x - c.qx) * 0.6 - (n.z - this.z0) + (cl === ROAD.AVENUE.id ? 120 : cl === ROAD.STREET.id ? 60 : 0);
                if (score > qs) { qs = score; q = n; }
            }
            if (!q) continue;
            // (a node at the very shore can stand in the sea's cell: its neighbourhood from the data's own map)
            { const qd = this.districtAt(q.x, q.z); if (qd !== 255 && q.district === MIAMI_D0) q.district = qd; }
            const len = Math.hypot(q.x - isl.x, q.z - isl.z), pieces = Math.max(2, Math.ceil(len / 60));
            let prev = isl;
            for (let s = 1; s <= pieces; s++) {
                let n;
                if (s === pieces) n = q;
                else {
                    const t = s / pieces, x = isl.x + (q.x - isl.x) * t, z = isl.z + (q.z - isl.z) * t;
                    const id = plan.nodes.length;
                    n = { id, gi: 900 + this.links.length, gj: 900 + s, x, z, y: isl.y + (q.y - isl.y) * t, edges: [], arms: [-1, -1, -1, -1], junction: false, signal: false, district: q.district, miami: true, causewayNode: true };
                    plan.nodes.push(n);
                }
                const id = plan.edges.length;
                const e = { id, a: prev.id, b: n.id, cls: ROAD.AVENUE.id, ew: false, len: Math.hypot(n.x - prev.x, n.z - prev.z), district: q.district, miami: true, name: c.name, lanes: 4, oneway: 0, overWater: false, causeway: true };
                plan.edges.push(e);
                prev.edges.push(id); n.edges.push(id);
                prev.arms[2] = id; n.arms[0] = id;
                prev = n;
            }
            this.links.push({ name: c.name, from: { x: isl.x, z: isl.z, node: isl.id }, to: { x: q.x, z: q.z, node: q.id } });
            // (the island's end is a lattice node: its junction box and lights again)
            const ni = isl, deg = ni.edges.length;
            const straight = deg === 2 && ((ni.arms[0] >= 0 && ni.arms[2] >= 0) || (ni.arms[1] >= 0 && ni.arms[3] >= 0));
            ni.junction = !(straight && plan.edges[ni.edges[0]].cls === plan.edges[ni.edges[1]].cls);
            let wx = 0, wz = 0;
            for (let k = 0; k < 4; k++) { const ei = ni.arms[k]; if (ei < 0) continue; const w = [18.4, 11.6, 6, 8, 17, 6, 8.4][plan.edges[ei].cls]; if (k === 0 || k === 2) wx = Math.max(wx, w); else wz = Math.max(wz, w); }
            ni.hx = ni.junction ? wx / 2 : 0; ni.hz = ni.junction ? wz / 2 : 0;
            ni.dead = false;
        }
        void base;
    }

    // A grid of the quarter's streets (64 m) for nearestEdge, and the chunk lists.
    index(plan) {
        const G = 64, grid = this.grid = new Map();
        const key = (i, j) => (j + 1000) * 4000 + i + 1000;
        this.gkey = key; this.G = G;
        for (let k = this.edgeBase; k < plan.edges.length; k++) {
            const e = plan.edges[k], A = plan.nodes[e.a], B = plan.nodes[e.b];
            const n = Math.max(1, Math.ceil(e.len / (G / 2)));
            const seen = new Set();
            for (let s = 0; s <= n; s++) {
                const x = A.x + (B.x - A.x) * s / n, z = A.z + (B.z - A.z) * s / n;
                const kk = key(Math.floor(x / G), Math.floor(z / G));
                if (seen.has(kk)) continue; seen.add(kk);
                (grid.get(kk) || grid.set(kk, []).get(kk)).push(k);
                if (e.fw) (this.fwCells || (this.fwCells = new Set())).add(kk);      // (round 22: the cells with a freeway piece, for fwAt)
            }
        }
        // what each chunk of 200 m holds
        const ch = this.chunks = new Map();
        const put = (x, z, what, v) => { const kk = ckey(Math.floor(x / CH), Math.floor(z / CH)); let c = ch.get(kk); if (!c) ch.set(kk, c = { edges: [], nodes: [], bld: [], pois: [], feats: [] }); c[what].push(v); };
        for (let k = this.edgeBase; k < plan.edges.length; k++) { const e = plan.edges[k], A = plan.nodes[e.a], B = plan.nodes[e.b]; put((A.x + B.x) / 2, (A.z + B.z) / 2, 'edges', k); }
        for (let k = this.nodeBase; k < plan.nodes.length; k++) { const n = plan.nodes[k]; put(n.x, n.z, 'nodes', k); }
        const B = this.data.bld;
        for (let i = 0; i < B.n; i++) put(this.x0 + B.x[i], this.z0 + B.z[i], 'bld', i);
        this.data.pois.forEach((p, i) => put(this.x0 + p.x, this.z0 + p.z, 'pois', i));
        this.data.feats.forEach((f, i) => put(this.x0 + f.x, this.z0 + f.z, 'feats', i));
    }

    // (HD map) More edges and nodes of the quarter's kind, added after index() (plan.js hdLinks: the bridge
    // and the causeway to the HD edition's new land): into the street grid and the chunks' lists.
    indexMore(plan, edgeIds, nodeIds) {
        const G = this.G, key = this.gkey, grid = this.grid, ch = this.chunks;
        const put = (x, z, what, v) => { const kk = ckey(Math.floor(x / CH), Math.floor(z / CH)); let c = ch.get(kk); if (!c) ch.set(kk, c = { edges: [], nodes: [], bld: [], pois: [], feats: [] }); c[what].push(v); };
        for (const k of edgeIds) {
            const e = plan.edges[k], A = plan.nodes[e.a], B = plan.nodes[e.b];
            const n = Math.max(1, Math.ceil(e.len / (G / 2))), seen = new Set();
            for (let s = 0; s <= n; s++) {
                const x = A.x + (B.x - A.x) * s / n, z = A.z + (B.z - A.z) * s / n, kk = key(Math.floor(x / G), Math.floor(z / G));
                if (seen.has(kk)) continue; seen.add(kk);
                (grid.get(kk) || grid.set(kk, []).get(kk)).push(k);
            }
            put((A.x + B.x) / 2, (A.z + B.z) / 2, 'edges', k);
        }
        for (const k of nodeIds) { const n = plan.nodes[k]; put(n.x, n.z, 'nodes', k); }
    }

    // (round 22, a city) Is (x, z), at height y, on the paved strip of a freeway piece (within `m` metres of it)? Nothing of a
    // street beside it (a lamp post, a tree, a parked car) may stand there.
    fwAt(plan, x, z, y, m = 0.9) {
        if (!this.fwCells) return false;
        const G = this.G, ci = Math.floor(x / G), cj = Math.floor(z / G);
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
            const k = this.gkey(ci + di, cj + dj);
            if (!this.fwCells.has(k)) continue;
            const list = this.grid.get(k);
            for (let q = 0; q < list.length; q++) {
                const o = plan.edges[list[q]];
                if (!o.fw) continue;
                const A = plan.nodes[o.a], B = plan.nodes[o.b], ex = (B.x - A.x) / o.len, ez = (B.z - A.z) / o.len;
                const s = (x - A.x) * ex + (z - A.z) * ez;
                if (s < -1 || s > o.len + 1) continue;
                if (Math.abs(-(x - A.x) * ez + (z - A.z) * ex - o.off) > o.hw + m) continue;
                if (Math.abs(plan.edgeHeight(o, Math.max(0, Math.min(1, s / o.len))) - y) < 3) return true;
            }
        }
        return false;
    }

    // The nearest point on the quarter's streets: { edge, x, z, t, dist } or null.
    nearestEdge(plan, x, z, maxDist, skip = null) {
        if (!this.grid) return null;
        const G = this.G, key = this.gkey;
        const ci = Math.floor(x / G), cj = Math.floor(z / G);
        let best = null, bd = maxDist;
        const R = Math.ceil(maxDist / G);
        for (let r = 0; r <= R; r++) {
            if (best && (r - 1) * G > bd) break;
            for (let dj = -r; dj <= r; dj++) {
                const step = Math.abs(dj) === r ? 1 : 2 * r;
                for (let di = -r; di <= r; di += step || 1) {
                    const list = this.grid.get(key(ci + di, cj + dj));
                    if (!list) continue;
                    for (const k of list) {
                        const e = plan.edges[k];
                        if (skip && skip(e)) continue;
                        const A = plan.nodes[e.a], B = plan.nodes[e.b];
                        const ex = B.x - A.x, ez = B.z - A.z, l2 = ex * ex + ez * ez || 1;
                        let t = ((x - A.x) * ex + (z - A.z) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
                        const qx = A.x + ex * t, qz = A.z + ez * t, d = Math.hypot(qx - x, qz - z);
                        if (d < bd) { bd = d; best = { edge: e, x: qx, z: qz, t, dist: d }; }
                    }
                }
            }
        }
        return best;
    }

    // What of the quarter a chunk holds (world/lots.js survey).
    survey(plan, ch, isBulb) {
        const c = this.chunks.get(ch.key);
        if (!c) return false;
        for (const k of c.edges) ch.edges.push(plan.edges[k]);
        for (const k of c.nodes) {
            const n = plan.nodes[k];
            if (isBulb(n)) { const bl = { x: n.x, z: n.z, y: n.y, r: 9.5, node: n.id }; ch.nearBulbs.push(bl); ch.bulbs.push(bl); }
            ch.nodes.push(n);
        }
        ch.miami = c;
        return true;
    }
}

export { inMiami, MIAMI };
