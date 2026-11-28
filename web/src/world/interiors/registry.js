// Every building on the island as something that can be opened: the boxes of the city
// (world/lots.js: `content.boxes`) grouped into buildings (a tower standing on a podium
// is one building of two parts), found by position through a grid, and resolved on
// demand into storeys, doors, a stair core and a class of use. Nothing here is built
// for a building until somebody asks for it, and nothing depends on where a building
// stands or what its district is called: only on its record.
//
// A building's id is the index of its ground box in `content.boxes`.

import { COL_BOX } from '../collision.js';
import { partStoreys, faceCells, facePoint, faceWidth, classify, tenantOf, styleGeom, WALL_T, FACE_N, FACE_T, WALL_MAT, frontFace } from './layout.js';

const CELL = 48;

// A building's id: where its ground box stands (to half a metre). It is the same number
// however the list of boxes is ordered, and whenever that part of the map is loaded.
export const idAt = (x, z) => (Math.round(x * 2) + 1048576) * 2097152 + (Math.round(z * 2) + 1048576);

// The boxes are taken in a few at a time (ingest: a time budget per frame), never in
// one pass, and may come and go: a map that is generated as the player travels calls
//   registry.added(boxes)      records that have appeared (or simply lets `content.boxes` grow)
//   registry.removed(boxes)    records that are gone
// and, if it replaces the whole list, the registry notices and starts again.
export class Registry {
    constructor(world) {
        this.world = world;
        this.plan = world.plan;
        this.C = world.content;
        this.byId = new Map();          // id -> { id, b, idx, ups: [{ b, idx }] }
        this.cache = new Map();         // resolved buildings
        this.special = new Map();       // id -> { kind, name, ... } (gun store, dealer, police, hospital)
        this.grid = new Map();          // cell key -> [ids]
        this.onAdd = [];                // (entry) => {} for whoever wants to know of new buildings
        this.onRemove = [];             // (id) => {}
        this.pending = [];              // boxes that stand on a box not yet seen
        this.cursor = 0;
        this.first = null;
        this.ready = false;             // true once every box now in the list has been taken in
        this.gables = null;
    }

    // Take in boxes the list has gained since last time, for at most `ms` milliseconds.
    ingest(ms = 1) {
        const list = this.C.boxes;
        if (!list) return;
        if (list.length < this.cursor || (this.cursor > 0 && list[0] !== this.first)) this.reset();
        if (this.cursor >= list.length && !this.pending.length) { this.ready = true; return; }
        const t0 = performance.now();
        this.first = list[0];
        let n = 0;
        while (this.cursor < list.length) {
            this.take(list[this.cursor], this.cursor);
            this.cursor++;
            if (++n % 64 === 0 && performance.now() - t0 > ms) return;
        }
        // boxes that stand on others, now that the others are known
        const rest = [];
        for (const e of this.pending) if (!this.stack(e.b, e.idx)) rest.push(e);
        this.pending = rest.length < this.pending.length ? rest : [];
        this.ready = true;
    }
    reset() {
        for (const id of Array.from(this.byId.keys())) for (const fn of this.onRemove) fn(id);
        this.byId.clear(); this.cache.clear(); this.grid.clear(); this.pending = [];
        this.cursor = 0; this.ready = false; this.gables = null;
    }
    added(boxes) { for (const b of boxes) this.take(b, this.C.boxes.indexOf(b)); }
    removed(boxes) {
        for (const b of boxes) {
            const id = b._bid;
            if (id === undefined) continue;
            const e = this.byId.get(id);
            if (!e) continue;
            if (e.b !== b) { e.ups = e.ups.filter((u) => u.b !== b); this.cache.delete(id); continue; }
            for (const fn of this.onRemove) fn(id);
            this.byId.delete(id); this.cache.delete(id);
            this.eachCell(b, (k) => { const c = this.grid.get(k); if (c) { const i = c.indexOf(id); if (i >= 0) c.splice(i, 1); } });
        }
    }

