// The building kit near the player: real sills, window heads, cornices, parapets,
// balconies, fire escapes, bay windows, air-conditioning units, shop-front frames, blade
// signs, entrance canopies, rooftop plant, the petrol station's canopy, pumps and glass
// front, barn doors, steeples, porticoes, hangar gantries (pieces.js, rules.js).
//
// All of it is ONE mesh: every building's pieces are copied, already placed, into a range
// of one shared buffer, the way the roads share theirs (roads.js GroundSlab). One draw call
// for the lot, whatever the number of pieces; the facade shader keeps doing the far look.
// The mesh uses the props' material (core/geom.js hintedMaterial, the same program as the
// street props: nothing new is compiled). Buildings are filled nearest first: the detailed
// pieces close by, the simple ones further out, until the triangle budget of the quality
// is spent. The boxes a piece stands in for (a rooftop unit, a stair house, a petrol
// canopy) are left out of their own fields while it is there (NearField.drop).
//
// Quality (KIT_Q): off at Very low and when the frame floor has taken the walls' detail
// away (quality.detail 0); radii and budgets per level. Destruction: a building that
// loses storeys keeps the pieces of what still stands; a ruin has none.

import * as THREE from 'three';
import { KIT } from './pieces.js';
import { MITRE, P } from './names.js';
import { buildingKit } from './rules.js';
import { lodK, LOD } from '../lod.js';

// per quality: the distance out to which pieces are detailed (L0), out to which they are drawn at all (L1), and the triangle budget
export const KIT_Q = {
    verylow: { r0: 0, r1: 0, tris: 0 },
    low: { r0: 24, r1: 75, tris: 28000 },
    medium: { r0: 32, r1: 115, tris: 60000 },
    // (round 9: the detailed level reaches further at High and Ultra, inside the same triangle budget, paid for by the far
    // skyline's saving; was 48 and 70 m)
    high: { r0: 56, r1: 165, tris: 100000 },
    ultra: { r0: 84, r1: 230, tris: 160000 },
};
const FADE = 0.12;              // (round 9) share of a ring's radius over which its pieces dissolve (kitMaterial), 6 m at least
const NEAR_ONLY = 0.62;         // pieces marked near are drawn out to this share of r1 only
const L0_H = 12;                // at the detailed level, pieces higher than this over the building's foot are drawn simple all the same
const STEP_MS = 1.2;            // building and taking down in a frame, at most
const PLAN_MS = 1.0;            // working out placements in a frame, at most
const _cos = Math.cos, _sin = Math.sin;

