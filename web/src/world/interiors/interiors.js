// Buildings you can walk into. Every building of the city is a box in one instanced
// mesh; the few the player is near (and the ones that have been damaged) are "open":
// their box is taken out of that mesh and drawn from shell.js with real doors, windows,
// floors and stairs, their one solid collider is replaced by walls with doorways, and
// the storeys round the player are furnished (floorplan.js, props.js) and peopled.
// When the player has gone, all of it is taken away again and the box comes back, so
// what an open building costs is paid only where the player is.
//
// For other systems:
//   game.interiors.current()            the open building the player is inside, or null:
//                                       { id, building, storey, use, kind (= use), tills, safes, cash, people }
//   game.interiors.tillsNear(x, z, r)   [{ x, y, z, cash, empty, take() }]   take() returns the money
//   game.interiors.safesNear(x, z, r)   [{ x, y, z, cash, empty, locked, hard, open(), take() }]
//                                       take() on a locked safe opens it (whoever calls it has
//                                       done the cracking: the crime system's timed action)
//   (cash: the money lying on the tables of a bank's strongroom, the same objects as safes)
//   game.interiors.buildingAt(x, z)     the building's id under a point, or -1
//   game.interiors.info(id)             { id, x, z, w, d, storeys, top, cls, use, special, doors: [{ x, z, nx, nz }] }
//   game.interiors.doorsOf(id)          the doors of an open building (outer doors first, then the
//                                       furnished storeys' inner ones): [{ index, kind, interior, storey,
//                                       x, z, open (0 shut .. 1 wide open), locked, broken,
//                                       set({ open, locked, broken }), kick(force) }]
//   game.interiors.kick(x, y, z, yaw)   a kick at what is in front: a door flies open (a locked one
//                                       gives one time in three), a shop window shatters
//   game.interiors.portals = false      draws every room of a furnished storey (true: only the
//                                       rooms seen from where the camera is, through open doorways)
//   game.interiors.handlers[kind]       { label(item, open), use(item, open) } for a kind of thing to use
//   game.interiors.onFurnish            array of (open, storey, plan) => {} called when a storey is furnished
//   game.interiors.onClear              array of (open, storey) => {} called when it is cleared again

import { MINI } from '../../core/edition.js';
import * as THREE from 'three';
import { bakeShell } from '../bakelight.js';
import { Registry, idAt } from './registry.js';
import { layoutOf, slabGrid } from './damage.js';
import { buildPartShell, buildStoreyStructure, buildExtras, GeoBuf, stoopLen } from './shell.js';
import { planStorey, planSteps, usageOf, liftSpot } from './floorplan.js';
import { PropPools, PROPS } from './props.js';
import { interiorMaterial, glassMaterial, AMB, surfaceLayer } from './material.js';
import { WALL_T, FACE_N, FACE_T, facePoint, useShaderStyles } from './layout.js';
import { makeInstanced } from '../nearfield.js';
import { box as gbox, merge } from '../../core/geom.js';