    take(b, idx) {
        if (b._bid !== undefined && this.byId.has(b._bid)) return;
        // (a building turned off the axes, as many of the Miami quarter's are, gets no inside: rooms, doors and
        // stairs are laid out along the axes; one within a degree of them is taken as it is)
        if (b.rot && Math.abs(b.rot) > 0.0175) return;
        const g = b.y0 + b.bury;
        // a box that starts well above the land stands on another one
        if (g - this.plan.heightAt(b.x, b.z) > 2.2) { if (!this.stack(b, idx)) this.pending.push({ b, idx }); return; }
        const id = idAt(b.x, b.z);
        if (this.byId.has(id)) return;
        b._bid = id;
        const e = { id, b, idx, ups: [] };
        this.byId.set(id, e);
        this.eachCell(b, (k) => { let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(id); });
        for (const fn of this.onAdd) fn(e);
    }
    stack(b, idx) {
        let best = null, bd = 1e9;
        for (const id of this.near(b.x, b.z, 1, this._st || (this._st = []))) {
            const e = this.byId.get(id), p = e.b;
            if (Math.abs(b.x - p.x) > p.w / 2 || Math.abs(b.z - p.z) > p.d / 2) continue;
            const d = Math.abs(b.x - p.x) + Math.abs(b.z - p.z);
            if (d < bd) { bd = d; best = e; }
        }
        if (!best) return false;
        b._bid = best.id;
        best.ups.push({ b, idx });
        this.cache.delete(best.id);
        return true;
    }
    eachCell(b, fn) {
        const i0 = Math.floor((b.x - b.w / 2) / CELL), i1 = Math.floor((b.x + b.w / 2) / CELL), j0 = Math.floor((b.z - b.d / 2) / CELL), j1 = Math.floor((b.z + b.d / 2) / CELL);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(i * 65536 + j);
    }

    rec(id) { const e = this.byId.get(id); return e ? e.b : null; }