// (round 9) The kit's material: the props' program (core/geom.js hintedMaterial, same inputs) plus a dither fade at the
// edges of the kit's rings, measured per pixel, so pieces never pop: everything dissolves over the last FADE of r1
// (where a building's pieces are taken down), and the pieces marked near (aMat.x = 1, written by writePieces) over the
// last FADE of r1 * NEAR_ONLY (where the building is baked again without them). One more program than before, compiled
// at the warm-up; no draw call more. uKitBand: [r1 start, r1 end, near start, near end] in metres.
export const KIT_BAND = { value: new THREE.Vector4(1e6, 1e6 + 1, 1e6, 1e6 + 1) };
function kitMaterial(city) {
    const base = city.propMat;
    const mat = base.clone();
    mat.userData = base.userData;          // (the night and emission uniforms are the props': the city sets them once)
    const inner = base.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
        inner(sh, r);
        sh.uniforms.uKitBand = KIT_BAND;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vKitW;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKitW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vKitW; uniform vec4 uKitBand;')
            .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
                {
                    float kd = distance(cameraPosition.xz, vKitW.xz);
                    float kk = max(smoothstep(uKitBand.x, uKitBand.y, kd), vMat.x > 0.5 ? smoothstep(uKitBand.z, uKitBand.w, kd) : 0.0);
                    if (kk > 0.001 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < kk) discard;
                }`);
    };
    mat.customProgramCacheKey = () => 'nh-kit-fade';
    return mat;
}

// vertices for a quality's budget, with room for the far units (pools, landmark tops) and the gaps before they are closed
const slabCap = (k, r30) => Math.ceil(((r30 && k.tris >= KIT_Q.high.tris ? k.tris * 1.25 : k.tris) + 9000) * 3 * 1.15);

class Slab {
    constructor(cap) {
        this.cap = cap;
        const geo = new THREE.BufferGeometry();
        this.pos = new THREE.BufferAttribute(new Float32Array(cap * 3), 3);
        this.nrm = new THREE.BufferAttribute(new Int8Array(cap * 3), 3, true);
        this.col = new THREE.BufferAttribute(new Uint16Array(cap * 3), 3, true);
        this.mat = new THREE.BufferAttribute(new Uint8Array(cap * 4), 4, true);
        for (const a of [this.pos, this.nrm, this.col, this.mat]) a.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('position', this.pos); geo.setAttribute('normal', this.nrm); geo.setAttribute('color', this.col); geo.setAttribute('aMat', this.mat);
        geo.setDrawRange(0, 0);
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
        this.geo = geo;
        this.free = [[0, cap]];         // [start, count] in vertices, sorted
        this.top = 0;                   // the end of the last range in use
        this.used = 0;
    }
    alloc(n) {
        for (let i = 0; i < this.free.length; i++) {
            const f = this.free[i];
            if (f[1] >= n) {
                const s = f[0];
                f[0] += n; f[1] -= n;
                if (f[1] === 0) this.free.splice(i, 1);
                this.top = Math.max(this.top, s + n);
                this.used += n;
                return s;
            }
        }
        return -1;
    }
    release(s, n) {
        // the range drawn as nothing (all its corners at one point)
        this.pos.array.fill(0, s * 3, (s + n) * 3);
        this.mark(s, n);
        this.used -= n;
        const fr = this.free;
        let i = 0;
        while (i < fr.length && fr[i][0] < s) i++;
        fr.splice(i, 0, [s, n]);
        // merge with the neighbours
        if (i + 1 < fr.length && fr[i][0] + fr[i][1] === fr[i + 1][0]) { fr[i][1] += fr[i + 1][1]; fr.splice(i + 1, 1); }
        if (i > 0 && fr[i - 1][0] + fr[i - 1][1] === fr[i][0]) { fr[i - 1][1] += fr[i][1]; fr.splice(i, 1); }
        const last = fr[fr.length - 1];
        if (last && last[0] + last[1] === this.cap) this.top = Math.min(this.top, last[0]);
    }
    mark(s, n) {
        this.pos.addUpdateRange(s * 3, n * 3); this.pos.needsUpdate = true;
        this.nrm.addUpdateRange(s * 3, n * 3); this.nrm.needsUpdate = true;
        this.col.addUpdateRange(s * 3, n * 3); this.col.needsUpdate = true;
        this.mat.addUpdateRange(s * 4, n * 4); this.mat.needsUpdate = true;
    }
}

export class BuildingKit {
    // city: the City (its fields, material, scene); opts: { styles: the facade's style table, windows: the photographic facade is there, frontOf(b) }
    constructor(city, opts = {}) {
        this.city = city;
        this.styles = opts.styles || null;
        this.windows = !!opts.windows;
        // (round 30, Light and Full only: kit/r30.js's pieces, and the city they are chosen for; never in Mini)
        this.r30 = !!opts.r30; this.cityId = opts.city || 'miami';
        // (at Low and Very low the kit stays as it was before round 30: the new pieces, and the painted windows' pieces, from Medium up)
        this.r30All = this.r30; this.winPhoto = !!opts.winPhoto; this.ptd = !!opts.ptd;
        if (this.r30All && (city.quality.name === 'low' || city.quality.name === 'verylow')) { this.r30 = false; this.windows = this.winPhoto; }
        this.frontOf = opts.frontOf || (() => 2);
        this.farRadius = opts.farRadius || (() => 400);         // (q) -> how far the far units are drawn (the garden pools: where the old pools field drew them)
        this.farR = 400;
        this.q = KIT_Q.low;
        this.on = false;
        // (the buffer is sized for the quality's budget, and the pools and landmark tops beside it; made bigger, all at once,
        // only if a higher quality is chosen in the menu)
        this.slab = new Slab(slabCap(KIT_Q[city.quality.name] || KIT_Q.low, this.r30));
        // (an instanced mesh of one: the very program of the street props' fields)
        this.mesh = new THREE.InstancedMesh(this.slab.geo, kitMaterial(city), 1);
        this.mesh.setMatrixAt(0, new THREE.Matrix4());
        this.mesh.count = 1;
        this.mesh.name = 'building kit';
        this.mesh.frustumCulled = true;
        this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
        // (no shadow of its own: that would be a second draw call in the shadow pass; the pieces carry their shading baked in)
        this.mesh.castShadow = false; this.mesh.receiveShadow = true;
        this.mesh.userData.drawRank = -1;        // (round 16: right after the buildings, render/drawsort.js)
        this.mesh.visible = true;               // (seen at the warm-up: its program is the props' one anyway)
        city.scene.add(this.mesh);
        this.units = new Map();         // key -> unit (a building box, or a record of a generator)
        this.always = [];               // the units drawn at every distance (the landmarks' tops)
        this.byChunk = new Map();       // chunk key -> [unit]
        this.byId = new Map();          // building id -> unit
        this.queue = [];
        this.lastX = 1e9; this.lastZ = 1e9; this.wait = 0;
        this.stateOf = null;            // (box) -> null (whole), { height } (metres still standing) or { ruin: true }: the destruction code's (game/buildings.js)
        this.perf = { baked: 0, tris: 0, units: 0, ms: 0, max: 0, planMax: 0, placeMax: 0 };
        city.listeners.push({ add: (ch) => this.attach(ch), remove: (ch) => this.detach(ch) });
    }

    get ready() { return !!KIT.pieces; }

    setQuality(q) {
        if (this.r30All) {
            const on30 = q.name !== 'low' && q.name !== 'verylow', w = this.winPhoto || (on30 && this.ptd);
            if (on30 !== this.r30 || w !== this.windows) {
                this.r30 = on30; this.windows = w;
                this.clear(true);
                for (const u of this.units.values()) if (u.b) u.list = null;      // (worked out again with the new rules)
            }
        }
        const k = KIT_Q[q.name] || KIT_Q.low;
        // (Very low has detail 1 and the name 'low': off there, and when the frame floor has taken the detail away, 0)
        const on = this.ready && k.tris > 0 && (q.detail ?? 2) >= 2;
        this.q = k;
        if (slabCap(k, this.r30) > this.slab.cap) {
            // a bigger budget than the buffer holds: everything taken down, a new buffer, filled again over the next frames
            this.clear();
            this.filling = null;
            const old = this.slab.geo;
            this.slab = new Slab(slabCap(k, this.r30));
            this.mesh.geometry = this.slab.geo;
            old.dispose();
        }
        this.farR = this.farRadius(q);
        if (!on && this.on) this.clear(true);
        this.on = on;
        this.lastX = 1e9;
    }

    // ---------------------------------------------------------------- chunks
    attach(ch) {
        if (!this.ready) return;
        const list = [];
        const grid = new Map();
        const cell = (x, z) => ((Math.floor(z / 24) + 4096) << 13) + Math.floor(x / 24) + 4096;
        for (const b of ch.boxes) {
            if (b.h - b.bury < 2.5) continue;
            const u = mkUnit(b, b, ch, b.x, b.z, Math.hypot(b.w, b.d) / 2, [], false, false);
            list.push(u);
            this.units.set(b, u);
            if (b.id !== undefined) this.byId.set(b.id, u);
            // (boxes by the 24 m cells they cover, for the records that stand on them)
            for (let gz = Math.floor((b.z - b.d / 2) / 24); gz <= Math.floor((b.z + b.d / 2) / 24); gz++) {
                for (let gx = Math.floor((b.x - b.w / 2) / 24); gx <= Math.floor((b.x + b.w / 2) / 24); gx++) {
                    const k = ((gz + 4096) << 13) + gx + 4096;
                    let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(u);
                }
            }
        }
        for (const r of ch.kit || []) {
            // a generator's record goes with the building it stands on (a rooftop unit falls with its roof), or on its own
            let host = null;
            if (r.on !== false) {
                const a = grid.get(cell(r.x, r.z));
                if (a) for (const u of a) { const b = u.b; if (Math.abs(r.x - b.x) <= b.w / 2 + 0.6 && Math.abs(r.z - b.z) <= b.d / 2 + 0.6 && Math.abs(r.y - (b.y0 + b.h)) < 1.5) { host = u; break; } }
            }
            if (r.top && host) host.skipTop = true;
            if (r.always) {
                // (a landmark's top: drawn at every distance and quality, the detailed model)
                const u = mkUnit(r, null, ch, r.x, r.z, 30, [r], true, true);
                list.push(u); this.units.set(r, u); this.always.push(u);
                continue;
            }
            if (!host && r.group) {
                // records that go together (a stadium's girders, a pier's rails): one unit
                host = this.units.get(r.group);
                if (!host) { host = mkUnit(r.group, null, ch, r.group.x, r.group.z, r.group.rad || 20, [], false, false); list.push(host); this.units.set(r.group, host); }
            }
            if (host) host.recs.push(r);
            else {
                const u = mkUnit(r, null, ch, r.x, r.z, r.rad || 6, [r], false, false);
                list.push(u);
                this.units.set(r, u);
            }
        }
        // the chunk's garden pools: one unit, drawn as far out as the old pools field drew them, at every quality
        if (ch.pools && ch.pools.length) {
            const recs = ch.pools.map((b) => ({ p: P.poolWater, x: b.x, y: b.y, z: b.z, yaw: 0, sx: b.round ? b.w * 0.9 : b.w, sy: 1, sz: b.round ? b.d * 0.9 : b.d, tint: null, w: 0, near: false }));
            const u = mkUnit(ch.pools, null, ch, ch.cx, ch.cz, ch.rad, recs, true, false);
            list.push(u);
            this.units.set(ch.pools, u);
        }
        this.byChunk.set(ch.key, list);
        this.lastX = 1e9;
    }

    detach(ch) {
        const list = this.byChunk.get(ch.key);
        if (!list) return;
        for (const u of list) {
            this.unbake(u);
            this.units.delete(u.key);
            if (u.always) this.always = this.always.filter((a) => a !== u);
            if (u.b && u.b.id !== undefined && this.byId.get(u.b.id) === u) this.byId.delete(u.b.id);
        }
        this.byChunk.delete(ch.key);
        this.queue = this.queue.filter((u) => this.units.has(u.key));
    }

    // A building box was damaged: its pieces are worked out again from what stands (or taken away).
    invalidate(b) {
        const u = this.units.get(b) || (typeof b === 'number' ? this.byId.get(b) : null);
        if (!u) return;
        u.list = null; u.dead = false;
        if (u.lod >= 0) this.unbake(u);
        this.lastX = 1e9;
    }

    // Everything taken down (near: only the building pieces; the far units, the pools, stay at every quality).
    clear(near = false) {
        for (const u of this.units.values()) if (!near || !u.far) this.unbake(u);
        this.queue.length = 0;
    }

    // ---------------------------------------------------------------- every frame
    update(cx, cz) {
        if (!this.ready) return;
        const t0 = performance.now();
        const dx = cx - this.lastX, dz = cz - this.lastZ;
        if (dx * dx + dz * dz > 36 || ++this.wait > 30) { this.plan(cx, cz); const tp = performance.now() - t0; if (tp > this.perf.planMax) this.perf.planMax = tp; }
        let n = 0;
        const end = t0 + STEP_MS;
        while (performance.now() < end) {
            if (this.filling) { if (!this.fill(end)) break; n++; continue; }
            if (!this.queue.length) break;
            const u = this.queue.shift();
            if (!this.units.has(u.key) || u.want === u.lod) continue;
            if (u.want >= 0) this.bake(u, u.want); else this.unbake(u);
        }
        if (!this.filling && performance.now() < end) this.compact(end);
        // the mesh's bounds: round the camera while anything near is drawn (it is in view then anyway); with only the
        // landmarks' tops in it (Very low, open country), round those, so that it is not drawn when they are out of view
        const bs = this.mesh.boundingSphere;
        let near = false;
        for (const u of this.units.values()) if (u.range && !u.always) { near = true; break; }
        if (near || !this.always.length) { bs.center.set(cx, 30, cz); bs.radius = Math.max(this.on ? (this.R1 || this.q.r1) : 0, this.farR) + 140; }
        else {
            let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
            for (const u of this.always) { x0 = Math.min(x0, u.x); x1 = Math.max(x1, u.x); z0 = Math.min(z0, u.z); z1 = Math.max(z1, u.z); }
            bs.center.set((x0 + x1) / 2, 200, (z0 + z1) / 2); bs.radius = Math.hypot(x1 - x0, z1 - z0) / 2 + 120;
        }
        const ms = performance.now() - t0;
        this.perf.ms = ms; this.perf.max = Math.max(this.perf.max * 0.98, ms);
        return n;
    }

    // Which level each unit near the camera wants, nearest first, until the budget is spent.
    plan(cx, cz) {
        this.lastX = cx; this.lastZ = cz; this.wait = 0;
        const t0 = performance.now();
        let late = false;
        // (round 9) the rings by the size the pieces have on the screen and the frame floor (world/lod.js)
        // (round 23: the two lists are kept from plan to plan, and sorted with a comparison that answers -1, 0 or 1: a difference of
        // two distances is a fresh number object each time the sort asks, thousands of times a plan)
        const q = this.q, S = lodK() * LOD.veg, R0 = q.r0 * S, R1 = q.r1 * S, near = this._near || (this._near = []), change = this._change2 === this.queue ? (this._change2 = []) : (this._change2 || (this._change2 = []));
        near.length = 0; change.length = 0;
        this.R1 = R1;
        const w1 = Math.max(6, R1 * FADE), wn = Math.max(6, R1 * NEAR_ONLY * FADE);
        KIT_BAND.value.set(R1 - w1, R1, R1 * NEAR_ONLY - wn, R1 * NEAR_ONLY);
        for (const list of this.byChunk.values()) {
            for (const u of list) {
                const d = Math.max(0, Math.hypot(u.x - cx, u.z - cz) - u.r);
                u.lastD = d;
                if (u.far) {
                    // (the pools: the simple level, out to their own distance, whatever the budget; a landmark's top: always, detailed)
                    if (!u.list) { if (performance.now() - t0 > PLAN_MS) { late = true; continue; } this.place(u); }
                    u.want = u.always ? 0 : d <= this.farR ? 1 : -1;
                    if (u.want !== u.lod) change.push(u);
                    continue;
                }
                if (!this.on || d > R1 || u.dead) { u.want = -1; if (u.lod >= 0) change.push(u); } else near.push(u);
            }
        }
        near.sort(byLastD);
        // (round 30, Light and Full: the budget a quarter bigger, and a quarter of it kept for the simple far level, so the round-30
        // detail of the nearest buildings cannot take the cornices, copings and roof plant away from the rest of the street)
        let budget = this.r30 && q.tris >= KIT_Q.high.tris ? Math.round(q.tris * 1.25) : q.tris;      // (the quarter more at High and Ultra only)
        const keep = this.r30 ? budget * 0.25 : 0;
        for (const u of near) {
            // (a big tower's placements take a few milliseconds to work out: what is left waits for the next frame)
            if (!u.list) { if (performance.now() - t0 > PLAN_MS) { late = true; break; } this.place(u); }
            if (u.dead || !u.list.length) { u.want = -1; continue; }
            // 0 detailed, 1 simple, 2 simple without the small pieces (a unit at an edge keeps its level a little longer)
            let lod = u.lastD <= R0 || (u.lod === 0 && u.lastD < R0 + 4) ? 0 : u.lastD <= R1 * NEAR_ONLY || (u.lod === 1 && u.lastD < R1 * NEAR_ONLY + 6) ? 1 : 2;
            let c = lod === 0 ? u.c0 : lod === 1 ? u.c1 : u.c2;
            if (keep > 0 && lod < 2 && budget - c < keep) { lod = 2; c = u.c2; }
            if (c > budget && lod === 0) { lod = 1; c = u.c1; }
            if (c > budget && lod === 1) { lod = 2; c = u.c2; }
            if (c > budget) lod = -1; else budget -= c;
            u.want = lod;
            if (u.want !== u.lod) change.push(u);
        }
        // the nearest first
        change.sort(byLastD);
        if (this.queue !== change) { const old = this.queue; this.queue = change; this._change2 = old; }
        if (late) { this.lastX = 1e9; }        // (planned again next frame)
    }

    // The placements of a unit (worked out once; again after damage).
    place(u) {
        const tq = performance.now();
        this._place(u);
        const d = performance.now() - tq;
        if (d > this.perf.placeMax) this.perf.placeMax = d;
    }
    _place(u) {
        const list = [];
        if (u.b) {
            let height = null;
            if (this.stateOf) {
                const s = this.stateOf(u.b);
                if (s && s.ruin) { u.dead = true; u.list = []; u.c0 = u.c1 = u.c2 = 0; return; }
                if (s && s.height != null) height = s.height;
            }
            buildingKit(u.b, this.frontOf(u.b), this.styles, this.r30 ? { windows: this.windows, skipTop: !!u.skipTop, height, r30: true, city: this.cityId } : { windows: this.windows, skipTop: !!u.skipTop, height }, list);
            if (height != null && height < u.b.h - u.b.bury - 0.01) { u.list = list; u.dropRecs = true; } else u.dropRecs = false;
        }
        // (round 23: the records as placements of the one shape the building's own have, world/kit/rules.js put(): records of the
        // map come in several (lots.js, landmarks.js), and writePieces() read their numbers as new objects every time)
        if (!u.dropRecs) for (const r of u.recs) list.push({ p: r.p, x: r.x, y: r.y, z: r.z, yaw: r.yaw || 0, sx: r.sx ?? 1, sy: r.sy ?? 1, sz: r.sz ?? 1, tint: r.tint || null, w: r.w || 0, near: !!r.near });
        u.list = list;
        const tris = KIT.tris;
        u.y0lim = u.b ? u.b.y0 + u.b.bury + L0_H : 1e9;
        let c0 = 0, c1 = 0, c2 = 0;
        for (const o of list) { const t = tris[o.p]; if (!t) continue; c0 += t[o.y <= u.y0lim ? 0 : 1]; c1 += t[1]; if (!o.near) c2 += t[1]; }
        u.c0 = c0; u.c1 = c1; u.c2 = c2;
    }

    // Starts copying a unit's pieces at a level into a new range; fill() goes on with it, a few pieces at a time, over as
    // many frames as it takes (the old range, if any, stays on screen until the new one is whole).
    bake(u, lod) {
        const list = u.list;
        const pieces = KIT.pieces;
        const far = lod === 2, gi = lod === 0 ? 0 : 1;
        let n = 0;
        const lim = u.y0lim ?? 1e9;
        for (const o of list) {
            const pc = pieces[o.p];
            if (!pc) continue;
            if (far && o.near) continue;
            n += pc[gi === 0 && o.y > lim ? 1 : gi].n;
        }
        if (!n) { this.unbake(u); u.lod = lod; return; }
        const s = this.slab.alloc(n);
        if (s < 0) { u.want = -1; this.unbake(u); return; }      // full (the budget keeps this from happening)
        this.filling = { u, lod, gi, far, lim, s, n, i: 0, v: s };
        this.slab.top = Math.max(this.slab.top, s + n);
        this.slab.geo.setDrawRange(0, this.slab.top);
    }

    // Goes on copying the unit being filled until the time is up; true when it is done.
    fill(end) {
        const F = this.filling, u = F.u;
        if (!this.units.has(u.key) || u.want !== F.lod || !u.list) {
            // (the unit went or wants something else: the half-made range is given back)
            this.slab.release(F.s, F.n);
            this.filling = null;
            return true;
        }
        const r = writePieces(u.list, F.gi, F.far, this.slab.pos.array, this.slab.nrm.array, this.slab.col.array, this.slab.mat.array, F.v, 127, 65535, 255, F.lim, F.i, end, true);
        this.slab.mark(F.v, r.v - F.v);
        F.v = r.v; F.i = r.i;
        if (F.i < u.list.length) return false;
        this.filling = null;
        // the new range replaces the old one
        if (u.range) this.slab.release(u.range[0], u.range[1]);
        const had = u.lod >= 0;
        u.range = [F.s, F.n];
        u.lod = F.lod;
        this.slab.geo.setDrawRange(0, this.slab.top);
        // the boxes these pieces stand in for, out of their fields while they are there
        if (!had) this.hideFor(u, true);
        this.perf.baked++;
        return true;
    }

    // Closes the gaps the ranges given back leave (the buffer is drawn to its last range in use, gaps included): the
    // range just after the first gap slides down into it, a range at a time, as long as the frame's time lasts.
    compact(end) {
        const S = this.slab;
        let byStart = null;
        while (S.top - S.used > Math.max(1500, S.used * 0.04) && performance.now() < end) {
            const hole = S.free[0];
            if (!hole || hole[0] >= S.top) return;
            if (!byStart) { byStart = new Map(); for (const u of this.units.values()) if (u.range) byStart.set(u.range[0], u); }
            const u = byStart.get(hole[0] + hole[1]);
            if (!u) return;
            const [s0, n] = u.range, h0 = hole[0], hn = hole[1];
            for (const [a, k] of [[S.pos, 3], [S.nrm, 3], [S.col, 3], [S.mat, 4]]) a.array.copyWithin(h0 * k, s0 * k, (s0 + n) * k);
            S.mark(h0, n);
            byStart.delete(s0); u.range = [h0, n]; byStart.set(h0, u);
            // the gap is now after it
            S.free.shift(); S.used += hn;
            S.release(h0 + n, hn);
            S.geo.setDrawRange(0, S.top);
        }
    }

    unbake(u) {
        if (this.filling && this.filling.u === u) { this.slab.release(this.filling.s, this.filling.n); this.filling = null; }
        if (u.range) {
            this.slab.release(u.range[0], u.range[1]);
            this.slab.geo.setDrawRange(0, this.slab.top);
            u.range = null;
        }
        if (u.lod >= 0) this.hideFor(u, false);
        u.lod = -1;
    }

    hideFor(u, hide) {
        const F = this.city.F;
        for (const r of (u.dropRecs ? [] : u.recs)) {
            if (!KIT.pieces[r.p]) continue;     // (a piece the build has no model for, kit2.glb left out: its boxes stay)
            if (r.hide) for (const it of r.hide) hide ? F.plain.drop(it) : F.plain.undrop(it);
            if (r.hideG) for (const it of r.hideG) hide ? F.gables.drop(it) : F.gables.undrop(it);
            if (r.hideC) for (const it of r.hideC) hide ? F.cyl.drop(it) : F.cyl.undrop(it);
        }
    }

    // what is drawn: pieces, triangles, buildings with pieces, vertices in use and the buffer's size
    stats() {
        let units = 0, pieces = 0, l0 = 0;
        for (const u of this.units.values()) if (u.lod >= 0) { units++; pieces += u.list ? u.list.length : 0; if (u.lod === 0) l0++; }
        return { on: this.on, units, l0, pieces, tris: Math.round(this.slab.top / 3), used: Math.round(this.slab.used / 3), cap: Math.round(this.slab.cap / 3), queue: this.queue.length, ms: +this.perf.ms.toFixed(2), maxMs: +this.perf.max.toFixed(2), planMax: +this.perf.planMax.toFixed(2), placeMax: +this.perf.placeMax.toFixed(2) };
    }
}

// Copies the pieces of a list of placements, placed, into the arrays from vertex v (gi: the level of detail; skipNear: leave
// out the pieces marked near). Normals, colours and material numbers are scaled by ns, cs, ms (the integer formats).
// tagNear (round 9): aMat.x = 1 on the pieces marked near (the kit's fade, kitMaterial); 0 otherwise, as before
// (round 23) every unit of the kit has one shape, all its fields made at once: units of five shapes made plan() and its sort
// read their distance from an object of a kind the engine could not tell in advance, a new number object each read
function mkUnit(key, b, ch, x, z, r, recs, far, always) {
    return { key, b, ch, x, z, r, recs, list: null, lod: -1, want: -1, range: null, n: 0, dead: false, far, always, lastD: 0.5, c0: 0, c1: 0, c2: 0, y0lim: 0.5, dropRecs: false, skipTop: false };
}
const byLastD = (a, b) => (a.lastD < b.lastD ? -1 : a.lastD > b.lastD ? 1 : 0);

export function writePieces(list, gi, skipNear, pa, na, ca, ma, v, ns, cs, ms, lim = 1e9, from = 0, end = Infinity, tagNear = false) {
    const pieces = KIT.pieces;
    const rnd = ns > 1;      // (round 23: no function in a variable: a number passed to one that is not inlined is a new object)
    let i = from;
    for (; i < list.length; i++) {
        if ((i & 7) === 7 && end !== Infinity && performance.now() > end) break;
        const o = list[i];
        const pc = pieces[o.p];
        if (!pc) continue;
        if (skipNear && o.near) continue;
        const g = pc[gi === 0 && o.y > lim ? 1 : gi];
        const cy = _cos(o.yaw), sy = _sin(o.yaw);
        const sx = o.sx, syy = o.sy, sz = o.sz, mitre = o.w > 0 && MITRE.has(o.p), W2 = o.w / 2;
        const t = o.tint, tr = t ? t[0] : 1, tg = t ? t[1] : 1, tb = t ? t[2] : 1;
        const ix = 1 / sx, iy = 1 / syy, iz = 1 / sz;
        const tag = tagNear && o.near ? ms : 0;
        const gp = g.pos, gn = g.nrm, gc = g.col, gm = g.mat;
        for (let k = 0; k < g.n; k++) {
            const k3 = k * 3, k4 = k * 4;
            let lx = gp[k3];
            const ly = gp[k3 + 1] * syy, lz = gp[k3 + 2] * sz;
            if (mitre) lx = (lx < 0 ? -1 : 1) * Math.max(0.01, W2 + gp[k3 + 2]);
            else lx *= sx;
            // turned about y: +z of the piece to the face's normal
            pa[v * 3] = o.x + lx * cy + lz * sy;
            pa[v * 3 + 1] = o.y + ly;
            pa[v * 3 + 2] = o.z - lx * sy + lz * cy;
            let nx = gn[k3] * ix, ny = gn[k3 + 1] * iy, nz = gn[k3 + 2] * iz;
            const l = ns / (Math.hypot(nx, ny, nz) || 1);
            nx *= l; ny *= l; nz *= l;
            const ex = nx * cy + nz * sy, ez = -nx * sy + nz * cy;
            na[v * 3] = rnd ? Math.round(ex) : ex;
            na[v * 3 + 1] = rnd ? Math.round(ny) : ny;
            na[v * 3 + 2] = rnd ? Math.round(ez) : ez;
            const m = gm[k4 + 3];
            ca[v * 3] = Math.min(cs, gc[k3] * (1 + (tr - 1) * m) * cs);
            ca[v * 3 + 1] = Math.min(cs, gc[k3 + 1] * (1 + (tg - 1) * m) * cs);
            ca[v * 3 + 2] = Math.min(cs, gc[k3 + 2] * (1 + (tb - 1) * m) * cs);
            ma[v * 4] = tag;
            ma[v * 4 + 1] = gm[k4] * ms;
            ma[v * 4 + 2] = gm[k4 + 1] * ms;
            ma[v * 4 + 3] = gm[k4 + 2] * ms;
            v++;
        }
    }
    return { v, i };
}

// One geometry of a list of placements (float attributes, as core/geom.js merge() makes them): the landmarks' own meshes.
export function kitGeometry(list, gi = 0) {
    if (!KIT.pieces) return null;
    let n = 0;
    for (const o of list) { const pc = KIT.pieces[o.p]; if (pc) n += pc[gi].n; }
    if (!n) return null;
    const pa = new Float32Array(n * 3), na = new Float32Array(n * 3), ca = new Float32Array(n * 3), ma = new Float32Array(n * 4);
    writePieces(list, gi, false, pa, na, ca, ma, 0, 1, 1, 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pa, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(na, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    geo.setAttribute('aMat', new THREE.BufferAttribute(ma, 4));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    geo.computeBoundingSphere();
    return geo;
}

export { P };