const TIERS = {
    verylow: { radius: 9, keep: 16, max: 1, density: 0.3, people: 1, storeys: 1, props: 60 },      // (Very low: core/settings.js)
    low: { radius: 15, keep: 26, max: 2, density: 0.45, people: 3, storeys: 2, props: 110 },
    medium: { radius: 22, keep: 34, max: 3, density: 0.7, people: 6, storeys: 3, props: 160 },
    high: { radius: 30, keep: 44, max: 4, density: 1, people: 10, storeys: 3, props: 220 },
    ultra: { radius: 40, keep: 56, max: 6, density: 1, people: 14, storeys: 3, props: 300 },
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
const pt = {};
const DOORS = 240;
const fr = (v) => v - Math.floor(v);

// What the people of the going-out places are busy with (floorplan.js gives them a `doing`).
const every = (p, dt, secs) => { p.dt = (p.dt || secs * 0.5) - dt; if (p.dt > 0) return false; p.dt = secs; return true; };
const DOING = {
    drink(p, act, dt) { act.anim.play('sit', { recline: 0.1, knee: 1.45, spread: 0.1 }); if (every(p, dt, 5)) act.anim.playUpperBody('give', 1); },
    run(p, act, dt) { p.ph = (p.ph || 0) + dt * 9; act.anim.play('gait', { phase: p.ph, run: 0.8, speed: 3, fear: false }, 0.2); },
    lift(p, act, dt) { act.anim.play('down', { k: 1, spin: 0 }, 0.01); if (every(p, dt, 1.6)) act.anim.playUpperBody('push', 1); },
    punch(p, act, dt, habit) { act.anim.play('stand', {}, 0.3); if (every(p, dt, 0.7 + habit * 0.3)) act.anim.playUpperBody('jab', 1); },
    bowl(p, act, dt) { act.anim.play('stand', {}, 0.3); if (every(p, dt, 6)) act.anim.playUpperBody('throw', 1); },
    play(p, act) { act.anim.play('stand', {}, 0.3); act.anim.playUpperBody('text', 1); },
    dj(p, act, dt) { act.anim.play('stand', {}, 0.3); if (every(p, dt, 3)) act.anim.playUpperBody('wave', 1); },
};

// (cull: the doorway walk's stack: room, cone from, cone to, depth)
const CR = new Int32Array(1024), CLO = new Float64Array(1024), CHI = new Float64Array(1024), CD = new Int32Array(1024);
export class Interiors {
    // (round 16) the facade the buildings are drawn with now: the plain one at Low and Very low (world/facadeplain.js)
    get facadeMat() { const c = this.cityRef; return c && c.buildings ? c.buildings.material : c && c.facadeMat; }
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.scene = game.scene;
        const city = this.world.city;
        this.field = city.buildingField;
        this.cityRef = city;
        useShaderStyles(city.facadeMat && city.facadeMat.userData.styleTable);
        this.reg = new Registry(this.world);
        this.boxState = new Map();
        this.watchField();
        this.tier = TIERS[game.quality.name] || TIERS.high;
        this.open = new Map();            // id -> open building
        this.list = [];                   // the same, as an array (the ground query walks it)
        this.timer = 0;
        this.matStruct = interiorMaterial(false);
        this.matProp = interiorMaterial(true);
        this.matGlass = glassMaterial();
        this.props = new PropPools(this.scene, this.matProp, TIERS.ultra.props);
        this.propsDirty = false;
        this.handlers = {};
        this.onFurnish = [];
        this.onClear = [];
        this.inside = null;               // { o, s } while the player is in an open building
        this.jobs = [];                   // buildings being drawn again, a step at a time
        this.trash = [];                  // meshes out of the scene whose buffers are still to be given back
        this.mem = { made: 0, freed: 0 };  // geometries made for open buildings, and given back (the furniture's are counted by this.props)
        this.budget = 3;                  // milliseconds a frame for that
        this.perf = { last: 0, max: 0, step: 0, stepName: '', steps: {} };  // what this system's own update took (ms): the last frame, the longest; the longest single step of drawing a building; by kind of step: how many, the longest, how many over 4 ms
        this.portals = true;              // only the rooms that can be seen are drawn
        this.idleT = 0;
        this.spaceKey = '';
        this.lampPos = new THREE.Vector3();
        this.reg.onRemove.push((id) => { const o = this.open.get(id); if (o) this.close(o); });
        // door leaves of every open building in one mesh
        const leaf = merge([
            gbox(1, 1, 1, 0xffffff, 0.5, 0.5, 0, [1, 0.6, 0, 0]),
        ]);
        leaf.deleteAttribute('uv');
        this.doorMesh = makeInstanced(leaf, this.matProp, DOORS, true, [{ name: 'aLamp', size: 1 }]);
        this.doorMesh.frustumCulled = false;
        this.doorMesh.name = 'interior:doors';
        this.scene.add(this.doorMesh);
        this.doorsDirty = true;
        this.actors = 0;
        // the ground inside an open building is its floors
        this.world.interiors = this;
        // a car through a wall that gives way
        const onProp = game.onProp.bind(game);
        game.onProp = (col, speed, car) => {
            if (col.bld !== undefined) { if (game.destruction) game.destruction.vehicleBreak(col, speed, car); return; }
            if (col.explosive) { if (game.destruction) game.destruction.explodeCollider(col, car === game.vehicle); return; }
            if (col.furniture) { if (game.destruction) game.destruction.smash(col, car); return; }
            onProp(col, speed, car);
        };
    }

    setQuality(name) { this.tier = TIERS[name] || TIERS.high; }

    // ------------------------------------------------------------------ queries
    buildingAt(x, z) { return this.reg.at(x, z); }
    info(id) {
        const B = this.reg.get(id);
        if (!B) return null;
        const b = B.parts[0].b;
        return { id, x: b.x, z: b.z, w: b.w, d: b.d, ground: B.storeys[0].floor, storeys: B.storeys.length, top: B.top, cls: B.cls, use: usageOf(B, 0), special: B.special, flatRoof: B.flatRoof, doors: B.doors.map((d) => ({ x: d.x, z: d.z, nx: d.nx, nz: d.nz, kind: d.kind })) };
    }
    storeyOf(B, y) {
        let s = 0;
        for (let i = 0; i < B.storeys.length; i++) if (B.storeys[i].floor <= y + 0.6) s = i;
        return s;
    }
    current() {
        const I = this.inside;
        if (!I) return null;
        const o = I.o, F = o.floors.get(I.s);
        const use = usageOf(o.B, I.s);
        return { id: o.id, building: o.B, storey: I.s, use, kind: use, tills: F ? F.tills : [], safes: F ? F.safes : [], cash: F ? F.cash : [], people: F ? F.people : [] };
    }
    tillsNear(x, z, r = 30) { return this.thingsNear('tills', x, z, r); }
    safesNear(x, z, r = 30) { return this.thingsNear('safes', x, z, r); }
    thingsNear(kind, x, z, r) {
        const out = [];
        for (const o of this.list) for (const F of o.floors.values()) for (const list of kind === 'safes' ? [F.safes, F.cash] : [F[kind]]) for (const t of list) if ((t.x - x) ** 2 + (t.z - z) ** 2 < r * r) out.push(t);
        return out;
    }

    // ------------------------------------------------------------------ the ground
    // Called by World.groundAt: h is the land's height; returns what something at height y stands on.
    groundAt(x, z, y, h) {
        const list = this.list;
        for (let n = 0; n < list.length; n++) {
            const o = list[n];
            if (x < o.gx0 || x > o.gx1 || z < o.gz0 || z > o.gz1) continue;
            const B = o.B, D = o.D;
            if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) {
                // the steps outside a door
                const sp = o.stoops;
                for (let k = 0; k < sp.length; k++) {      // (round 20: by index, no iterator made a call)
                    const d = sp[k];
                    const lx = (x - d.x) * d.nx + (z - d.z) * d.nz, lt = (x - d.x) * d.tx + (z - d.z) * d.tz;
                    if (lx < 0 || lx > d.len + 0.2 || Math.abs(lt) > d.hw) continue;
                    const sy = B.storeys[0].floor - d.drop * Math.max(0, Math.min(1, (lx - 0.13) / d.len));
                    if (sy > h && sy <= y + 0.9) h = sy;
                }
                continue;
            }
            if (D && D.ruin) return Math.max(h, this.moundAt(B, x, z));
            const st = B.storeys, ns = D && D.cut >= 0 ? D.cut : st.length;
            let best = st[0].floor;
            for (let s = 1; s < ns; s++) {
                const f = st[s].floor;
                if (f > y + 0.3) break;
                const p = B.parts[st[s].part];
                if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
                if (this.slabAt(B, D, s - 1, x, z)) best = f;
            }
            // roofs: the top of every part, where nothing stands on it
            if (!(D && D.cut >= 0)) for (let k = 0; k < B.parts.length; k++) {
                const p = B.parts[k];
                if (!p.enter || p.top > y + 0.3 || p.top <= best) continue;
                if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
                if (this.slabAt(B, D, p.s0 + p.storeys.length - 1, x, z)) best = p.top;
            }
            const sa = this.reg.stairAt(B, x, z, y);
            if (sa > best && (!(D && D.cut >= 0) || sa <= st[Math.max(0, ns - 1)].floor + 0.05)) best = sa;
            return best;
        }
        return h;
    }

    // Is there floor over storey s at (x, z)? (not in the stair opening, not where a piece has fallen)
    slabAt(B, D, s, x, z) {
        const c = B.core;
        if (c && c.flights[s]) { const L = c.flights[s].lane; if (x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1) return false; }
        const slab = D ? D.slabs[s] : null;
        if (!slab) return true;
        const g = slabGrid(B, s);
        const i = Math.max(0, Math.min(g.gx - 1, Math.floor((x - g.x0) / g.cw))), j = Math.max(0, Math.min(g.gz - 1, Math.floor((z - g.z0) / g.cd)));
        return slab[j * g.gx + i] === 1;
    }

    // The heap a ruin leaves: highest in the middle.
    moundAt(B, x, z) {
        const ex = Math.min(x - B.x0, B.x1 - x), ez = Math.min(z - B.z0, B.z1 - z);
        const e = Math.max(0, Math.min(ex, ez));
        const hm = Math.min(4.5, 1.2 + (B.top - B.storeys[0].floor) * 0.09);
        return B.parts[0].g + hm * Math.min(1, e / Math.max(2, Math.min(B.x1 - B.x0, B.z1 - B.z0) * 0.3));
    }

    // ------------------------------------------------------------------ opening and closing
    // near: furnished, with working doors. Otherwise only the walls as they now are (a damaged building seen from afar).
    ensure(id, near) {
        let o = this.open.get(id);
        if (o) { if (near && !o.near) { o.near = true; this.schedule(o); } return o; }
        const B = this.reg.get(id);
        if (!B) return null;
        layoutOf(B);
        // (a chunk built again since the building was resolved has new colliders)
        B.parts.forEach((p, k) => { p.k = k; if (!p.col || p.col.removed) p.col = this.reg.colliderOf(p.b, p.g); });
        const D = this.game.destruction ? this.game.destruction.forOpen(id) : null;
        o = { id, B, D, near, shells: [], glass: [], struct: new Map(), floors: new Map(), extras: null, overlay: null, cols: [], coreCols: [], doorCols: [], real: new Set(), lamp: new Map(), rev: -2, stoops: [], shown: false, job: null, fresh: null };
        // the steps outside doors, and the box that holds building and steps
        o.gx0 = B.x0; o.gx1 = B.x1; o.gz0 = B.z0; o.gz1 = B.z1;
        for (const d of B.doors) {
            if (d.drop < 0.22 || d.kind === 'roller' || d.kind === 'slide') continue;
            const len = stoopLen(d), hw = (d.a1 - d.a0) / 2 + 0.25;
            o.stoops.push({ x: d.x, z: d.z, nx: d.nx, nz: d.nz, tx: d.tx, tz: d.tz, drop: d.drop, len, hw });
            o.gx0 = Math.min(o.gx0, d.x + d.nx * (len + 0.5) - hw); o.gx1 = Math.max(o.gx1, d.x + d.nx * (len + 0.5) + hw);
            o.gz0 = Math.min(o.gz0, d.z + d.nz * (len + 0.5) - hw); o.gz1 = Math.max(o.gz1, d.z + d.nz * (len + 0.5) + hw);
        }
        this.open.set(id, o);
        this.list.push(o);
        this.schedule(o);
        return o;
    }

    close(o) {
        // whatever was being made for it is thrown away
        if (o.job) { const i = this.jobs.indexOf(o); if (i >= 0) this.jobs.splice(i, 1); o.job = null; }
        if (o.fresh) {
            const f = o.fresh;
            for (const m of f.struct.values()) { this.scene.remove(m); m.userData.mat = true; this.trash.push(m); }
            for (const m of f.shells) if (m) this.trash.push(m);
            for (const m of f.glass) if (m) this.trash.push(m);
            if (f.extras) this.trash.push(f.extras);
            if (f.overlay) this.trash.push(f.overlay);
            o.fresh = null;
        }
        this.dropMeshes(o);
        for (const s of Array.from(o.floors.keys())) this.clearFloor(o, s);
        this.dropColliders(o);
        const D = o.D, dest = this.game.destruction;
        // what is left of it is what the city draws from now on
        if (D && (D.cut >= 0 || D.ruin)) dest.squash(o.B, D);
        else if (o.shown) for (const p of o.B.parts) this.showBox(p.b);
        for (let k = 0; k < o.B.parts.length; k++) { const p = o.B.parts[k]; if (p.col && !p.col.removed) p.col.alive = !(D && (D.ruin || D.left(o.B, k) <= 0)); }
        this.open.delete(o.id);
        this.list.splice(this.list.indexOf(o), 1);
        if (this.inside && this.inside.o === o) this.inside = null;
        // a building nobody damaged keeps nothing
        if (!D) o.B.lay = null;
        this.propsDirty = true; this.doorsDirty = true;
    }

    dropMeshes(o) {
        // out of the scene now; the buffers are given back a few a frame (see runJobs)
        const T = this.trash;
        for (const m of o.shells) if (m) { this.scene.remove(m); T.push(m); }
        for (const m of o.glass) if (m) { this.scene.remove(m); T.push(m); }
        for (const m of o.struct.values()) { this.scene.remove(m); m.userData.mat = true; T.push(m); }
        if (o.extras) { this.scene.remove(o.extras); T.push(o.extras); }
        if (o.overlay) { this.scene.remove(o.overlay); T.push(o.overlay); }
        o.shells = []; o.glass = []; o.struct.clear(); o.extras = null; o.overlay = null;
    }
    dropColliders(o) {
        const C = this.world.colliders;
        for (const c of o.cols) C.remove(c);
        for (const c of o.coreCols) C.remove(c);
        for (const c of o.doorCols) C.remove(c);
        o.cols = []; o.coreCols = []; o.doorCols = [];
    }

    // Which storeys are lived in right now.
    // (into: a set to fill instead of a new one: the every-frame check in work() keeps one)
    realFor(o, into = null) {
        const real = into || new Set();
        if (into) into.clear();
        if (!o.near) return real;
        const B = o.B, n = o.D && o.D.cut >= 0 ? o.D.cut : B.storeys.length;
        if (n <= 0) return real;
        const I = this.inside && this.inside.o === o ? this.inside.s : -1;
        const cap = this.tier.storeys;
        if (I < 0) { real.add(0); return real; }
        const sp = Math.min(n - 1, I);
        real.add(sp);
        if (sp + 1 < n && real.size < cap) real.add(sp + 1);
        if (sp - 1 >= 0 && real.size < cap) real.add(sp - 1);
        if (sp <= 1 && real.size <= cap) real.add(0);
        return real;
    }

    // ------------------------------------------------------------------ drawing, a little at a time
    // Nothing here is done in one go: a building is drawn again (after it was opened or
    // damaged, or the player changed storey) as a list of small steps, and every frame
    // runs steps only until its few milliseconds are used up. The new walls are swapped
    // in for the old ones in the last step, so nothing is ever seen half built.
    schedule(o) {
        if (o.job) { o.again = true; return; }
        o.job = this.steps(o);
        this.jobs.push(o);
    }
    // Give back the buffers of meshes that have left the scene.
    emptyTrash(n) {
        const T = this.trash;
        while (T.length && n-- > 0) { const m = T.pop(); m.geometry.dispose(); if (m.userData.mat) m.material.dispose(); if (m.isInstancedMesh) m.dispose(); this.mem.freed++; }
    }
    runJobs(ms) {
        const t0 = performance.now();
        this.emptyTrash(6);
        while (this.jobs.length) {
            const o = this.jobs[0];
            let r;
            const ts = performance.now();
            try { r = o.job.next(); } catch (e) { this.jobs.shift(); o.job = null; throw e; }
            const st = performance.now() - ts;
            const nm = String(r.value || 'swap');
            if (st > this.perf.step) { this.perf.step = st; this.perf.stepName = nm; }
            const ps = this.perf.steps[nm] || (this.perf.steps[nm] = { n: 0, max: 0, over4: 0 });
            ps.n++; if (st > ps.max) ps.max = st; if (st > 4) ps.over4++;
            if (r.done) {
                this.jobs.shift(); o.job = null;
                if (o.again && this.open.has(o.id)) { o.again = false; this.schedule(o); }
            }
            if (performance.now() - t0 > ms) break;
        }
    }
    // Finish now what is waiting for a building (the tests, and a save being restored).
    flush(o) { let n = 0; while (o && o.job && n++ < 4000) this.runJobs(1e9); this.emptyTrash(1e9); }
    rebuild(o) { this.schedule(o); }

    * steps(o) {
        const B = o.B, D = o.D = this.game.destruction ? this.game.destruction.forOpen(o.id) : null;
        const rev = D ? D.rev : -1;
        const real = this.realFor(o);
        const q = this.game.quality;
        const fresh = { struct: new Map(), shells: [], glass: [] };
        o.fresh = fresh;
        // the storeys that are lived in: rooms, furniture, people
        // (the plan is worked out in one step and put in place in the next: neither is long)
        for (const s of real) {
            if (o.floors.has(s)) continue;
            const gen = planSteps(B, s, this.tier.density);
            let r = gen.next();
            while (!r.done) { yield 'plan'; r = gen.next(); }
            this.furnish(o, s, r.value);
            yield 'furnish';
        }
        // the inside of every storey that can be seen into (added as they are made: the old walls still hide them)
        const n = D && D.cut >= 0 ? D.cut : B.storeys.length;
        for (let s = 0; s < n; s++) {
            const isReal = real.has(s);
            if (!isReal && !this.touched(B, D, s)) continue;
            const F = o.floors.get(s);
            const G = buildStoreyStructure(B, s, D, { real: isReal, far: !o.near, floorCol: F ? F.plan.floorCol : 0x7c7a76, wallCol: F ? F.plan.wallCol : undefined, floorLayer: surfaceLayer(F ? F.plan.floorKind : 'concrete', B.x * 0.37 + B.z * 0.71 + s), wallLayer: surfaceLayer('wall') });
            G.layer = surfaceLayer('wall');
            if (F && isReal) this.partitions(G, F, B, s);
            G.layer = 0;
            if (D) this.game.destruction.dress(G, B, D, s);
            const mesh = new THREE.Mesh(G.geometry(), interiorMaterial(false));
            mesh.name = 'interior:storey';
            mesh.userData.s = s;
            const old = o.struct.get(s);
            if (old) mesh.material.userData.uLamp.value = old.material.userData.uLamp.value;
            this.scene.add(mesh);
            this.mem.made++;
            fresh.struct.set(s, mesh);
            yield 'storey';
        }
        // outer walls and glass, part by part
        for (let k = 0; k < B.parts.length; k++) {
            const p = B.parts[k], b = p.b;
            const built = buildPartShell(B, k, D, real, !o.near);
            if (!built) { fresh.shells.push(null); fresh.glass.push(null); continue; }
            const geo = built.geo;
            const industrial = p.geom.type === 2 || p.geom.type === 3 || p.geom.type === 4;
            geo.setAttribute('aBox', new THREE.InstancedBufferAttribute(new Float32Array([b.style, b.seed, (b.flags & 1) | (industrial ? 2 : 0), b.bury]), 4));
            geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array([b.tint * (D && D.scorch ? 1 - 0.55 * D.scorch : 1)]), 1));
            bakeShell(geo, b);      // (round 12: the baked light of world/bakelight.js, as the building had in the field)
            const mesh = new THREE.InstancedMesh(geo, this.facadeMat, 1);
            mesh.setMatrixAt(0, _m.compose(_p.set(b.x, b.y0, b.z), b.rot ? _q.setFromAxisAngle(_up, b.rot) : _q.identity(), _s.set(b.w, b.h, b.d)));
            mesh.castShadow = q.shadows; mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            mesh.name = 'interior:shell';
            fresh.shells.push(mesh);
            this.mem.made++;
            let g = null;
            if (built.glass) { g = new THREE.Mesh(built.glass, this.matGlass); g.renderOrder = 3; g.name = 'interior:glass'; this.mem.made++; }
            fresh.glass.push(g);
            yield 'shell';
        }
        {
            const G = new GeoBuf();
            if (o.near) buildExtras(B, D, G);
            if (D && (D.ruin || D.cut >= 0)) this.game.destruction.rubble(G, B, D);
            fresh.extras = G.count ? new THREE.Mesh(G.geometry(), this.matStruct) : null;
            if (fresh.extras) { fresh.extras.name = 'interior:extras'; this.mem.made++; }
            fresh.overlay = D ? this.game.destruction.overlay(B, D) : null;
            if (fresh.overlay) this.mem.made++;
            yield 'extras';
        }
        // the swap: old out, new in (one step, so no frame shows half of each)
        this.dropMeshes(o);
        o.shells = fresh.shells; o.glass = fresh.glass; o.struct = fresh.struct; o.extras = fresh.extras; o.overlay = fresh.overlay;
        o.fresh = null;
        for (const m of o.shells) if (m) this.scene.add(m);
        for (const m of o.glass) if (m) this.scene.add(m);
        if (o.extras) this.scene.add(o.extras);
        if (o.overlay) this.scene.add(o.overlay);
        if (!o.shown) {
            // the box leaves the city's mesh and its solid collider is switched off
            o.shown = true;
            for (const p of B.parts) { this.hideBox(p.b); if (p.col) p.col.alive = false; }
        }
        for (const s of Array.from(o.floors.keys())) if (!real.has(s)) this.clearFloor(o, s);
        o.real = real;
        o.rev = rev;
        this.propsDirty = true; this.doorsDirty = true;
        if (o.cols.length) { yield 'swap'; }       // (a building just opened gets its walls at once: its solid box is gone)
        this.colliders(o);
    }

    // One box of the city's instanced mesh taken out, put back, or drawn lower (a building
    // whose upper storeys have fallen): the one place that knows how the city draws its
    // boxes. The city's field holds the boxes of the chunks on screen, and a chunk that is
    // built again brings new records for the same boxes: so what is wanted of a box is
    // kept by where it stands (boxState) and given to every record of it that the field
    // holds now and to those of chunks that join it later (field.add is wrapped, see
    // watchField; a live chunk's solid collider is switched off again there too).
    isHidden(b) { const st = b && this.boxState.get(idAt(b.x, b.z) + ':' + Math.round(b.y0 * 4)); return !!(st && st.hide); }
    hideBox(b) { this.boxWant(b, { hide: true }); }
    showBox(b) { this.boxWant(b, null); }
    boxHeight(b, h) { this.boxWant(b, h >= b.h - 0.01 ? null : { hide: false, h }); }
    boxWant(b, st) {
        if (!b || !this.field) return;
        const k = idAt(b.x, b.z) + ':' + Math.round(b.y0 * 4);
        if (st) this.boxState.set(k, st); else this.boxState.delete(k);
        for (const d of this.field.chunks.values()) {
            if ((d.cx - b.x) ** 2 + (d.cz - b.z) ** 2 > (d.rad + 30) ** 2) continue;
            const it = d.items;
            for (let i = 0; i < it.length; i++) if (Math.abs(it[i].x - b.x) < 0.01 && Math.abs(it[i].z - b.z) < 0.01 && Math.abs(it[i].y0 - b.y0) < 0.13) this.applyBox(d, i, st);
        }
        this.field.dirty = true; this.field.wait = 99;
    }
    applyBox(d, i, st) {
        const b = d.items[i];
        b._hid = st && st.hide ? 1 : 0;
        if (d.mats) d.mats[i * 16 + 5] = st && st.h !== undefined ? st.h : b.h;      // (the box's height is its y scale)
    }
    watchField() {
        const f = this.field;
        if (!f || f._watched) return;
        f._watched = true;
        const add = f.add.bind(f);
        f.add = (key, data) => {
            add(key, data);
            if (!this.boxState.size || !data.items) return;
            for (let i = 0; i < data.items.length; i++) { const b = data.items[i], st = this.boxState.get(idAt(b.x, b.z) + ':' + Math.round(b.y0 * 4)); if (st) this.applyBox(data, i, st); }
        };
        const L = this.world.city && this.world.city.listeners;
        if (L) L.push({
            add: (ch) => {
                if (!this.boxState.size || !ch.boxes) return;
                for (const b of ch.boxes) { const st = this.boxState.get(idAt(b.x, b.z) + ':' + Math.round(b.y0 * 4)); if (st && st.hide) { const c = this.reg.colliderOf(b, b.y0 + b.bury); if (c) c.alive = false; } }
            },
            remove() {},
        });
    }

    // Has storey s an opening that shows its inside (broken glass, a fallen section, the storey above gone)?
    touched(B, D, s) {
        if (!D) return false;
        if (D.cut >= 0 && s === D.cut - 1) return true;
        const st = B.storeys[s], L = B.lay.parts[st.part];
        for (let f = 0; f < 4; f++) {
            const row = L.faces[f].rows[st.si];
            for (let ci = row.start; ci < row.start + row.n; ci++) if (D.hp[ci] === 0 || D.glass[ci]) return true;
        }
        if (D.slabs[s] || (s > 0 && D.slabs[s - 1])) return true;
        return false;
    }

    // ------------------------------------------------------------------ a furnished storey
    furnish(o, s, plan = planStorey(o.B, s, this.tier.density)) {
        const B = o.B;
        const F = { s, plan, items: plan.items, cols: [], tills: [], safes: [], cash: [], people: [], actors: [], uses: [] };
        const C = this.world.colliders;
        const y = B.storeys[s].floor, top = plan.ceil;
        for (const w of plan.walls) {
            const hx = Math.max(0.06, Math.abs(w.x1 - w.x0) / 2), hz = Math.max(0.06, Math.abs(w.z1 - w.z0) / 2);
            F.cols.push(C.addBox((w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2, hx, hz, y, top, { inner: o.id }));
        }
        for (const it of plan.items) {
            it.s = s; it.o = o;
            if (it.solid && it.rect) {
                const r = it.rect;
                // (a car goes through furniture: lighter things at walking pace, shelves and counters at a run)
                const heavy = it.t === 'vault' || it.t === 'safe' || it.t === 'column' || it.t === 'machine';
                it.col = C.addBox((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2, (r[3] - r[1]) / 2, it.y, it.y + (it.h || 1), heavy || it.explosive ? { furniture: it, explosive: it.explosive || 0 } : { furniture: it, breakable: true, phys: { mass: 40 + 60 * (it.h || 1), breakSpeed: 3.5 } });
                F.cols.push(it.col);
            }
            if (it.use) F.uses.push(it);
            if (it.use === 'till') F.tills.push(this.tillOf(it));
            if (it.use === 'safe') F.safes.push(this.safeOf(it));
            if (it.use === 'cash') F.cash.push(this.safeOf(it));
        }
        // the doorways between rooms: most have a door, all are openings a look can pass through
        const roomAt = (x, z) => plan.rooms.findIndex((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
        F.doors = []; F.portals = [];
        for (const g of plan.gaps) {
            let door = null;
            if (!g.vault && fr(Math.sin(g.x * 12.9898 + g.z * 78.233 + s) * 43758.5453) < 0.75) {
                const hw = g.w / 2;
                door = { interior: true, storey: s, kind: 'inner', x: g.x, z: g.z, tx: g.horiz ? 1 : 0, tz: g.horiz ? 0 : 1, nx: g.horiz ? 0 : 1, nz: g.horiz ? 1 : 0, a0: -hw, a1: hw, y0: 0, y1: 2.05, base: y, open: 0, want: 0, broken: false, lock: false, hp: 60 };
                door.col = C.addBox(g.x, g.z, g.horiz ? hw : 0.05, g.horiz ? 0.05 : hw, y, y + 2.05, { inner: o.id, door, bld: o.id, breakable: true, phys: { mass: 60, breakSpeed: 4 } });
                F.cols.push(door.col);
                F.doors.push(door);
            }
            const e = 0.35;
            F.portals.push({ x0: g.horiz ? g.x - g.w / 2 : g.x, z0: g.horiz ? g.z : g.z - g.w / 2, x1: g.horiz ? g.x + g.w / 2 : g.x, z1: g.horiz ? g.z : g.z + g.w / 2, a: roomAt(g.x - (g.horiz ? 0 : e), g.z - (g.horiz ? e : 0)), b: roomAt(g.x + (g.horiz ? 0 : e), g.z + (g.horiz ? e : 0)), door, vault: g.vault ? plan.items.find((it) => it.use === 'vault') : null });
        }
        F.vis = null; F.visKey = ''; F.visMode = -1; F.visWas = null;
        // people, as many as the quality allows
        // (whoever keeps the shop first: a shop is not left without its keeper because the street is full of people)
        const folk = plan.people.slice().sort((a, b) => (b.role === 'keeper' ? 1 : 0) - (a.role === 'keeper' ? 1 : 0));
        for (const p of folk) {
            if (!this.game.people || (o.D && o.D.burnt.size)) break;
            // (a going-out place keeps two of its customers however busy the street is: game/venues.js)
            if (this.actors >= this.tier.people + (p.role === 'keeper' ? 3 : B.special && B.special.venue ? 2 : 0)) continue;
            F.actors.push(this.person(o, p));
            F.people.push(p);
        }
        o.floors.set(s, F);
        for (const fn of this.onFurnish) fn(o, s, plan, F);
        return F;
    }

    clearFloor(o, s) {
        const F = o.floors.get(s);
        if (!F) return;
        for (const fn of this.onClear) fn(o, s, F);
        for (const c of F.cols) this.world.colliders.remove(c);
        for (const a of F.actors) { this.game.people.release(a); this.actors--; }
        o.floors.delete(s);
        this.propsDirty = true;
    }

    tillOf(it) {
        const g = this.game;
        const t = { x: it.x, y: it.y, z: it.z, item: it, get cash() { return it.cash || 0; }, get empty() { return !(it.cash > 0); }, take: () => { const c = it.cash || 0; it.cash = 0; if (it.t !== 'tillopen') { it.t = 'tillopen'; this.propsDirty = true; } void g; return c; } };
        it.api = t;
        return t;
    }
    safeOf(it) {
        const t = {
            x: it.x, y: it.y, z: it.z, item: it, hard: !!it.hard, loose: it.use === 'cash',
            get cash() { return it.cash || 0; }, get empty() { return !(it.cash > 0); }, get locked() { return it.use === 'safe' && !it.opened; },
            open: () => { if (it.use === 'safe' && !it.opened) { it.opened = true; it.t = 'safeopen'; this.propsDirty = true; } },
            take: () => { if (it.use === 'safe' && !it.opened) t.open(); const c = it.cash || 0; it.cash = 0; if (it.use === 'cash') { it.hidden = true; it.use = null; this.propsDirty = true; } return c; },
        };
        it.api = t;
        return t;
    }

    person(o, p) {
        const people = this.game.people;
        const look = p.cop ? { skin: 0xc68c64, shirt: 0x1c2a4a, pants: 0x141c30, hair: 0x1a1410, hairStyle: 4, hat: 0x141c30, sleeves: 1, shorts: false, build: 1.1 } : { ...(p.look || {}) };
        const a = people.actor(look);
        this.actors++;
        a.fig.pos.set(p.x, p.y, p.z); a.fig.yaw = p.yaw;
        a.spot = p; p.actor = a;
        const habit = (Math.abs(p.x * 13.7 + p.z * 7.3) % 1);
        a.update = (dt, act) => {
            const g = this.game, pl = g.playerPos();
            const d2 = (pl.x - p.x) ** 2 + (pl.z - p.z) ** 2;
            const scared = p.scared > g.realTime;
            if (g.weapons && g.realTime - g.weapons.lastShot < 0.5 && d2 < 900) p.scared = g.realTime + 7;
            if (scared) { act.anim.play('cower', {}, 0.25); return; }
            if (p.doing && DOING[p.doing]) { DOING[p.doing](p, act, dt, habit); return; }
            if (p.pose === 'sit') act.anim.play('sit', { recline: 0.12, knee: 1.45, spread: 0.1 });
            else if (p.pose === 'lie') act.anim.play('down', { k: 1, spin: 0 }, 0.01);
            else if (p.pose === 'dance') { p.ph = (p.ph || habit * 6) + dt * 7; act.anim.play('gait', { phase: p.ph, run: 0.15, speed: 1.2, fear: false }, 0.2); act.fig.yaw += dt * (habit - 0.5) * 1.5; act.anim.playUpperBody('wave', 1); }
            else act.anim.play('stand', {}, 0.3);
            if (p.role === 'keeper' || p.role === 'officer') {
                // looks at a customer who comes near
                if (d2 < 16 && p.pose !== 'sit') { const want = Math.atan2(pl.x - p.x, pl.z - p.z); let dy = want - act.fig.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; if (Math.abs(want - p.yaw) < 1.6 || Math.abs(want - p.yaw) > 4.7) act.fig.yaw += dy * Math.min(1, dt * 4); if (d2 < 9) act.anim.playUpperBody('talk', 0.6); } else act.fig.yaw = p.yaw;
            } else if (habit < 0.3) act.anim.playUpperBody(p.pose === 'sit' ? 'text' : 'phone', 1);
        };
        return a;
    }

    // Partition walls of a furnished storey, into its mesh.
    partitions(G, F, B, s) {
        const y0 = B.storeys[s].floor, y1 = F.plan.ceil, col = F.plan.wallCol ?? 0xe4dfd4, t = 0.05;
        for (const w of F.plan.walls) {
            if (Math.abs(w.z1 - w.z0) < 1e-6) G.box(w.x0, y0, w.z0 - t, w.x1, y1, w.z0 + t, col, 15);
            else G.box(w.x0 - t, y0, w.z0, w.x0 + t, y1, w.z1, col, 15);
        }
        // over every doorway the wall goes on
        for (const g of F.plan.gaps) {
            const hw = g.w / 2;
            if (g.horiz) G.box(g.x - hw, y0 + 2.05, g.z - t, g.x + hw, y1, g.z + t, col, 31); else G.box(g.x - t, y0 + 2.05, g.z - hw, g.x + t, y1, g.z + hw, col, 31);
        }
    }

    // ------------------------------------------------------------------ what stops things
    colliders(o) {
        const C = this.world.colliders, B = o.B, D = o.D;
        this.dropColliders(o);
        if (D && D.ruin) return;
        const lay = B.lay;
        const mk = (p, f, a0, a1, y0, y1, extra) => {
            // a stretch of wall on face f from a0 to a1, between heights y0 and y1 (above the part's ground)
            const mid = facePoint(p.b, f, (a0 + a1) / 2, -WALL_T / 2, pt), hl = (a1 - a0) / 2;
            const hx = f === 0 || f === 2 ? hl : WALL_T / 2, hz = f === 0 || f === 2 ? WALL_T / 2 : hl;
            const c = C.addBox(mid.x, mid.z, hx, hz, p.g + y0, p.g + y1, { bld: o.id, part: p.k, face: f, ...extra });
            c.gap = (x, y, z, shoot, dx, dy, dz) => this.gapAt(o, p, f, x, y, z, shoot, dx, dy, dz);
            o.cols.push(c);
            return c;
        };
        for (let k = 0; k < B.parts.length; k++) {
            const p = B.parts[k], L = lay.parts[k];
            const left = D ? D.left(B, k) : L.st.length;
            if (left <= 0) continue;
            const weak = p.mat.strength < 120;
            for (let f = 0; f < 4; f++) {
                const F = L.faces[f], Wf = F.Wf;
                // runs of storeys with the same doorways share one collider (the buried foot with the first)
                let runStart = -p.b.bury, runGaps = [], runKey = '';
                const flush = (yEnd) => {
                    // (the buried foot of the wall ends well below the door sills: nobody trips on it)
                    if (runStart === -p.b.bury && yEnd <= L.st[0].y + 0.001) yEnd -= 0.9;
                    if (yEnd - runStart < 0.01) return;
                    let a = 0;
                    for (const [g0, g1] of runGaps) { if (g0 - a > 0.02) mk(p, f, a, g0, runStart, yEnd); a = Math.max(a, g1); }
                    if (Wf - a > 0.02) mk(p, f, a, Wf, runStart, yEnd);
                };
                for (let s = 0; s < left; s++) {
                    const row = F.rows[s], st = L.st[s];
                    const y1 = s + 1 < L.st.length ? L.st[s + 1].y : p.H;
                    const gaps = [];
                    const breakRow = k === 0 && s === 0 && (st.shop || weak);
                    // (a storey with no doorway and nothing fallen is one stretch of wall: its sections need not be looked at)
                    let plain = !breakRow && !(k === 0 && s === 0);
                    if (plain && D) for (let ci = row.start; ci < row.start + row.n; ci++) if (D.hp[ci] === 0) { plain = false; break; }
                    if (!plain) for (let i = 0; i < row.cells.length; i++) {
                        const cell = row.cells[i], ci = row.start + i;
                        if (D && D.hp[ci] === 0) { gaps.push([cell.a0, cell.a1]); continue; }
                        // a way through: a doorway, or a shop window that has been smashed (its sill goes with it)
                        const way = (op, k) => (op.door ? (o.near || op.door.broken) : op.kind === 'shopwin' && D && ((D.glass[ci] >> k) & 1) === 1);
                        cell.ops.forEach((op, k) => { if (way(op, k)) gaps.push([op.a0, op.a1]); });
                        if (breakRow) {
                            // a section a car can go through: its own collider, with the ways through left out
                            let a = cell.a0;
                            const phys = { mass: st.shop ? 350 : 600, breakSpeed: st.shop ? 6 : p.mat.strength < 80 ? 9 : 11 };
                            cell.ops.forEach((op, k) => { if (!way(op, k)) return; if (op.a0 - a > 0.02) mk(p, f, a, op.a0, st.y, y1, { breakable: true, phys, cell: ci }); a = op.a1; });
                            if (cell.a1 - a > 0.02) mk(p, f, a, cell.a1, st.y, y1, { breakable: true, phys, cell: ci });
                        }
                    }
                    if (breakRow) { flush(st.y); runStart = y1; runGaps = []; runKey = ''; continue; }
                    gaps.sort((x, y) => x[0] - y[0]);
                    const key = gaps.map((g) => `${g[0].toFixed(2)}-${g[1].toFixed(2)}`).join(',');
                    if (key !== runKey) { flush(st.y); runStart = st.y; runGaps = gaps; runKey = key; }
                }
                flush(left < L.st.length ? L.st[left].y : p.H);
            }
            // a part that still stands on a part that has fallen: nothing. A crown nobody can enter keeps its own collider.
            if (!p.enter && p.col) p.col.alive = left > 0;
        }
        // the stair core
        const c = B.core;
        if (c) {
            const n = D && D.cut >= 0 ? D.cut : B.storeys.length;
            if (n > 0) {
                const whole = !(D && D.cut >= 0);
                const y0 = B.storeys[0].floor, y1 = whole ? B.top + (B.roofStair ? 2.4 : 0) : B.storeys[n - 1].floor + 2.2;
                const t = 0.07;
                const add = (x0, z0, x1, z1, ya, yb) => o.coreCols.push(C.addBox((x0 + x1) / 2, (z0 + z1) / 2, Math.max(t, (x1 - x0) / 2), Math.max(t, (z1 - z0) / 2), ya, yb, { inner: o.id }));
                if (c.alongX) {
                    add(c.x0, c.z0 + t, c.x1, c.z0 + t, y0, y1); add(c.x0, c.z1 - t, c.x1, c.z1 - t, y0, y1); add(c.x0, (c.z0 + c.z1) / 2, c.x1, (c.z0 + c.z1) / 2, y0, y1);
                } else {
                    add(c.x0 + t, c.z0, c.x0 + t, c.z1, y0, y1); add(c.x1 - t, c.z0, c.x1 - t, c.z1, y0, y1); add((c.x0 + c.x1) / 2, c.z0, (c.x0 + c.x1) / 2, c.z1, y0, y1);
                }
                const lanes = c.lanes;
                const cap = (lane, high, ya, yb) => {
                    // a wall across one lane (or both) at one end of the core
                    const L0 = lane === 2 ? { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 } : lanes[lane];
                    if (c.alongX) { const x = high ? c.x1 : c.x0; add(x, L0.z0, x, L0.z1, ya, yb); } else { const z = high ? c.z1 : c.z0; add(L0.x0, z, L0.x1, z, ya, yb); }
                };
                for (let s = 0; s < n; s++) {
                    // (the walls across the ends stop well short of the floor above: someone near the head of a flight is not behind them)
                    const fy = B.storeys[s].floor, ty = (s + 1 < B.storeys.length ? B.storeys[s + 1].floor : B.top) - 1.2;
                    const even = s % 2 === 0;
                    cap(2, even, fy, ty);                              // the closed end
                    if (!c.flights[s]) cap(s % 2, !even, fy, ty + 1.2);   // no flight up: a cupboard
                    if (s === 0) cap(1, false, fy, ty);                // nothing comes up from below
                }
                if (B.roofStair && whole) {
                    const last = c.flights[c.flights.length - 1];
                    cap(2, !last.up, B.top, B.top + 2.4);
                }
            }
        }
        // the doors
        if (o.near) for (const d of B.doors) {
            if (d.broken) { o.doorCols.push(null); continue; }
            const hl = (d.a1 - d.a0) / 2;
            const hx = Math.abs(d.nz) > 0.5 ? hl : 0.07, hz = Math.abs(d.nz) > 0.5 ? 0.07 : hl;
            const col = C.addBox(d.x, d.z, hx, hz, B.parts[0].g + d.y0, B.parts[0].g + d.y1, { bld: o.id, door: d, breakable: true, phys: { mass: d.kind === 'roller' || d.kind === 'slide' ? 500 : 80, breakSpeed: d.kind === 'roller' || d.kind === 'slide' ? 9 : 5 } });
            col.alive = d.open < 0.3;
            d.col = col;
            o.doorCols.push(col);
        }
        o.doorCols = o.doorCols.filter((x) => x);
    }

    // A bullet (or a look) meets a wall of an open building at (x, y, z): does it go through?
    gapAt(o, p, f, x, y, z, shoot, dx, dy, dz) {
        const B = o.B, D = o.D, L = B.lay.parts[p.k];
        const b = p.b;
        const a = (x - b.x) * FACE_T[f][0] + (z - b.z) * FACE_T[f][1] + L.faces[f].Wf / 2;
        const yr = y - p.g;
        let s = -1;
        for (let i = 0; i < L.st.length; i++) if (yr >= L.st[i].y) s = i;
        if (s < 0) return false;
        const row = L.faces[f].rows[s];
        for (let i = 0; i < row.cells.length; i++) {
            const cell = row.cells[i];
            if (a < cell.a0 || a > cell.a1) continue;
            const ci = row.start + i;
            if (D && D.hp[ci] === 0) return true;
            for (let k = 0; k < cell.ops.length; k++) {
                const op = cell.ops[k];
                if (a < op.a0 || a > op.a1 || yr < op.y0 || yr > op.y1) continue;
                if (op.door) return false;          // the door itself is another collider
                if (op.kind !== 'win' && op.kind !== 'shopwin') return false;
                if (D && (D.glass[ci] >> k) & 1) return true;
                if (shoot === 'solid') return false;  // a blow or a spray can meets the glass (crime/tools.js)
                if (!shoot) return true;            // a look goes through glass
                if (this.game.destruction) this.game.destruction.breakGlass(B, ci, k, x, y, z, dx, dy, dz, true);
                return true;
            }
            return false;
        }
        return false;
    }

    // ------------------------------------------------------------------ every frame
    // While the game is not being played (the title screen): take in the buildings, a little a frame.
    idle() { this.reg.ingest(2); if (this.reg.ready) this.props.warm(); }

    update(dt, game) {
        const t0 = performance.now();
        this.work(dt, game);
        const ms = performance.now() - t0;
        this.perf.last = ms; if (ms > this.perf.max) this.perf.max = ms;
    }

    work(dt, game) {
        this.t0 = performance.now();
        const P = game.playerPos();
        const sky = this.world.sky;
        AMB.value = 0.09 + 0.91 * Math.max(0, 1 - (sky.night || 0) * 1.15);
        // where the player is
        let ins = null;
        for (const o of this.list) {
            const B = o.B;
            if (P.x > B.x0 && P.x < B.x1 && P.z > B.z0 && P.z < B.z1 && P.y < B.top + 3 && P.y > B.storeys[0].floor - 1.5 && !(o.D && o.D.ruin)) { ins = { o, s: this.storeyOf(B, P.y) }; break; }
        }
        const moved = !!ins !== !!this.inside || (ins && (ins.o !== this.inside.o || ins.s !== this.inside.s));
        this.inside = ins;
        this.timer -= dt;
        if (this.timer <= 0 || moved) { this.timer = 0.25; this.choose(P); }
        // draw again what has changed, in steps (see steps())
        for (const o of this.list) {
            if (o.job) continue;
            const D = this.game.destruction ? this.game.destruction.forOpen(o.id) : null;
            const rev = D ? D.rev : -1;
            let need = rev !== o.rev || D !== o.D;
            if (!need && o.near) { const want = this.realFor(o, this._want || (this._want = new Set())); if (want.size !== o.real.size) need = true; else for (const s of want) if (!o.real.has(s)) { need = true; break; } }
            if (need) this.schedule(o);
        }
        this.reg.ingest(1);
        // what is left of this frame's few milliseconds goes to drawing (a frame that opened a building has none left; no two such frames in a row)
        const left = this.budget - (performance.now() - this.t0);
        if (left > 0.4 || this.starved) { this.runJobs(Math.max(0.5, left)); this.starved = false; } else this.starved = true;
        this.doors(dt, game, P);
        this.lamps();
        this.cull(game);
        this.space(game);
        // nothing open for a while: the furniture's meshes are given back too
        if (this.list.some((o) => o.near)) this.idleT = 0; else if ((this.idleT += dt) > 20 && this.props.pools.size) this.trim();
        if (this.propsDirty) this.fillProps();
        if (this.doorsDirty) this.fillDoors();
        if (this.interact) this.interact.update(dt, game);
    }

    // Open the buildings nearest the player, close the ones left behind.
    choose(P) {
        // (round 15: the Mini edition has no walk-in buildings ... round 30: but for the one shop at whose door the player
        // stands, so that buying is done inside there too: game/shop/shopping.js miniShopAt; nothing else is opened)
        const miniShop = MINI ? (this.miniOpen ? this.miniOpen(P) : -1) : -1;
        if (MINI && miniShop < 0 && !this.list.length) return;
        const T = this.tier, reg = this.reg, dest = this.game.destruction;
        const cand = MINI ? (miniShop >= 0 ? [miniShop] : []) : reg.near(P.x, P.z, T.radius + 4, this._cand || (this._cand = []));
        const scored = [];
        for (const id of cand) {
            if (this.claimed && this.claimed.has(id)) continue;      // (a walk-in bank of banks.js draws this building itself)
            const B = reg.cache.get(id);
            const d = reg.dist(id, P.x, P.z);
            const b = reg.rec(id);
            // high above a low building is not near it
            const top = B ? B.top : b.y0 + b.h;
            if (P.y > top + 25) continue;
            if (d < T.radius) scored.push({ id, d });
        }
        scored.sort((a, b) => a.d - b.d);
        const want = new Set();
        for (let i = 0; i < scored.length && want.size < T.max; i++) want.add(scored[i].id);
        if (this.inside) want.add(this.inside.o.id);
        // keep those still close enough (so nothing flickers at the edge)
        for (const o of this.list) {
            if (!o.near || want.has(o.id)) continue;
            if (want.size < T.max + 1 && reg.dist(o.id, P.x, P.z) < T.keep && P.y < o.B.top + 25) want.add(o.id);
        }
        let opened = 0;
        for (const id of want) {
            const o = this.open.get(id);
            if (o && o.near) continue;
            if (opened++ > 0) break;          // one a frame
            this.ensure(id, true);
        }
        // damaged buildings within sight are drawn as they are
        if (dest && opened === 0 && !MINI) for (const D of dest.states.values()) {
            if (!D.rev || this.open.has(D.id) || this.farCount() > 14) continue;
            if (reg.dist(D.id, P.x, P.z) < 300) { this.ensure(D.id, false); break; }
        }
        for (const o of this.list.slice()) {
            if (want.has(o.id)) continue;
            const D = dest ? dest.states.get(o.id) : null;
            const far = reg.dist(o.id, P.x, P.z);
            if (D && D.rev > 0 && far < 320 && this.farCount() <= 16) {
                // damaged: its walls stay as they are while the player is within sight
                if (o.near) { o.near = false; for (const d of o.B.doors) { d.open = 0; d.want = 0; } this.schedule(o); }
                continue;
            }
            this.close(o);
        }
    }
    farCount() { let n = 0; for (const o of this.list) if (!o.near) n++; return n; }

    // ------------------------------------------------------------------ doors
    // Is a door locked? What other code has set wins; otherwise by rule: some homes
    // are, shops and offices are at night, the player's own home and the special places never.
    locked(o, d) {
        if (d.broken) return false;
        if (d.lock !== 'auto') return !!d.lock;
        const B = o.B, g = this.game;
        if (B.special || g.progress.home === B.id || (g.property && g.property.homeBuilding(B.id))) return false;      // (a home that was bought: property.js)
        const seed = fr(B.seed * 0.000137 + d.i * 0.37);
        if (B.cls === 'house' || B.cls === 'cabin') return seed < 0.4;
        if (B.cls === 'flats' && !B.storeys[0].shop) return seed < 0.3;
        const h = g.hour;
        return (h >= 23 || h < 6) && d.kind !== 'slide';
    }

    // The doors of an open building, for other code to read and to set.
    doorsOf(id) {
        const o = this.open.get(id);
        if (!o) return [];
        const out = [];
        const handle = (d, index) => ({
            index, kind: d.kind, interior: !!d.interior, storey: d.storey || 0, x: d.x, z: d.z, nx: d.nx, nz: d.nz,
            get open() { return d.open; }, get locked() { return o.I.locked(o, d); }, get broken() { return d.broken; },
            set: (st) => o.I.setDoor(o, d, st),
            kick: (force) => o.I.kickDoor(o, d, force),
        });
        o.I = this;
        o.B.doors.forEach((d) => out.push(handle(d, out.length)));
        for (const F of o.floors.values()) for (const d of F.doors) out.push(handle(d, out.length));
        return out;
    }
    setDoor(o, d, st) {
        if (st.locked !== undefined) d.lock = !!st.locked;
        if (st.broken) { if (d.interior) { d.broken = true; if (d.col) d.col.alive = false; } else if (this.game.destruction) this.game.destruction.breakDoor(o.B, this.game.destruction.state(o.id), d, 0, 0); else d.broken = true; }
        if (st.open !== undefined && !d.broken) { d.want = st.open > 0.5 ? 1 : 0; d.open = Math.max(0, Math.min(1, st.open)); d.held = st.open > 0.5; if (d.col) d.col.alive = d.open < 0.3; }
        this.doorsDirty = true;
    }
    // A kick at a door: an unlocked one flies open; a locked one gives now and then (force: always).
    kickDoor(o, d, force) {
        const g = this.game;
        if (d.broken) return false;
        const was = this.locked(o, d);
        if (was && !force && Math.random() > 0.34) { g.ui.message('The door holds', 1.5); if (g.audio) g.audio.knock(60); return false; }
        d.lock = false; d.want = 1; d.held = true; d.hold = 6; d.open = Math.max(d.open, 0.5);
        if (d.col) d.col.alive = false;
        this.doorsDirty = true;
        if (g.audio) g.audio.impact(8, true);
        if (was) {
            g.ui.message('The lock gives way', 2);
            this.crime('burglary', { what: 'door', x: d.x, y: g.player.pos.y, z: d.z, building: o.id }, 'kicked a door in');
        }
        return true;
    }
    // Breaking in or taking what is not yours: the crime system says what follows (its
    // onBreakIn hook if it has one, else its report(): witnesses, the record, the police);
    // without it, the police hear of it.
    crime(type, ev, detail) {
        const g = this.game, C = g.crimes, P = g.player.pos;
        if (C && C.onBreakIn && (ev.what === 'door' || ev.what === 'lock' || ev.what === 'vault')) C.onBreakIn(ev);
        else if (C && C.report) C.report(type, { x: ev.x, y: ev.y, z: ev.z }, { detail, key: `bld${ev.building}:${ev.what}`, gap: 20 });
        else if (g.police) g.police.crime(type === 'burglary' ? 'theft' : 'carjack', P);
    }

    // A kick at whatever is in front of (x, y, z) looking along yaw. Returns what it met: 'door', 'glass' or null.
    kick(x, y, z, yaw) {
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        let best = null, bd = 1.7, bo = null;
        for (const o of this.list) {
            if (!o.near) continue;
            const test = (d, base) => { if (d.broken || Math.abs(base - y) > 1.6) return; const dx = d.x - x, dz = d.z - z, dist = Math.hypot(dx, dz); if (dist < bd && dx * fx + dz * fz > dist * 0.3) { bd = dist; best = d; bo = o; } };
            for (const d of o.B.doors) test(d, o.B.parts[0].g + d.y0);
            for (const F of o.floors.values()) for (const d of F.doors) test(d, d.base);
        }
        if (best) { this.kickDoor(bo, best, false); return 'door'; }
        // glass: a pane within reach breaks (a shop window then is a way in)
        const D = this.game.destruction;
        if (D) { const r = D.damageAt(x + fx * 0.9, y + 1.0, z + fz * 0.9, 1.1, 14, 'impact', { byPlayer: true, glassOnly: true }); if (r.panes > 0) return 'glass'; }
        return null;
    }

    // Doors are pushed open by whoever walks into them and fall shut behind them; a
    // locked one stays shut until it is picked, kicked in or broken.
    doors(dt, game, P) {
        const veh = game.mode === 'drive' && game.vehicle;
        const step = (o, d, base, big) => {
            if (d.broken) return;
            const dist = Math.hypot(P.x - d.x, P.z - d.z);
            const lev = Math.abs(P.y - base) < 2.5;
            const reach = big ? (veh ? 9 : 3.5) : (veh ? 0 : d.interior ? 1.15 : 1.35);
            // (round 30: a shop's front door opens under the player's hand: game/shop/shopping.js doorGate)
            if (lev && dist < reach && !this.locked(o, d) && (!this.doorGate || this.doorGate(o, d, dist, veh))) { d.want = 1; d.hold = 0.9; } else if (!d.held || dist > 12) { d.held = false; d.hold = (d.hold || 0) - dt; if (d.hold <= 0) d.want = 0; }
            if (d.open === d.want) return;
            const before = d.open;
            d.open += Math.sign(d.want - d.open) * Math.min(Math.abs(d.want - d.open), dt * (big ? 1.2 : 3.4));
            // (which way it swings: away from whoever pushes it)
            if (before === 0 && d.interior) d.side = (P.x - d.x) * d.nx + (P.z - d.z) * d.nz > 0 ? -1 : 1;
            this.doorsDirty = true;
            if (d.col) d.col.alive = d.open < 0.3;
        };
        for (const o of this.list) {
            if (!o.near) continue;
            const g0 = o.B.parts[0].g;
            for (const d of o.B.doors) step(o, d, g0 + d.y0, d.kind === 'roller' || d.kind === 'slide');
            for (const F of o.floors.values()) for (const d of F.doors) step(o, d, d.base, false);
        }
    }

    // ------------------------------------------------------------------ what can be seen
    // Rooms are cells and doorways are portals: from the room the camera is in, a room
    // is drawn only if a look can reach it through open doorways (the cone of sight is
    // narrowed at every doorway it passes). From outside a building, the rooms of the
    // lit storey that lie in the camera's field of view. The furniture and the people
    // of the other rooms are left out of the instanced meshes.
    // (round 22: the same rule as before, written to make nothing. It used to build, every frame and for every floor of
    // every open building, a text of ones and noughts to compare with last frame's, a list of four corners for every
    // room, and a stack of small lists for the doorways: about 10 KB a frame for the collector on a city street.
    // Now: the rooms seen are kept in two byte arrays (this frame's and last frame's) and compared; the corners are
    // written out; the doorway walk keeps its stack in typed arrays.)
    cull(game) {
        const cam = game.camera, cx = cam.position.x, cz = cam.position.z, cy = cam.position.y;
        cam.getWorldDirection(_p);
        const fl = Math.hypot(_p.x, _p.z) || 1, fx = _p.x / fl, fz = _p.z / fl;
        const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + 0.14 + Math.abs(Math.asin(Math.max(-1, Math.min(1, _p.y)))) * 0.5;
        let changed = false;
        const list = this.list;
        for (let li = 0; li < list.length; li++) {
            const o = list[li];
            const inside = this.inside && this.inside.o === o;
            const B = o.B, ns = B.storeys.length;
            for (let s = 0; s < ns; s++) {
                const F = o.floors.get(s);
                if (!F) continue;
                const rooms = F.plan.rooms, n = rooms.length;
                const vis = F.vis || (F.vis = new Uint8Array(n));
                const was = F.visWas && F.visWas.length === n ? F.visWas : (F.visWas = new Uint8Array(n).fill(255));
                let mode = 0;                      // 0: by room, 1: all, 2: none
                const st = B.storeys[s], top = F.plan.ceil;
                const camHere = inside && cy > st.floor - 0.3 && cy < top + 0.4;
                if (!this.portals) { vis.fill(1); mode = 1; } else if (inside && !camHere) {
                    // another storey of the building the player is in: seen only up or down the stairs
                    const c = B.core, P = game.player.pos;
                    const nearStairs = c && P.x > c.clear.x0 - 2.5 && P.x < c.clear.x1 + 2.5 && P.z > c.clear.z0 - 2.5 && P.z < c.clear.z1 + 2.5;
                    vis.fill(nearStairs ? 1 : 0); mode = nearStairs ? 1 : 2;
                } else if (camHere) {
                    vis.fill(0);
                    let r0 = -1;
                    for (let i = 0; i < n; i++) { const r = rooms[i]; if (cx >= r.x0 - 0.05 && cx <= r.x1 + 0.05 && cz >= r.z0 - 0.05 && cz <= r.z1 + 0.05) { r0 = i; break; } }
                    if (r0 < 0) vis.fill(1);
                    else {
                        // walk the doorways outwards, narrowing the cone
                        let sp = 0;
                        CR[0] = r0; CLO[0] = -half; CHI[0] = half; CD[0] = 0; sp = 1;
                        let guard = 0;
                        const portals = F.portals;
                        while (sp > 0 && guard++ < 200) {
                            sp--;
                            const r = CR[sp], lo = CLO[sp], hi = CHI[sp], depth = CD[sp];
                            vis[r] = 1;
                            if (depth > 10) continue;
                            for (let pi = 0; pi < portals.length; pi++) {
                                const q = portals[pi];
                                const other = q.a === r ? q.b : q.b === r ? q.a : -2;
                                if (other < 0) continue;
                                if ((q.door && !q.door.broken && q.door.open < 0.05) || (q.vault && !q.vault.hidden)) continue;     // shut
                                // (left of the view positive)
                                let a0 = Math.atan2((q.x0 - cx) * fz - (q.z0 - cz) * fx, (q.x0 - cx) * fx + (q.z0 - cz) * fz), a1 = Math.atan2((q.x1 - cx) * fz - (q.z1 - cz) * fx, (q.x1 - cx) * fx + (q.z1 - cz) * fz);
                                if (a0 > a1) { const t = a0; a0 = a1; a1 = t; }
                                const near = Math.hypot((q.x0 + q.x1) / 2 - cx, (q.z0 + q.z1) / 2 - cz) < 0.9;
                                if (a1 - a0 > Math.PI) { if (!near) continue; a0 = -half; a1 = half; }      // straddles the back of the head
                                if (near) { a0 = Math.min(a0, lo); a1 = Math.max(a1, hi); }
                                const nlo = Math.max(lo, a0 - 0.03), nhi = Math.min(hi, a1 + 0.03);
                                if (nlo >= nhi) continue;
                                if (vis[other] && depth > 0) continue;
                                if (sp < CR.length) { CR[sp] = other; CLO[sp] = nlo; CHI[sp] = nhi; CD[sp] = depth + 1; sp++; }
                            }
                        }
                    }
                } else {
                    // seen from outside: the rooms within the field of view
                    for (let i = 0; i < n; i++) {
                        const r = rooms[i];
                        let lo = 9, hi = -9, behind = 0;
                        for (let k = 0; k < 4; k++) {
                            const x = k & 1 ? r.x1 : r.x0, z = k & 2 ? r.z1 : r.z0;
                            const a = Math.atan2((x - cx) * fz - (z - cz) * fx, (x - cx) * fx + (z - cz) * fz);
                            if (a < lo) lo = a; if (a > hi) hi = a; if (Math.abs(a) > 1.6) behind++;
                        }
                        vis[i] = (behind === 4 || lo > half || hi < -half) && !(cx > r.x0 - 3 && cx < r.x1 + 3 && cz > r.z0 - 3 && cz < r.z1 + 3) ? 0 : 1;
                        if (behind > 0 && behind < 4) vis[i] = 1;
                    }
                }
                // (changed since last frame: the mode, or any room)
                let diff = mode !== F.visMode;
                if (!diff && mode === 0) for (let i = 0; i < n; i++) if (vis[i] !== was[i]) { diff = true; break; }
                if (diff) { F.visMode = mode; if (mode === 0) was.set(vis); changed = true; }
                const mesh = o.struct.get(s);
                if (mesh) mesh.visible = mode !== 2;
                const actors = F.actors;
                for (let k = 0; k < actors.length; k++) { const a = actors[k]; a.fig.visible = a.spot.room === undefined || vis[a.spot.room] === 1; }
            }
        }
        if (changed) this.propsDirty = true;
    }

    // Where the one real lamp hangs: over the player's head, when the room's lights are on.
    lampAt() {
        const I = this.inside;
        if (!I || !this.lampOf(I.o, I.s)) return null;
        const P = this.game.player.pos, F = I.o.floors.get(I.s);
        return this.lampPos.set(P.x, (F ? F.plan.ceil : P.y + 2.6) - 0.35, P.z);
    }

    // Tell the sound what kind of room this is (if the sound has a use for it).
    space(game) {
        const a = game.audio;
        if (!a || typeof a.setSpace !== 'function') return;
        const I = this.inside;
        let key = '';
        let room = null, F = null;
        if (I) {
            F = I.o.floors.get(I.s);
            const P = game.player.pos;
            const ri = F ? F.plan.rooms.findIndex((r) => P.x >= r.x0 && P.x <= r.x1 && P.z >= r.z0 && P.z <= r.z1) : -1;
            room = ri >= 0 ? F.plan.rooms[ri] : null;
            key = `${I.o.id}:${I.s}:${ri}`;
        }
        if (key === this.spaceKey) return;
        this.spaceKey = key;
        if (!I) { a.setSpace(null); return; }
        const B = I.o.B, p = B.parts[B.storeys[I.s].part];
        const r = room || { x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1 };
        const area = (r.x1 - r.x0) * (r.z1 - r.z0), h = (F ? F.plan.ceil : B.storeys[I.s].floor + 3) - B.storeys[I.s].floor;
        let things = 0;
        if (F && room) { const ri = F.plan.rooms.indexOf(room); for (const it of F.items) if (it.room === ri && it.solid) things++; }
        a.setSpace({ kind: 'indoor', volume: Math.round(area * h), soft: Math.max(0, Math.min(1, things / Math.max(4, area) * 3)), use: usageOf(B, I.s), id: I.o.id });      // (round 30: use and id for a shop's own sound, audio/stores.js)
    }

    // Lamps come on at dusk in the storeys that are lived in, unless someone has used the switch.
    lamps() {
        const night = (this.world.sky.night || 0) > 0.3;
        for (const o of this.list) {
            for (const [s, mesh] of o.struct) {
                const ov = o.lamp.get(s);
                const burnt = o.D && o.D.dark && o.D.dark.has(s);
                const on = burnt ? false : ov === undefined ? (night && o.floors.has(s)) : ov;
                const F = o.floors.get(s);
                const v = on ? (F && F.plan.lampLevel) || 1 : 0;
                if (mesh.material.userData.uLamp.value !== v) { mesh.material.userData.uLamp.value = v; this.propsDirty = true; }
            }
        }
    }
    lampOf(o, s) { const m = o.struct.get(s); return m ? m.material.userData.uLamp.value : 0; }

    // Give back the instanced meshes of the furniture (they are made again when a building is next opened).
    trim() { this.props.dispose(); this.emptyTrash(1e9); this.propsDirty = true; }

    fillProps() {
        this.propsDirty = false;
        const P = this.props;
        P.begin();
        for (const o of this.list) for (const [s, F] of o.floors) {
            const lamp = this.lampOf(o, s);
            const burnt = o.D && o.D.burnt.size ? o.D : null;
            const vis = F.vis;
            for (const it of F.items) {
                if (it.hidden || (vis && it.room !== undefined && !vis[it.room])) continue;
                if (burnt) it.burnt = this.game.destruction.isBurnt(o.B, burnt, s, it.x, it.z);
                P.add(it, lamp);
            }
        }
        P.end();
        if (P.waiting) this.propsDirty = true;       // (some kinds of furniture were not made yet: they follow next frame)
    }

    fillDoors() {
        this.doorsDirty = false;
        const mesh = this.doorMesh, arr = mesh.instanceMatrix.array, col = mesh.instanceColor.array, lamp = mesh.geometry.attributes.aLamp.array;
        let n = 0;
        const put = (x, y, z, yaw, w, h, t, color, l) => {
            if (n >= DOORS) return;
            _q.setFromAxisAngle(_up, yaw);
            _m.compose(_p.set(x, y, z), _q, _s.set(w, h, t));
            _m.toArray(arr, n * 16);
            _c.setHex(color);
            col[n * 3] = _c.r; col[n * 3 + 1] = _c.g; col[n * 3 + 2] = _c.b;
            lamp[n] = l;
            n++;
        };
        for (const o of this.list) {
            if (!o.near) continue;
            const B = o.B, g = B.parts[0].g, l = this.lampOf(o, 0);
            for (const d of B.doors) {
                if (d.broken) continue;
                const w = d.a1 - d.a0, h = d.y1 - d.y0, y = g + d.y0;
                const th0 = Math.atan2(-d.tz, d.tx);
                const inX = -d.nx * WALL_T * 0.25, inZ = -d.nz * WALL_T * 0.25;
                const color = d.kind === 'roller' ? 0x7a8894 : d.kind === 'slide' ? 0x8c959b : d.kind === 'shopdoor' ? 0x2a3038 : 0x5a3a26;
                if (d.kind === 'roller') {
                    // rolls up from the bottom
                    const hh = h * (1 - 0.93 * d.open);
                    put(d.x - d.tx * w / 2 + inX, y + h - hh, d.z - d.tz * w / 2 + inZ, th0, w, hh, 0.07, color, l);
                } else if (d.kind === 'slide') {
                    const sl = d.open * (w / 2 - 0.3);
                    put(d.x - d.tx * (w / 2 + sl) + inX * 2, y, d.z - d.tz * (w / 2 + sl) + inZ * 2, th0, w / 2, h, 0.1, color, l);
                    put(d.x + d.tx * sl + inX * 2, y, d.z + d.tz * sl + inZ * 2, th0, w / 2, h, 0.1, color, l);
                } else {
                    // hinged, swinging inwards; two leaves when the doorway is wide
                    const two = w > 1.35, lw = two ? w / 2 : w;
                    const sg = Math.cos(th0 + 0.1) * -d.nx + -Math.sin(th0 + 0.1) * -d.nz > Math.cos(th0) * -d.nx + -Math.sin(th0) * -d.nz ? 1 : -1;
                    const ang = d.open * 1.5;
                    put(d.x - d.tx * w / 2 + inX, y, d.z - d.tz * w / 2 + inZ, th0 + sg * ang, lw, h, 0.05, color, l);
                    if (two) put(d.x + d.tx * w / 2 + inX, y, d.z + d.tz * w / 2 + inZ, th0 + Math.PI - sg * ang, lw, h, 0.05, color, l);
                }
            }
            // the doors between rooms (those of rooms that cannot be seen are left out)
            for (const [s, F] of o.floors) {
                const ls = this.lampOf(o, s);
                for (const q of F.portals) {
                    const d = q.door;
                    if (!d || d.broken) continue;
                    if (F.vis && !((q.a >= 0 && F.vis[q.a]) || (q.b >= 0 && F.vis[q.b]))) continue;
                    const w = d.a1 - d.a0, th0 = Math.atan2(-d.tz, d.tx);
                    put(d.x - d.tx * w / 2, d.base, d.z - d.tz * w / 2, th0 + (d.side || 1) * d.open * 1.45, w, 2.03, 0.04, 0xcbb898, ls);
                }
            }
        }
        mesh.count = n;
        mesh.visible = n > 0;
        mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; mesh.geometry.attributes.aLamp.needsUpdate = true;
    }

    // The camera stays inside the room the player is in.
    fixCamera(cam, rig) {
        const I = this.inside;
        if (!I || this.game.mode !== 'foot') return;
        const B = I.o.B, s = I.s;
        const D = I.o.D;
        if (D && D.cut >= 0 && s >= D.cut - 1) return;
        const top = (s + 1 < B.storeys.length ? B.storeys[s + 1].floor : B.top) - 0.42;
        const P = this.game.player.pos;
        if (P.y > B.top - 0.3) return;        // on the roof
        if (cam.position.y > top) { cam.position.y = top; if (rig && rig.pos) rig.pos.y = Math.min(rig.pos.y, top); }
        const p = B.parts[B.storeys[s].part], m = WALL_T + 0.12;
        cam.position.x = Math.max(p.x0 + m, Math.min(p.x1 - m, cam.position.x));
        cam.position.z = Math.max(p.z0 + m, Math.min(p.z1 - m, cam.position.z));
    }

    // Put the player on a storey of the building he is in (the lift).
    toStorey(o, s) {
        const B = o.B, L = liftSpot(B), pl = this.game.player;
        const y = s >= B.storeys.length ? B.top : B.storeys[s].floor;
        pl.place(L.x + L.nx * 0.95, y + 0.02, L.z + L.nz * 0.95, Math.atan2(L.nx, L.nz));
        this.game.rig.yaw = Math.atan2(L.nx, L.nz);
        this.inside = { o, s: Math.min(s, B.storeys.length - 1) };
        this.schedule(o);
    }
}

export { PROPS, usageOf };