    // Ids of the buildings whose grid cells touch the square of half size r round (x, z).
    near(x, z, r, out = []) {
        out.length = 0;
        const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const c = this.grid.get(i * 65536 + j);
            if (!c) continue;
            for (const id of c) if (!out.includes(id)) out.push(id);
        }
        return out;
    }

    // Distance from (x, z) to the footprint of building id (0 inside).
    dist(id, x, z) {
        const b = this.rec(id);
        if (!b) return 1e9;
        const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2), dz = Math.max(0, Math.abs(z - b.z) - b.d / 2);
        return Math.hypot(dx, dz);
    }

    // The building whose footprint holds (x, z), or -1.
    at(x, z, pad = 0) {
        for (const id of this.near(x, z, 1 + pad, this._at || (this._at = []))) {
            const b = this.byId.get(id).b;
            if (Math.abs(x - b.x) <= b.w / 2 + pad && Math.abs(z - b.z) <= b.d / 2 + pad) return id;
        }
        return -1;
    }

    // The solid collider the city gave a box (found where the box stands, when it is needed).
    colliderOf(b, level) {
        let best = null, bd = 3;
        for (const c of this.world.colliders.query(b.x, b.z, 1)) {
            if (c.type !== COL_BOX || c.prop || c.parked || c.bld !== undefined || c.inner !== undefined) continue;
            if (Math.abs(c.x - b.x) > 0.02 || Math.abs(c.z - b.z) > 0.02 || Math.abs(c.hx - b.w / 2) > 0.02 || Math.abs(c.hz - b.d / 2) > 0.02) continue;
            const d = Math.min(Math.abs(c.y0 - b.y0), Math.abs(c.y0 - level));
            if (d < bd) { bd = d; best = c; }
        }
        return best;
    }

    // Has the box a pitched roof on it? (a gable of the city's list sits on its middle)
    gabled(b) {
        if (!this.gables || this.gablesN !== (this.C.gables || []).length) {
            this.gables = new Set(); this.gablesN = (this.C.gables || []).length;
            for (const ga of this.C.gables || []) this.gables.add(`${Math.round(ga.x)},${Math.round(ga.z)}`);
        }
        return this.gables.has(`${Math.round(b.x)},${Math.round(b.z)}`);
    }

    // ------------------------------------------------------------------ one building
    get(id) {
        let B = this.cache.get(id);
        if (B) return B;
        const e = this.byId.get(id);
        if (!e) return null;
        B = this.resolve(e);
        this.cache.set(id, B);
        return B;
    }

    resolve(e) {
        const id = e.id, base = e.b;
        const B = { id, x: base.x, z: base.z, x0: base.x - base.w / 2, x1: base.x + base.w / 2, z0: base.z - base.d / 2, z1: base.z + base.d / 2 };
        // the parts, bottom to top: the ground box, then whatever stands on it
        const ups = e.ups.slice().sort((a, b) => (a.b.y0 + a.b.bury) - (b.b.y0 + b.b.bury));
        const parts = [];
        const mk = (b, idx) => {
            const g = b.y0 + b.bury;
            return { idx, b, g, H: b.h - b.bury, top: g + b.h - b.bury, x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2, enter: false, geom: styleGeom(b.style), mat: WALL_MAT[styleGeom(b.style).mat] || WALL_MAT.plaster };
        };
        parts.push(mk(base, e.idx));
        parts[0].enter = true;
        let prev = parts[0];
        for (const u of ups) {
            const p = mk(u.b, u.idx);
            // lived in only if it is big enough for a stair and rests on the part below
            if (prev.enter && Math.abs(p.g - prev.top) < 1.2 && Math.min(p.b.w, p.b.d) >= 9 && p.H >= 2.6 && p.x0 >= prev.x0 - 0.01 && p.x1 <= prev.x1 + 0.01 && p.z0 >= prev.z0 - 0.01 && p.z1 <= prev.z1 + 0.01) { p.enter = true; prev = p; }
            parts.push(p);
        }
        for (const p of parts) p.col = this.colliderOf(p.b, p.g);
        B.parts = parts;
        // storeys of the parts that can be entered
        const H = (x, z) => this.plan.heightAt(x, z);
        const storeys = [];
        for (let k = 0; k < parts.length; k++) {
            const p = parts[k];
            if (!p.enter) continue;
            p.storeys = partStoreys(p.b);
            p.s0 = storeys.length;
            for (let s = 0; s < p.storeys.length; s++) {
                const st = p.storeys[s];
                storeys.push({ part: k, si: s, y: p.g + st.y, h: st.h, floor: p.g + st.y, shop: !!st.shop, hall: !!st.hall });
            }
        }
        // the ground floor clears the land inside the walls (a box starts at the lowest corner)
        {
            const p = parts[0];
            let mt = -1e9;
            for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) mt = Math.max(mt, H(p.x0 + (p.x1 - p.x0) * i / 4, p.z0 + (p.z1 - p.z0) * j / 4));
            const rise = Math.max(0.03, Math.min(mt - p.g + 0.05, Math.max(0.03, storeys[0].h - 2.3)));
            storeys[0].floor = p.g + rise;
        }
        B.storeys = storeys;
        B.top = prev.top;
        B.roofPart = parts.indexOf(prev);
        B.flatRoof = !this.gabled(prev.b) && prev.geom.type !== 2 && prev.geom.type !== 3;
        B.cls = classify(base, storeys.length);
        const sp = this.special.get(id);
        B.special = sp || null;
        B.tenant = sp ? sp.kind : (storeys[0].shop ? tenantOf(base, B.cls) : null);
        B.seed = (Math.floor(base.seed * 1e9) ^ Math.imul(Math.round(base.x * 2) + Math.round(base.z * 2) * 7919, 2654435761)) >>> 0;
        this.placeDoors(B);
        this.placeCore(B);
        return B;
    }

    // Is the point outside every other building (and on land)?
    clearOutside(x, z, self) {
        if (this.plan.heightAt(x, z) < 0.3) return false;
        const id = this.at(x, z, 0.3);
        return id < 0 || id === self;
    }

    placeDoors(B) {
        const p = B.parts[0], b = p.b, st0 = p.storeys[0];
        const rise = B.storeys[0].floor - p.g;
        const doors = [];
        const faceRoad = [];
        const add = (f, a0, a1, y1, kind, cellIndex) => {
            const a = (a0 + a1) / 2;
            const o = facePoint(b, f, a, 1.1), w = facePoint(b, f, a, -WALL_T / 2);
            if (!this.clearOutside(o.x, o.z, B.id)) return null;
            if (faceRoad[f] === undefined) { const m = facePoint(b, f, faceWidth(b, f) / 2, 1.1), nr = this.plan.nearestRoad(m.x, m.z, 60); faceRoad[f] = nr ? nr.dist : 99; }
            const d = { part: 0, f, a0, a1, y0: rise, y1: Math.max(rise + 2.0, y1), kind, cell: cellIndex, x: w.x, z: w.z, nx: FACE_N[f][0], nz: FACE_N[f][1], tx: FACE_T[f][0], tz: FACE_T[f][1], road: faceRoad[f] + Math.abs(a - faceWidth(b, f) / 2) * 0.02, open: 0, want: 0, broken: false, lock: 'auto', hp: kind === 'roller' || kind === 'slide' ? 300 : 90 };
            // steps down to the land where it lies lower than the floor
            const out = this.plan.heightAt(o.x, o.z);
            d.drop = Math.max(0, B.storeys[0].floor - out);
            doors.push(d);
            return d;
        };
        B.faceCells0 = [0, 1, 2, 3].map((f) => faceCells(b, f, st0));
        if (st0.shop || p.geom.type === 2) {
            for (let f = 0; f < 4; f++) B.faceCells0[f].forEach((c, i) => {
                for (const op of c.ops) {
                    if (op.kind === 'door') add(f, op.a0, op.a1, op.y1, 'shopdoor', i);
                    else if (op.kind === 'roller') add(f, op.a0, op.a1, op.y1, 'roller', i);
                }
            });
            // not more doors than a building needs: the ones nearest a street
            doors.sort((x, y) => x.road - y.road);
            const keep = Math.max(2, Math.min(10, Math.round((b.w + b.d) / 9)));
            if (doors.length > keep) doors.length = keep;
        }
        if (!doors.length) {
            // one front door, on the side nearest a street, in the bay nearest its middle
            const order = [0, 1, 2, 3].map((f) => {
                const o = facePoint(b, f, faceWidth(b, f) / 2, 2);
                const nr = this.plan.nearestRoad(o.x, o.z, 200);
                return { f, d: (nr ? nr.dist : 500) + (this.clearOutside(o.x, o.z, B.id) ? 0 : 1000) - (f === frontFace(this.plan, b) ? 600 : 0) };
            }).sort((x, y) => x.d - y.d);
            for (const { f } of order) {
                const cells = B.faceCells0[f], Wf = faceWidth(b, f);
                const idx = cells.map((c, i) => i).sort((i, j) => Math.abs((cells[i].a0 + cells[i].a1) / 2 - Wf / 2) - Math.abs((cells[j].a0 + cells[j].a1) / 2 - Wf / 2));
                for (const i of idx) {
                    const c = cells[i], op = c.ops[0], mid = (c.a0 + c.a1) / 2;
                    let d = null;
                    if (p.geom.type === 3) {
                        // hangar doors: the middle leaves slide apart
                        const half = Math.min(Wf * 0.3, 9);
                        d = add(f, Wf / 2 - half, Wf / 2 + half, rise + Math.min(p.H * 0.72 - 0.3, 7.5), 'slide', i);
                    } else if (op && op.kind === 'win') {
                        // the bay's window becomes the doorway: as wide as the window, up to its head
                        const hw = Math.max(0.6, (op.a1 - op.a0) / 2);
                        d = add(f, mid - hw, mid + hw, Math.max(op.y1, rise + 2.15), 'door', i);
                    } else d = add(f, mid - 0.6, mid + 0.6, rise + 2.15, 'door', i);
                    if (d) break;
                }
                if (doors.length) break;
            }
        }
        if (!doors.length) {
            // hemmed in on every side: a door all the same, in the middle of the first face
            const Wf = faceWidth(b, 0), w = facePoint(b, 0, Wf / 2, -WALL_T / 2);
            doors.push({ part: 0, f: 0, a0: Wf / 2 - 0.6, a1: Wf / 2 + 0.6, y0: rise, y1: rise + 2.15, kind: 'door', cell: 0, x: w.x, z: w.z, nx: 0, nz: -1, tx: 1, tz: 0, road: 99, open: 0, want: 0, broken: false, drop: 0, lock: 'auto', hp: 90 });
        }
        doors.forEach((d, i) => { d.i = i; });
        B.doors = doors;
    }

    // The stair core: two lanes side by side in which the flights alternate, so that
    // the head of one flight is the foot of the next. It stands inside the innermost
    // part, so one core serves the podium, the tower and the roof.
    placeCore(B) {
        B.core = null;
        const n = B.storeys.length;
        if (n < 2) return;
        const top = B.parts[B.roofPart];
        const ix0 = top.x0 + WALL_T, ix1 = top.x1 - WALL_T, iz0 = top.z0 + WALL_T, iz1 = top.z1 - WALL_T;
        const w = ix1 - ix0, d = iz1 - iz0;
        const alongX = w >= d;
        const long = alongX ? w : d, short = alongX ? d : w;
        let maxH = 0;
        for (const s of B.storeys) maxH = Math.max(maxH, s.h);
        const LAND = 1.25, CW = 2.6;
        let run = Math.min(6.5, Math.max(3.4, maxH * 1.2));
        if (long < run + LAND * 2 + 0.4) run = long - LAND * 2 - 0.4;
        if (run < 2.4 || short < CW + 1.3) return;       // no room for stairs: one storey in use
        const off = short >= 11 && long >= run + LAND * 2 + 3.4 ? 1.5 : 0;
        // the corner away from the first door
        const d0 = B.doors[0];
        const sx = d0 && d0.x < B.x ? 1 : -1, sz = d0 && d0.z < B.z ? 1 : -1;
        let cx0, cz0, cx1, cz1;
        if (alongX) {
            cz0 = sz > 0 ? iz1 - off - CW : iz0 + off; cz1 = cz0 + CW;
            cx0 = sx > 0 ? ix1 - off - LAND - run : ix0 + off + LAND; cx1 = cx0 + run;
        } else {
            cx0 = sx > 0 ? ix1 - off - CW : ix0 + off; cx1 = cx0 + CW;
            cz0 = sz > 0 ? iz1 - off - LAND - run : iz0 + off + LAND; cz1 = cz0 + run;
        }
        const core = { x0: cx0, x1: cx1, z0: cz0, z1: cz1, alongX, run, land: LAND, lift: n >= 5 };
        // lanes: [x0, x1, z0, z1] of lane 0 and lane 1
        const lw = 1.1, sw = 0.14;
        if (alongX) { core.lanes = [{ x0: cx0, x1: cx1, z0: cz0 + sw, z1: cz0 + sw + lw }, { x0: cx0, x1: cx1, z0: cz1 - sw - lw, z1: cz1 - sw }]; }
        else { core.lanes = [{ x0: cx0 + sw, x1: cx0 + sw + lw, z0: cz0, z1: cz1 }, { x0: cx1 - sw - lw, x1: cx1 - sw, z0: cz0, z1: cz1 }]; }
        // the landing in front of each end, kept clear on every storey
        core.clear = alongX ? { x0: cx0 - LAND, x1: cx1 + LAND, z0: cz0, z1: cz1 } : { x0: cx0, x1: cx1, z0: cz0 - LAND, z1: cz1 + LAND };
        B.core = core;
        B.roofStair = B.flatRoof;
        // flights: flight s climbs from storey s to s + 1 (or to the roof) in lane s % 2,
        // towards the high end (u1) when s is even and back when it is odd
        core.flights = [];
        const nf = B.roofStair ? n : n - 1;
        for (let s = 0; s < nf; s++) {
            const lane = core.lanes[s % 2];
            const y0 = B.storeys[s].floor, y1 = s + 1 < n ? B.storeys[s + 1].floor : B.top;
            core.flights.push({ s, lane, up: s % 2 === 0, y0, y1 });
        }
        // doors that would open straight into the core are left as painted ones
        const pad = 0.5;
        B.doors = B.doors.filter((dr) => {
            if (B.parts[0] !== top && off > 0) return true;
            const px = dr.x - dr.nx * 0.9, pz = dr.z - dr.nz * 0.9;
            return !(px > core.clear.x0 - pad && px < core.clear.x1 + pad && pz > core.clear.z0 - pad && pz < core.clear.z1 + pad) || B.doors.length === 1;
        });
        B.doors.forEach((dr, i) => { dr.i = i; });
    }

    // The height of the stairs under (x, z) for something at height y, or -1e9.
    stairAt(B, x, z, y) {
        const c = B.core;
        if (!c) return -1e9;
        // (a step beyond each end counts as the flight's first and last tread: the floor carries on there)
        const e = 0.75, ex = c.alongX ? e : 0, ez = c.alongX ? 0 : e;
        if (x < c.x0 - ex || x > c.x1 + ex || z < c.z0 - ez || z > c.z1 + ez) return -1e9;
        let best = -1e9;
        for (const fl of c.flights) {
            const L = fl.lane;
            if (x < L.x0 - ex || x > L.x1 + ex || z < L.z0 - ez || z > L.z1 + ez) continue;
            let t = c.alongX ? (x - c.x0) / (c.x1 - c.x0) : (z - c.z0) / (c.z1 - c.z0);
            if (!fl.up) t = 1 - t;
            if (t < 0) continue;            // before the foot of the flight: the floor
            const h = fl.y0 + (fl.y1 - fl.y0) * Math.max(0, Math.min(1, t));
            if (h <= y + 1.6 && h > best) best = h;
        }
        return best;
    }
}

export function fractSeed(seed, k) { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }
