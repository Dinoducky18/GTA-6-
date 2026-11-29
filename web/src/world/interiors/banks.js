// Walk-in banks. The banks of the crime system (crime/places.js: a big shop-fronted building
// with its street door) get a real inside while the player is near one: one of the three
// layouts of banklayout.js (a branch, a mid-size bank, the central bank), finished by the
// bank's name, fitted into the building behind its street door, with a lower level for the
// vault. Far from every bank none of it exists: nothing is drawn, no collider, no work but a
// distance check twice a second.
//
// What it does while a bank is open:
//   - draws it (one mesh for the fixed parts, one for the glass, one per door leaf and the
//     round vault door), puts in its walls, counters, desks and cages as colliders, and takes
//     the building's own solid collider away (the general interiors system leaves it alone)
//   - the ground: the lobby's floor, the stairs down, the lower hall and the vault
//   - doors that open for whoever walks up to them and close behind them (staff doors locked
//     to the public until the manager's keycard is taken or a crew job is on; the vault door
//     opens when the vault is cracked, drilled or blown)
//   - routes through the rooms for the AI (the crew, the police, the staff): walk() of the
//     crew's tactics asks waypoint() for the next door on the way
//   - tellers, a guard, the manager and customers; a gun drawn or a shot inside and they put
//     their hands up, hide or run for the street
//   - the player alone: the keycard on the manager's desk, the cameras off in the security
//     room, the vault's time lock opened with the keycard, the cash cages emptied
//   - a crew job of "The Four" (crew4/) at the bank: adopt() moves the job's places inside
//     (the room to hold, the vault, the guards' posts, cover) so the crew use the real rooms
//
//   game.banks.list            the banks known so far: { place, name, kind, open }
//   game.banks.on              true while a bank is open (World.groundAt asks it then)
//   game.banks.open            the open banks
//   game.banks.openNear(x, z, kind)   open the bank nearest (x, z) now (tests)

import * as THREE from 'three';
import { makeLayout, LAYOUTS, FINISHES, depthOf, LOW } from './banklayout.js';
import { part, merge, BOX, hintedMaterial } from '../../core/geom.js';

const NEAR = 65, FAR = 95;
// a ray against an upright cylinder (centre cx, cz, radius r, from y0 to y1): the distance or -1
function rayCyl(ox, oy, oz, dx, dy, dz, cx, cz, r, y0, y1, maxT) {
    const fx = ox - cx, fz = oz - cz, a = dx * dx + dz * dz;
    if (a < 1e-9) return -1;
    const b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - r * r;
    if (c < 0) return -1;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return -1;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t < 0 || t > maxT) return -1;
    const y = oy + dy * t;
    return y >= y0 && y <= y1 ? t : -1;
}
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const COLORS = (F) => ({ wall: F.wall, counter: F.counter, rail: F.trim, steel: 0x7d838a });
const MATS = { wall: [0, 0.85, 0, 0], counter: [0, 0.5, 0, 0], rail: [0, 0.3, 0.9, 0], steel: [0, 0.35, 0.85, 0] };

export class Banks {
    constructor(game) {
        this.game = game;
        this.list = [];
        this.open = [];
        this.on = false;
        this.t = 0; this.scanT = 0;
        this.mat = hintedMaterial();
        this.glassMat = new THREE.MeshStandardMaterial({ color: 0xb8d8e8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false });
        this.stats = { opened: 0, closed: 0, buildMs: 0 };
        this.lowGoals = [];
    }

    // ------------------------------------------------------------------ which banks, which open
    scan() {
        const C = this.game.crimes, P = C && C.places;
        if (!P || !P.banks) return;
        for (const pl of P.banks) {
            if (!pl || !pl.box || this.list.some((b) => b.place === pl)) continue;
            this.list.push({ place: pl, name: pl.name || 'Bank', kind: null, open: null });
        }
    }
    update(dt) {
        const g = this.game;
        this.t += dt;
        this.scanT -= dt;
        if (this.scanT <= 0) {
            this.scanT = 0.5;
            this.scan();
            const P = g.playerPos();
            for (const b of this.list) {
                // (a job that adopted the bank and is no longer running lets it go)
                if (b.open && b.open.job && (!g.missions || g.missions.current !== b.open.job)) this.release(b.open);
                const d = Math.hypot(b.place.x - P.x, b.place.z - P.z);
                if (!b.open && d < NEAR) this.openBank(b);
                else if (b.open && d > FAR && !b.open.job) this.closeBank(b);
            }
        }
        for (const o of this.open) this.tick(o, dt);
    }
    openNear(x, z, kind) {
        this.scan();
        let best = null, bd = 1e9;
        for (const b of this.list) { const d = Math.hypot(b.place.x - x, b.place.z - z); if (d < bd) { bd = d; best = b; } }
        if (!best) return null;
        if (best.open && kind && best.open.L.kind !== kind) this.closeBank(best);
        return best.open || this.openBank(best, kind);
    }
    // the layout by the size of the building (the biggest that fits behind the door) unless asked
    kindFor(b, box) {
        if (b.kind) return b.kind;
        const want = /central|reserve|national/i.test(b.name) ? 'central' : null;
        for (const k of want ? ['central', 'mid', 'branch'] : ['mid', 'branch']) {
            if (LAYOUTS[k].W <= box.along + 0.2 && depthOf(k) <= box.depth + 0.2) return k;
        }
        return 'branch';
    }

    // ------------------------------------------------------------------ opening a bank
    openBank(b, kind) {
        const g = this.game, pl = b.place, bx = pl.box;
        const t0 = performance.now();
        const ol = Math.hypot(pl.out.x, pl.out.z) || 1;
        const out = { x: pl.out.x / ol, z: pl.out.z / ol }, n = { x: -out.x, z: -out.z }, t = { x: n.z, z: -n.x };
        // the street wall's face at the door, and the box behind it along the wall and inwards
        const wall = pl.wall || { x: pl.x, z: pl.z };
        const fx = wall.x - out.x * 0.55, fz = wall.z - out.z * 0.55;
        let a0 = 1e9, a1 = -1e9, dep = 0;
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const cx = bx.x + sx * bx.w / 2 - fx, cz = bx.z + sz * bx.d / 2 - fz;
            const a = cx * t.x + cz * t.z, v = cx * n.x + cz * n.z;
            a0 = Math.min(a0, a); a1 = Math.max(a1, a); dep = Math.max(dep, v);
        }
        const box = { along: a1 - a0, depth: dep - 0.25 };
        kind = kind || this.kindFor(b, box);
        const W = LAYOUTS[kind].W;
        // the door's place in the layout so that the layout keeps inside the building where it can
        let ud = Math.min(-W / 2 - a0 - 0.25, Math.max(W / 2 - a1 + 0.25, 0));
        if (box.along < W) ud = (-(a0 + a1) / 2);
        const F = FINISHES[Math.floor(hash(b.name) * FINISHES.length)];
        const L = makeLayout(kind, ud, F);
        ud = L.ud;
        const floorY = Number.isFinite(pl.y) ? pl.y : g.world.groundAt(pl.x, pl.z, 500);
        // the layout's origin: v = 0 a hand's breadth inside the face, u = 0 at -ud from the door
        const O = { x: fx + n.x * 0.12 - t.x * ud, z: fz + n.z * 0.12 - t.z * ud };
        const o = { b, L, kind, F, O, n, t, out, floorY, cols: [], doors: [], people: [], job: null, keycard: false, camsOff: false, vaultOpen: 0, vaultWant: 0, alarm: 0, calmT: 0, cash: [], spent: false };
        o.toW = (u, v) => ({ x: O.x + t.x * u + n.x * v, z: O.z + t.z * u + n.z * v });
        o.toL = (x, z) => { const dx = x - O.x, dz = z - O.z; return { u: dx * t.x + dz * t.z, v: dx * n.x + dz * n.z }; };
        o.at = (q) => { const w = o.toW(q[0], q[1]); return { x: w.x, z: w.z, y: floorY + (q[2] || 0) }; };
        // the box round it all (the ground query's quick test)
        const c0 = o.toW(L.uL - 1, -2), c1 = o.toW(L.uR + 1, L.D + 1);
        o.x0 = Math.min(c0.x, c1.x); o.x1 = Math.max(c0.x, c1.x); o.z0 = Math.min(c0.z, c1.z); o.z1 = Math.max(c0.z, c1.z);
        this.build(o);
        // the building's own solid collider out of the way; the general interiors leave this building alone
        const I = g.interiors;
        if (I && I.reg) {
            o.regId = I.reg.at(bx.x, bx.z);
            if (o.regId >= 0) { I.claimed = I.claimed || new Set(); I.claimed.add(o.regId); const op = I.open.get(o.regId); if (op) I.close(op); }
            this.hideSolid(o);
            this.openFacade(o);
        }
        for (const q of L.spots.cages) o.cash.push({ q, taken: false, sum: Math.round((kind === 'central' ? 90000 : kind === 'mid' ? 38000 : 16000) * (0.8 + hash(b.name + q[0]) * 0.5) / 100) * 100 });
        for (const q of L.spots.gold) o.cash.push({ q, taken: false, gold: true, sum: 60000 });
        b.open = o; b.kind = kind;
        this.open.push(o);
        this.on = true;
        this.people(o);
        this.stats.opened++;
        this.stats.buildMs = Math.max(this.stats.buildMs, performance.now() - t0);
        return o;
    }
    hideSolid(o) {
        const I = this.game.interiors, bx = o.b.place.box;
        const c = I.reg.colliderOf(bx, bx.y0 + (bx.bury || 0));
        if (c && c.alive) { c.alive = false; o.solid = c; }
    }
    closeBank(b) {
        const o = b.open, g = this.game;
        if (!o) return;
        this.release(o);
        for (const p of o.people) if (p.actor && g.people) g.people.release(p.actor);
        o.people.length = 0;
        const C = g.world.colliders;
        for (const c of o.cols) C.remove(c);
        for (const d of o.doors) if (d.col) C.remove(d.col);
        g.scene.remove(o.group);
        o.group.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
        this.closeFacade(o);
        if (o.solid && !o.solid.removed) o.solid.alive = true;
        const I = g.interiors;
        if (I && I.claimed && o.regId >= 0) I.claimed.delete(o.regId);
        b.open = null;
        this.open.splice(this.open.indexOf(o), 1);
        this.on = this.open.length > 0;
        this.stats.closed++;
    }

    // ------------------------------------------------------------------ the street facade's opening
    // SBS round 12b (owner's decision): the city draws the bank's building as one box whose shader
    // paints the doors and windows, so an open street door showed a painted wall behind it. While the
    // bank is open that box leaves the city's mesh (interiors.hideBox: the same way an opened building
    // of the general interiors leaves it) and the same box is drawn here, with the same facade
    // material and the same numbers for its look, but with a real opening at the bank's street door
    // (1.9 m wide, 2.2 m high, as the doorway of the lobby's wall): the lobby is seen from the street.
    // Every other building, and this one once the bank closes, stays as the city draws it.
    openFacade(o) {
        const g = this.game, I = g.interiors, pl = o.b.place;
        if (!I || !I.reg || !I.facadeMat || !I.hideBox || o.regId < 0) return;
        const B = I.reg.get(o.regId);
        if (!B || !B.parts) return;
        const wall = pl.wall || { x: pl.x, z: pl.z };
        // the part whose box holds the door's wall, and the face the door is in
        let p = null;
        for (const q of B.parts) { const b = q.b; if (!b.rot && Math.abs(wall.x - b.x) <= b.w / 2 + 0.8 && Math.abs(wall.z - b.z) <= b.d / 2 + 0.8) { p = q; break; } }
        if (!p) return;
        const b = p.b, out = o.out;
        const FN = [[0, -1], [1, 0], [0, 1], [-1, 0]], FT = [[1, 0], [0, 1], [-1, 0], [0, -1]];
        let f = 0, bd = -2;
        for (let k = 0; k < 4; k++) { const d = FN[k][0] * out.x + FN[k][1] * out.z; if (d > bd) { bd = d; f = k; } }
        const Wf = f === 0 || f === 2 ? b.w : b.d;
        const a = (wall.x - b.x) * FT[f][0] + (wall.z - b.z) * FT[f][1] + Wf / 2;
        const h = b.h, bury = b.bury || 0, W = b.w, Dp = b.d;
        const top = h - bury;
        const y0 = Math.max(-bury, o.floorY - (b.y0 + bury) - 0.05), y1 = o.floorY - (b.y0 + bury) + 2.2;
        const a0 = Math.max(0.05, a - 0.95), a1 = Math.min(Wf - 0.05, a + 0.95);
        if (a1 - a0 < 1 || y1 > top - 0.2) return;
        // (positions in the unit box the facade shader expects, as world/interiors/shell.js makes them)
        const pos = [], nor = [], idx = [];
        const vert = (ff, aa, y) => {
            const ly = (y + bury) / h;
            let lx, lz;
            if (ff === 0) { lx = aa / W - 0.5; lz = -0.5; } else if (ff === 1) { lx = 0.5; lz = aa / Dp - 0.5; } else if (ff === 2) { lx = -(aa / W - 0.5); lz = 0.5; } else { lx = -0.5; lz = -(aa / Dp - 0.5); }
            pos.push(lx, ly, lz); nor.push(FN[ff][0], 0, FN[ff][1]);
            return pos.length / 3 - 1;
        };
        const quad = (ff, q0, q1, z0, z1) => {
            if (q1 - q0 < 0.004 || z1 - z0 < 0.004) return;
            const v = vert(ff, q0, z0); vert(ff, q0, z1); vert(ff, q1, z1); vert(ff, q1, z0);
            idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
        };
        for (let ff = 0; ff < 4; ff++) {
            const wf = ff === 0 || ff === 2 ? W : Dp;
            if (ff !== f) { quad(ff, 0, wf, -bury, top); continue; }
            quad(ff, 0, a0, -bury, top); quad(ff, a1, wf, -bury, top);
            quad(ff, a0, a1, -bury, y0); quad(ff, a0, a1, y1, top);
        }
        { const v = pos.length / 3; pos.push(-0.5, 1, -0.5, -0.5, 1, 0.5, 0.5, 1, 0.5, 0.5, 1, -0.5); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); idx.push(v, v + 1, v + 2, v, v + 2, v + 3); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
        geo.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.9);
        const industrial = p.geom && (p.geom.type === 2 || p.geom.type === 3 || p.geom.type === 4);
        geo.setAttribute('aBox', new THREE.InstancedBufferAttribute(new Float32Array([b.style, b.seed, (b.flags & 1) | (industrial ? 2 : 0), bury]), 4));
        geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array([b.tint ?? 1]), 1));
        const mesh = new THREE.InstancedMesh(geo, I.facadeMat, 1);
        const M = new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y0, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.h, b.d));
        mesh.setMatrixAt(0, M);
        mesh.frustumCulled = false; mesh.castShadow = !!g.settings.shadows; mesh.receiveShadow = true;
        mesh.name = 'bank:facade';
        mesh.raycast = () => {};
        g.scene.add(mesh);
        I.hideBox(b);
        o.facade = { mesh, b, f, a0, a1 };
        this.stats.facades = (this.stats.facades || 0) + 1;
    }
    closeFacade(o) {
        const F = o.facade, I = this.game.interiors;
        if (!F) return;
        this.game.scene.remove(F.mesh);
        F.mesh.geometry.dispose();
        if (I && I.showBox) I.showBox(F.b);
        o.facade = null;
    }

    // ------------------------------------------------------------------ the geometry and the colliders
    build(o) {
        const g = this.game, L = o.L, F = o.F, Y = o.floorY;
        const grp = new THREE.Group(); grp.name = 'bank:' + o.b.name;
        grp.position.set(o.O.x, Y, o.O.z);
        grp.rotation.y = Math.atan2(o.n.x, o.n.z);
        const solid = [], glass = [];
        const col = COLORS(F);
        const C = g.world.colliders;
        const addCol = (u0, u1, v0, v1, y0, y1, kind) => {
            const a = o.toW(u0, v0), b = o.toW(u1, v1);
            const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
            o.cols.push(C.addBox((x0 + x1) / 2, (z0 + z1) / 2, Math.max(0.04, (x1 - x0) / 2), Math.max(0.04, (z1 - z0) / 2), Y + y0, Y + y1, { kind: kind || 'wall', bank: true }));
        };
        for (const w of L.walls) {
            const cu = (w.u0 + w.u1) / 2, cv = (w.v0 + w.v1) / 2, cy = (w.y0 + w.y1) / 2;
            if (w.kind === 'glass') glass.push(part(BOX, 0xffffff, cu, cy, cv, 0, 0, 0, null, w.u1 - w.u0, w.y1 - w.y0, w.v1 - w.v0));
            else solid.push(part(BOX, col[w.kind] || F.wall, cu, cy, cv, 0, 0, 0, MATS[w.kind] || MATS.wall, w.u1 - w.u0, w.y1 - w.y0, w.v1 - w.v0));
            addCol(w.u0, w.u1, w.v0, w.v1, w.y0, w.y1, w.kind);
        }
        for (const p of L.parts) {
            if (!p.skip && p.w > 0) solid.push(part(BOX, p.color, p.u, p.y, p.v, 0, 0, p.rotZ || 0, p.mat, p.w, p.h, p.d));
            if (p.collide) addCol(p.u - p.w / 2, p.u + p.w / 2, p.v - p.d / 2, p.v + p.d / 2, p.y - p.h / 2, p.y + p.h / 2, 'prop');
        }
        // the building's own outer walls, as colliders, wherever the bank's rooms do not take their place
        // (its one solid collider is switched off: without these the empty rest of a big building could be
        // walked into from the street)
        {
            const bx = o.b.place.box, X0 = bx.x - bx.w / 2, X1 = bx.x + bx.w / 2, Z0 = bx.z - bx.d / 2, Z1 = bx.z + bx.d / 2;
            const a = o.toW(L.uL - 0.1, -0.4), b = o.toW(L.uR + 0.1, L.D + 0.1);
            const rx0 = Math.min(a.x, b.x), rx1 = Math.max(a.x, b.x), rz0 = Math.min(a.z, b.z), rz1 = Math.max(a.z, b.z);
            const y0 = Y + LOW - 0.2, y1 = Y + Math.max(4, (bx.h || 6) - 0.5);
            const cut = (lo, hi, c0, c1) => (c1 <= lo || c0 >= hi ? [[lo, hi]] : [[lo, c0], [c1, hi]].filter(([p, q]) => q - p > 0.2));
            for (const X of [X0, X1]) for (const [p, q] of (X >= rx0 && X <= rx1 ? cut(Z0, Z1, rz0, rz1) : [[Z0, Z1]])) o.cols.push(C.addBox(X, (p + q) / 2, 0.15, (q - p) / 2, y0, y1, { kind: 'wall', bank: true }));
            for (const Z of [Z0, Z1]) for (const [p, q] of (Z >= rz0 && Z <= rz1 ? cut(X0, X1, rx0, rx1) : [[X0, X1]])) o.cols.push(C.addBox((p + q) / 2, Z, (q - p) / 2, 0.15, y0, y1, { kind: 'wall', bank: true }));
        }
        // the keycard: the last part of the fixed mesh (SBS round 12b: no mesh of its own, so the street
        // facade's opening below costs no extra draw call); taken, its corners are folded to a point
        const kc = L.spots.keycard;
        const kp = part(BOX, 0xe8f0ff, kc[0], kc[2] + 0.005, kc[1], 0, 0.4, 0, [0, 0.3, 0, 0.6], 0.09, 0.01, 0.055);
        solid.push(kp);
        const m = new THREE.Mesh(merge(solid), this.mat);
        m.name = 'bank:fixed'; m.receiveShadow = false; m.castShadow = false;
        grp.add(m);
        const kn = kp.attributes.position.count, kpos = m.geometry.attributes.position;
        o.keyMesh = { set visible(v) { if (v) return; const a = kpos.array, i0 = (kpos.count - kn) * 3; for (let i = i0 + 3; i < a.length; i++) a[i] = a[i0 + (i - i0) % 3]; kpos.needsUpdate = true; this._v = false; }, get visible() { return this._v !== false; } };
        if (glass.length) { const gm = new THREE.Mesh(merge(glass), this.glassMat); gm.name = 'bank:glass'; gm.renderOrder = 2; grp.add(gm); }
        // the doors
        for (const d of L.doors) o.doors.push(this.door(o, d, grp));
        o.group = grp;
        g.scene.add(grp);
        grp.traverse((q) => { if (q.isMesh) q.raycast = () => {}; });
    }
    // A door: its leaf (or two, or the vault's round door) on a hinge, opening away from the street side.
    door(o, d, grp) {
        const F = o.F, parts = [];
        const leaf = new THREE.Group();
        const alongU = d.along === 'u';
        const w = d.double ? d.w / 2 : d.w, h = d.vault ? 0 : d.low ? 1.05 : 2.15;
        const mk = (sign) => {
            const pv = new THREE.Group();
            const hu = alongU ? d.u - sign * d.w / 2 : d.u, hv = alongU ? d.v : d.v - sign * d.w / 2;
            pv.position.set(hu, (d.lvl < 0 ? LOW : 0), hv);
            const ps = [];
            if (d.vault) {
                // the round vault door: a thick steel disc with a rim, the wheel, the bolts; hinged on its edge
                const r = 1.15;
                const cyl = new THREE.CylinderGeometry(r, r, 0.42, 28);
                ps.push(part(cyl, 0x9aa0a7, 0, 1.25, sign * r, 0, 0, Math.PI / 2, [0, 0.25, 0.95, 0]));
                ps.push(part(new THREE.CylinderGeometry(r * 0.82, r * 0.82, 0.46, 24), 0x7f868e, 0, 1.25, sign * r, 0, 0, Math.PI / 2, [0, 0.3, 0.95, 0]));
                ps.push(part(new THREE.TorusGeometry(0.42, 0.05, 6, 20), 0xc9ced4, -0.26, 1.25, sign * r, 0, Math.PI / 2, 0, [0, 0.2, 1, 0]));
                for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; ps.push(part(BOX, 0xc9ced4, -0.26, 1.25 + Math.sin(a) * 0.21, sign * r + Math.cos(a) * 0.21, 0, 0, 0, [0, 0.2, 1, 0], 0.04, 0.05, 0.05)); }
                for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; ps.push(part(BOX, 0xd8dde2, 0, 1.25 + Math.sin(a) * r * 0.92, sign * r + Math.cos(a) * r * 0.92, 0, 0, 0, [0, 0.2, 1, 0], 0.5, 0.09, 0.09)); }
            } else if (alongU) {
                ps.push(part(BOX, d.glass ? 0x30343a : F.wood, sign * w / 2, h / 2, 0, 0, 0, 0, d.glass ? [0, 0.3, 0.8, 0] : [0, 0.55, 0, 0], w - 0.02, h, d.glass ? 0.05 : 0.045));
                if (d.glass) ps.push(part(BOX, 0x9fc3d6, sign * w / 2, h / 2 + 0.1, 0.0, 0, 0, 0, [0, 0.05, 0.2, 0.05], w - 0.14, h - 0.35, 0.056));
                ps.push(part(BOX, F.trim, sign * (w - 0.12), 1.0, 0.06, 0, 0, 0, [0, 0.25, 0.9, 0], 0.03, 0.3, 0.04));
            } else {
                ps.push(part(BOX, F.wood, 0, h / 2, sign * w / 2, 0, 0, 0, [0, 0.55, 0, 0], 0.045, h, w - 0.02));
                ps.push(part(BOX, F.trim, 0.06, 1.0, sign * (w - 0.12), 0, 0, 0, [0, 0.25, 0.9, 0], 0.04, 0.3, 0.03));
            }
            const mesh = new THREE.Mesh(merge(ps), this.mat);
            pv.add(mesh); leaf.add(pv);
            return pv;
        };
        const pivots = d.double ? [mk(1), mk(-1)] : [mk(1)];
        grp.add(leaf);
        const c = o.toW(d.u, d.v);
        return { ...d, x: c.x, z: c.z, y: o.floorY + (d.lvl < 0 ? LOW : 0), pivots, open: 0, want: 0, nearT: 0, col: null, locked: d.lock === 'staff' || d.lock === 'vault', o };
    }
    setDoorCol(o, d) {
        const C = this.game.world.colliders;
        const shut = d.open < 0.25;
        if (shut && !d.col) {
            const half = d.w / 2;
            const a = d.along === 'u' ? o.toW(d.u - half, d.v - 0.06) : o.toW(d.u - (d.vault ? 0.45 : 0.06), d.v - half);
            const b = d.along === 'u' ? o.toW(d.u + half, d.v + 0.06) : o.toW(d.u + (d.vault ? 0.45 : 0.06), d.v + half);
            const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
            d.col = C.addBox((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, d.y, d.y + (d.low ? 1.1 : d.vault ? 2.4 : 2.2), { kind: d.vault ? 'vault' : 'door', bank: true });
        } else if (!shut && d.col) { C.remove(d.col); d.col = null; }
    }

    // ------------------------------------------------------------------ the ground
    // Called by World.groundAt while a bank is open (h: what is under (x, z) without it).
    groundAt(x, z, y, h) {
        for (let i = 0; i < this.open.length; i++) {
            const o = this.open[i];
            if (x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1) continue;
            const L = o.L, dx = x - o.O.x, dz = z - o.O.z;
            const u = dx * o.t.x + dz * o.t.z, v = dx * o.n.x + dz * o.n.z;
            if (u < L.uL - 0.1 || u > L.uR + 0.1 || v < -0.1 || v > L.D + 0.1) continue;
            const Y = o.floorY, S = L.stair;
            if (u <= S.u0 + 0.05 && u >= S.u1 - 0.6 && v >= S.v0 && v <= S.v1) {
                const ramp = Y + LOW * Math.max(0, Math.min(1, (S.u0 - u) / (S.u0 - S.u1)));
                return ramp <= y + 1.0 ? ramp : Y + LOW;
            }
            if (y < Y - 1.2 && (this.inRect(L.hall, u, v) || this.inRect(L.vaultRoom, u, v) || this.inRect(L.lowSpan, u, v))) return Y + LOW;
            return Y;
        }
        return h;
    }
    inRect(r, u, v, pad = 0) { return u >= r.u0 - pad && u <= r.u1 + pad && v >= r.v0 - pad && v <= r.v1 + pad; }
    // Which room of an open bank (x, y, z) is in: { o, room } or null (outside every open bank).
    roomAt(x, z, y) {
        for (const o of this.open) {
            if (x < o.x0 - 3 || x > o.x1 + 3 || z < o.z0 - 3 || z > o.z1 + 3) continue;
            const q = o.toL(x, z), lvl = y < o.floorY - 1.6 ? -1 : 0;
            for (const r of o.L.rooms) if (r.lvl === lvl && this.inRect(r, q.u, q.v, 0.05)) return { o, room: r.id };
            if (lvl === 0 && q.v < 0.1) return { o, room: 'out' };
            if (lvl === 0 && (q.u < o.L.uL || q.u > o.L.uR || q.v > o.L.D)) return { o, room: 'out' };
            // (in a wall, a doorway or under the counter: the nearest room of that level)
            let best = lvl < 0 ? 'hall' : 'lobby', bd = 1e9;
            for (const r of o.L.rooms) { if (r.lvl !== lvl) continue; const d = Math.hypot(Math.max(r.u0 - q.u, 0, q.u - r.u1), Math.max(r.v0 - q.v, 0, q.v - r.v1)); if (d < bd) { bd = d; best = r.id; } }
            return { o, room: best };
        }
        return null;
    }
    // May someone be put at (x, y, z) near the player (the crew's unstuck move)? Not outside a bank's walls
    // while the player is inside it, nor on the other level.
    sameSide(x, z, y, P) {
        const rp = this.roomAt(P.x, P.z, P.y), rc = this.roomAt(x, z, y);
        const inP = rp && rp.room !== 'out', inC = rc && rc.room !== 'out';
        if (!inP && !inC) return true;
        return !!(inP && inC && rp.o === rc.o && (P.y < rp.o.floorY - 1.6) === (y < rc.o.floorY - 1.6));
    }
    // Is the player inside an open bank?
    playerIn() {
        const P = this.game.playerPos();
        const r = this.roomAt(P.x, P.z, P.y);
        return r && r.room !== 'out' ? r : null;
    }

    // ------------------------------------------------------------------ routes for the AI
    // The next point on the way from b (x, y, z) to (gx, gz) through the rooms of an open bank, or
    // null when they are in the same room (or no bank is involved). The goal's level: one of the
    // places below (lowGoals) is on the lower level, any other on the ground floor.
    waypoint(b, gx, gz) {
        const rb = this.roomAt(b.x, b.z, b.y);
        let low = false;
        for (const p of this.lowGoals) if (Math.abs(p.x - gx) < 1.2 && Math.abs(p.z - gz) < 1.2) { low = true; break; }
        const o = rb ? rb.o : null;
        const og = o || this.open.find((q) => gx > q.x0 - 3 && gx < q.x1 + 3 && gz > q.z0 - 3 && gz < q.z1 + 3);
        if (!og) return null;
        const a = rb ? rb.room : 'out';
        const rg = this.roomAt(gx, gz, low ? og.floorY + LOW : og.floorY + 0.5);
        const z = rg && rg.o === og ? rg.room : 'out';
        // CREW AI (round 12): both outside, with the building between: round its corner first
        if (a === 'out' && z === 'out') return this.around(og, b, gx, gz);
        if (a === z) return null;
        // the rooms joined by the ways (the vault only when its door is open), breadth first
        const N = og.L.nav, prev = new Map([[a, null]]), queue = [a];
        while (queue.length) {
            const c = queue.shift();
            if (c === z) break;
            for (const e of N) {
                if (e.door === 'vault' && og.vaultOpen < 0.6) continue;
                const nx = e.a === c ? e.b : e.b === c ? e.a : null;
                if (nx && !prev.has(nx)) { prev.set(nx, { from: c, e }); queue.push(nx); }
            }
        }
        if (!prev.has(z)) return null;
        let step = z;
        while (prev.get(step) && prev.get(step).from !== a) step = prev.get(step).from;
        const link = prev.get(step);
        if (!link) return null;
        const pts = link.e.a === a ? link.e.pts : link.e.pts.slice().reverse();
        // along the way's points: the stretch nearest the walker, then the far end of that stretch
        // (or its near end while the walker has not yet come up to the first point)
        const q = og.toL(b.x, b.z);
        let k = 1, bd = 1e9, bt = 0;
        for (let i = 0; i + 1 < pts.length; i++) {
            const au = pts[i][0], av = pts[i][1], du = pts[i + 1][0] - au, dv = pts[i + 1][1] - av, l2 = du * du + dv * dv || 1;
            const t = ((q.u - au) * du + (q.v - av) * dv) / l2, tc = Math.max(0, Math.min(1, t));
            const d = Math.hypot(au + du * tc - q.u, av + dv * tc - q.v);
            if (d <= bd + 0.05) { bd = Math.min(bd, d); k = i + 1; bt = t; }          // (a tie at a corner: the later stretch)
        }
        // (off the stretch's line, or not yet at its start: to its start first, never across a corner)
        if ((bd > 0.4 || bt <= 0.02) && Math.hypot(pts[k - 1][0] - q.u, pts[k - 1][1] - q.v) > 0.3) k = k - 1;
        if (k < pts.length - 1 && Math.hypot(pts[k][0] - q.u, pts[k][1] - q.v) < 0.2) k++;
        // CREW AI (round 12): outside, beside or behind the building, the street door is round a corner
        // (the straight line ran into the side wall: a crew member bagging got stuck there)
        // (checked against the way's first point, the one in the street: the doorway itself is inside the walls)
        if (a === 'out') { const w0 = og.toW(pts[0][0], pts[0][1]); const c = this.around(og, b, w0.x, w0.z); if (c) return c; }
        const w = og.toW(pts[k][0], pts[k][1]);
        // (a door on the way that is shut opens for them)
        if (link.e.door) { const d = og.doors.find((x) => x.id === link.e.door); if (d && Math.hypot(d.x - b.x, d.z - b.z) < 2.6 && (d.id !== 'vault')) { d.want = 1; d.nearT = 2.5; } }
        return { x: w.x, z: w.z };
    }

    // CREW AI (round 12): from b outside the bank to (gx, gz): null if the straight line clears the
    // building, else the corner of the building (1.4 m out from it) to go to first: the one that
    // can be walked to straight and makes the way shortest
    around(og, b, gx, gz) {
        const L = og.L, q = og.toL(b.x, b.z), t = og.toL(gx, gz);
        const u0 = L.uL + 0.05, u1 = L.uR - 0.05, v0 = 0.05, v1 = L.D - 0.05;
        const hits = (au, av, bu, bv) => {
            // (Liang-Barsky: does the segment cross the rectangle?)
            let t0 = 0, t1 = 1;
            const du = bu - au, dv = bv - av;
            for (const [p, qq] of [[-du, au - u0], [du, u1 - au], [-dv, av - v0], [dv, v1 - av]]) {
                if (Math.abs(p) < 1e-9) { if (qq < 0) return false; continue; }
                const r = qq / p;
                if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
            }
            return t0 < t1;
        };
        if (t.u > u0 && t.u < u1 && t.v > v0 && t.v < v1) return null;          // (a goal inside the walls: the doors' ways, not this)
        if (q.v < 0.3 && q.u > L.uL - 0.5 && q.u < L.uR + 0.5) return null;          // (in front of the building: the street door is straight ahead)
        if (!hits(q.u, q.v, t.u, t.v)) return null;
        const m = 1.4, cs = [[L.uL - m, -m], [L.uR + m, -m], [L.uL - m, L.D + m], [L.uR + m, L.D + m]];
        let best = null, bd = 1e9, near = null, nd = 1e9;
        for (const c of cs) {
            if (Math.hypot(c[0] - q.u, c[1] - q.v) < 0.6) continue;          // (at this corner already: the next one)
            const d1 = Math.hypot(c[0] - q.u, c[1] - q.v);
            if (hits(q.u, q.v, c[0], c[1])) continue;
            if (d1 < nd) { nd = d1; near = c; }
            if (hits(c[0], c[1], t.u, t.v)) continue;
            const d = d1 + Math.hypot(t.u - c[0], t.v - c[1]);
            if (d < bd) { bd = d; best = c; }
        }
        const c = best || near;
        if (!c) return null;
        this.stats.around = (this.stats.around || 0) + 1;
        const w = og.toW(c[0], c[1]);
        return { x: w.x, z: w.z };
    }

    // ------------------------------------------------------------------ every frame, an open bank
    tick(o, dt) {
        const g = this.game, P = g.playerPos();
        if (o.solid === undefined || (this.t % 1 < dt && this.game.interiors)) { if (!o.solid || !o.solid.removed) this.hideSolid(o); }
        // the doors: who is near (the player, the crew, the police, the hostages, the staff)
        o.doorT = (o.doorT || 0) - dt;
        if (o.doorT <= 0) {
            o.doorT = 0.1;
            const who = o._who || (o._who = []);
            who.length = 0;
            who.push({ x: P.x, z: P.z, y: P.y, player: true });
            const F = g.four;
            if (F) { for (const m of F.squad.mates) if (!m.car && !m.out) who.push(m); for (const f of F.foes.list) if (f.alive) who.push(f); }
            for (const p of o.people) if (p.state !== 'gone' && !p.dead) who.push(p);
            for (const d of o.doors) {
                if (d.vault) continue;
                let near = false;
                for (const w of who) {
                    if (Math.abs((w.y || 0) - d.y) > 1.6) continue;
                    if (Math.hypot(w.x - d.x, w.z - d.z) > 1.7) continue;
                    if (d.locked && w.player && !o.keycard && !o.job) continue;
                    near = true; break;
                }
                if (near) { d.want = 1; d.nearT = 2.5; }
                else if ((d.nearT -= 0.1) <= 0) d.want = 0;
            }
        }
        for (const d of o.doors) {
            const want = d.vault ? o.vaultWant : d.want;
            const sp = d.vault ? 0.25 : 2.2;
            if (d.open !== want) {
                d.open = want > d.open ? Math.min(want, d.open + dt * sp) : Math.max(want, d.open - dt * sp);
                const ang = d.open * (d.vault ? 1.75 : 1.5);
                for (let k = 0; k < d.pivots.length; k++) d.pivots[k].rotation.y = (k ? -1 : 1) * ang * (d.along === 'u' ? 1 : -1);
            }
            this.setDoorCol(o, d);
        }
        o.vaultOpen = o.doors.find((d) => d.vault).open;
        this.crowd(o, dt);
        if (!o.job) this.interact(o, dt);
    }

    // ------------------------------------------------------------------ the staff and the customers
    people(o) {
        const g = this.game, pe = g.people, L = o.L;
        if (!pe || !pe.actor || o.job) return;
        const add = (q, role, yaw) => {
            const w = o.at(q);
            const p = { role, x: w.x, z: w.z, y: w.y, yaw, home: { x: w.x, z: w.z }, state: 'idle', t: Math.random() * 3, actor: null };
            const look = role === 'teller' || role === 'manager' ? { ...(pe.lookAt ? pe.lookAt(w.x, w.z) : {}), shirt: 0xe9eef2, pants: 0x1e2430, sleeves: 1, shorts: false } : role === 'guard' ? { ...(pe.lookAt ? pe.lookAt(w.x, w.z) : {}), shirt: 0x2a3446, pants: 0x161b25, hat: 0x161b25, sleeves: 1, shorts: false } : (pe.lookAt ? pe.lookAt(w.x, w.z) : {});
            try { p.actor = pe.actor(look); p.actor.update = (dt) => this.pose(o, p, dt); } catch (e) { p.actor = null; }
            o.people.push(p);
            return p;
        };
        const inYaw = Math.atan2(o.n.x, o.n.z), outYaw = inYaw + Math.PI;
        for (const q of L.spots.tellers) add([q[0], q[1], 0], 'teller', outYaw);
        add(L.spots.guard, 'guard', outYaw + 0.6);
        add(L.spots.manager, 'manager', Math.atan2(o.t.x, o.t.z));
        const n = { branch: 4, mid: 5, central: 7 }[o.kind];
        for (let k = 0; k < n && k < L.spots.customers.length; k++) add(L.spots.customers[k], 'customer', k < 3 ? inYaw : inYaw + (k % 2 ? 1.2 : -1.2));
    }
    // What sets them off: a gun pointed inside, a shot within 25 m, an alarm of the bank's own
    crowd(o, dt) {
        const g = this.game, W = g.weapons, P = g.playerPos();
        if (o.job || !o.people.length) return;
        const inside = !!this.playerIn();
        const near = Math.hypot(P.x - o.b.place.x, P.z - o.b.place.z) < 25;
        const threat = (inside && W && W.armed && W.armed() && W.aim > 0.5) || (near && W && g.realTime - W.lastShot < 0.4) || o.alarm > 0;
        if (threat) { o.calmT = 45; if (!o.scared) this.scare(o); }
        else if (o.scared && (o.calmT -= dt) <= 0) { o.scared = false; for (const p of o.people) if (p.state !== 'gone' && !p.dead && !(p.hurtT > 0)) { p.state = 'back'; } }
    }
    scare(o) {
        o.scared = true;
        this.stats.scares = (this.stats.scares || 0) + 1;
        const L = o.L, hides = L.spots.hide.map((q) => o.at(q));
        let k = 0;
        for (const p of o.people) {
            if (p.state === 'gone' || p.dead || p.hurtT > 0) continue;
            const r = hash(o.b.name + k++ + this.stats.scares);
            if (p.role === 'teller' || p.role === 'manager') { p.state = 'cower'; continue; }
            if (p.role === 'guard') { p.state = 'hands'; p.t = 0; continue; }
            if (r < 0.4) { p.state = 'hands'; p.t = 0; }
            else if (r < 0.72) { p.state = 'run'; p.goal = o.at(L.spots.exit); }
            else { let best = hides[0], bd = 1e9; for (const h of hides) { const d = Math.hypot(h.x - p.x, h.z - p.z); if (d < bd) { bd = d; best = h; } } p.state = 'hide'; p.goal = best; }
        }
    }
    pose(o, p, dt) {
        const a = p.actor, fig = a.fig, an = a.anim, g = this.game;
        if (p.state === 'gone') { fig.visible = false; return; }
        if (this.hurtPose(p, dt)) return;
        fig.visible = true; fig.detail = 1; fig.parent = null;
        p.t += dt;
        const go = (tx, tz, sp) => {
            // (through the bank's doors by its own routes, as the crew walk)
            let gx = tx, gz = tz;
            const w = this.waypoint(p, tx, tz);
            if (w) { gx = w.x; gz = w.z; }
            const dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz);
            if (d < 0.3 && !w) return true;
            const s = Math.min(d, sp * dt);
            p.x += dx / (d || 1) * s; p.z += dz / (d || 1) * s; p.yaw = Math.atan2(dx, dz);
            p.y = g.world.groundAt(p.x, p.z, p.y + 1);
            an.move(sp, dt, sp > 2.5);
            return false;
        };
        if (p.state === 'run') {
            an.playUpperBody('panic');
            if (go(p.goal.x, p.goal.z, 3.6)) { p.state = 'gone'; this.stats.fled = (this.stats.fled || 0) + 1; }
        } else if (p.state === 'hide') {
            if (go(p.goal.x, p.goal.z, 3.2)) { p.state = 'cower'; }
            else an.playUpperBody('panic');
        } else if (p.state === 'hands') {
            an.play('stand', {}, 0.2); an.playUpperBody('handsup');
            if (p.t > 2.5) p.state = 'cower';
        } else if (p.state === 'cower') {
            an.play('cower', {}, 0.3); an.playUpperBody(null);
        } else if (p.state === 'back') {
            if (go(p.home.x, p.home.z, 1.4)) p.state = 'idle';
            an.playUpperBody(null);
        } else {
            an.play('stand', {}, 0.3);
            if (p.role === 'customer' && Math.sin(p.t * 0.7 + p.x) > 0.97) an.playUpperBody('text', 1);
        }
        fig.pos.set(p.x, p.y, p.z); fig.yaw = p.yaw;
    }

    // ------------------------------------------------------------------ the player alone
    interact(o, dt) {
        const g = this.game, C = g.crimes, P = g.playerPos(), L = o.L;
        if (!C || g.mode !== 'foot') return;
        const near = (q, r) => { const w = o.at(q); return Math.hypot(w.x - P.x, w.z - P.z) < r && Math.abs(w.y - P.y) < 1.4; };
        if (!o.keycard && near(L.spots.keycard, 1.4)) C.offer({ text: 'E: take the manager\'s keycard', pri: 5, e: () => { o.keycard = true; o.keyMesh.visible = false; g.ui.message('The keycard opens the staff doors and the vault\'s time lock', 3); } });
        if (!o.camsOff && near([L.spots.monitors[1][0], L.spots.monitors[1][1] - 0.7, 0], 1.6)) C.offer({ text: 'E: switch the cameras off', pri: 5, e: () => { o.camsOff = true; g.ui.message('The cameras are off: the alarm will not show your face', 3); } });
        const vd = o.doors.find((d) => d.vault);
        if (vd.open < 0.05 && !o.cracking && near(L.spots.vault, 1.8)) {
            if (!o.keycard) C.offer({ text: 'The vault\'s time lock needs the manager\'s keycard', pri: 4, e: () => {} });
            else C.offer({ text: 'E: start the time lock (20 s, the alarm goes)', pri: 6, e: () => {
                o.cracking = true;
                if (C.alarm) C.alarm(o.b.place.x, o.b.place.z, { call: 12, secs: 60, camera: !o.camsOff, silent: true });
                if (C.report) C.report('bankjob', { x: P.x, y: P.y, z: P.z }, { detail: `opened the vault of ${o.b.name}` });
                o.alarm = 1;
                const fin = () => { o.cracking = false; this.openVault(o); g.ui.big('THE VAULT IS OPEN', 2); };
                if (C.timed) C.timed('Time lock', 20, { still: false, done: fin, cancel: () => { o.cracking = false; } }); else fin();
            } });
        }
        if (vd.open > 0.6) for (const c of o.cash) {
            if (c.taken || !near([c.q[0], c.q[1], LOW], 1.5)) continue;
            C.offer({ text: `E: take the ${c.gold ? 'gold' : 'cash'} ($${c.sum.toLocaleString('en-US')})`, pri: 6, e: () => { c.taken = true; if (C.drop) C.drop(P.x, P.z, c.sum, { what: `${c.gold ? 'Gold' : 'Cash'} from the vault of ${o.b.name}` }); } });
            break;
        }
    }
    openVault(o) { o.vaultWant = 1; }

    // ------------------------------------------------------------------ a crew job of "The Four"
    // The job's places (crew4/index.js siteOf) moved into the bank whose street door the job
    // uses. Returns cover seeds (flat x, z pairs) for the crew's cover map, or null when the
    // target is not a bank of the crime system (the job then plays outside as before).
    adopt(site, m, four) {
        const pl = site.t && site.t.place;
        if (!pl || !pl.box || pl.kind !== 'bank') return null;
        const h = four.def(m);
        if (!h || h.truck) return null;
        this.scan();
        let b = this.list.find((x) => x.place === pl);
        if (!b) { b = { place: pl, name: pl.name || 'Bank', kind: null, open: null }; this.list.push(b); }
        const kind = h.tier >= 4 ? 'central' : h.tier >= 3 ? 'mid' : 'branch';
        if (b.open && b.open.kind !== kind) this.closeBank(b);
        b.kind = kind;
        const o = b.open || this.openBank(b, kind);
        o.job = m;
        // the bank's own people make way for the job's (crew4/crowd.js makes the hostages)
        for (const p of o.people) if (p.actor && this.game.people) this.game.people.release(p.actor);
        o.people.length = 0;
        for (const d of o.doors) if (!d.vault) d.locked = false;
        const L = o.L, at = (q) => o.at(q);
        site.L = at(L.spots.lobby);
        site.V = at(L.spots.vault);
        site.G = at(L.spots.guard);
        site.counter = at(L.spots.counter);
        site.guardAt = (k) => at(L.spots.guards[k % L.spots.guards.length]);
        site.bank = o;
        const V = site.V;
        this.lowGoals = [V, { x: V.x + site.nx * 0.8, z: V.z + site.nz * 0.8 }, { x: V.x + site.nx * 0.9, z: V.z + site.nz * 0.9 }, { x: V.x + 0.8, z: V.z + 0.8 }, at(L.spots.guards[4]), at(L.spots.bags)];
        // the job's own vault door (a prop for the pavement) is not needed: the real one opens
        if (!o.savedProps) { o.savedProps = four.props; o.four = four; four.props = { vault: () => {}, vaultOpen: () => this.openVault(o) }; }
        const seeds = [];
        for (const q of L.spots.cover) { const w = o.toW(q[0], q[1]); seeds.push(w.x, w.z); }
        return seeds;
    }
    release(o) {
        if (o.savedProps && o.four) { o.four.props = o.savedProps; o.savedProps = null; }
        if (o.job) { o.job = null; for (const d of o.doors) d.locked = d.lock === 'staff' || d.lock === 'vault'; this.lowGoals = []; }
    }

    // ------------------------------------------------------------------ hostages that can be hurt
    // SBS round 12b (owner's decision): the bank's staff and customers (o.people, while no job is on)
    // and the hostages of a crew job (crew4/crowd.js) are hit by the player's bullets and blows,
    // and by stray police fire. Hit: they fall (a ragdoll, people.js); a light hit or a blow knocks
    // them down for a few seconds, then they cower again; enough damage kills. Each one the player
    // hurts costs the crew loyalty and draws police heat once (crewSkills.hostageHurt).
    hostageList() {
        const out = this._hl || (this._hl = []);
        out.length = 0;
        for (const o of this.open) if (!o.job) for (const p of o.people) if (p.state !== 'gone' && p.actor) out.push(p);
        const C = this.game.four && this.game.four.crowd;
        if (C && C.active) for (const h of C.list) if (h.state !== 'gone' && h.actor) out.push(h);
        return out;
    }
    // The nearest hostage struck along the ray within maxT (a standing body 1.8 m, a cowering one 1.15 m).
    rayHostage(ox, oy, oz, dx, dy, dz, maxT, H) {
        if (!this.on) return maxT;
        let best = maxT, hit = null;
        for (const p of this.hostageList()) {
            if (p.dead) continue;
            const low = p.state === 'down' || p.state === 'cower' || p.hurtT > 0;
            const top = low ? 1.15 : 1.8;
            const t = rayCyl(ox, oy, oz, dx, dy, dz, p.x, p.z, low ? 0.36 : 0.28, p.y, p.y + top, best);
            if (t >= 0 && t < best) { best = t; hit = p; H.head = oy + dy * t > p.y + top - 0.28; }
        }
        if (hit) { H.kind = 'hostage'; H.ref = hit; H.t = best; H.x = ox + dx * best; H.y = oy + dy * best; H.z = oz + dz * best; H.nx = -dx; H.ny = 0; H.nz = -dz; }
        return best;
    }
    // A hostage within reach in front of the player (a shove or a blow), or null.
    hostageInReach(reach, fx, fz) {
        if (!this.on) return null;
        const P = this.game.player.pos;
        let best = null, bd = reach;
        for (const p of this.hostageList()) {
            if (p.dead) continue;
            const dx = p.x - P.x, dz = p.z - P.z, d = Math.hypot(dx, dz);
            if (d < bd && Math.abs(p.y - P.y) < 1.5 && (dx * fx + dz * fz) > d * 0.45) { bd = d; best = p; }
        }
        return best;
    }
    // p is hurt: dmg, the push's way (dx, dz), mine: by the player (the crew's loyalty and the heat)
    hurtHostage(p, dmg, dx, dz, head, mine, blow = false) {
        const g = this.game, pe = g.people;
        if (p.dead) return false;
        p.hp = (p.hp ?? 100) - dmg * (head ? 2.5 : 1);
        const dead = p.hp <= 0;
        if (dead) p.dead = true;
        p.hurtT = dead ? 1e9 : (blow ? 2.6 : 3.2);
        p.hurtState = p.state;
        p.state = dead ? 'dead' : 'hurt';
        this.stats.hostagesHurt = (this.stats.hostagesHurt || 0) + 1;
        if (dead) this.stats.hostagesKilled = (this.stats.hostagesKilled || 0) + 1;
        // a crew job's crowd: one hurt while running or reaching is no longer trying
        const C = g.four && g.four.crowd;
        if (C && C.ev && C.ev.h === p) C.ev = null;
        // the fall
        if (pe && p.actor && !p.actor.rag && pe.ragStart) {
            const k = blow ? 2.4 : 1.4;
            try { p.actor.fig.solve(); pe.ragStart(p.actor, p.actor.fig, dx * k, blow ? 1.2 : 0.6, dz * k, dead ? 0.3 : 1, { cause: blow ? 'shove' : head ? 'head' : 'chest', alive: !dead }); } catch (e) { /* no ragdoll for this figure: the canned pose */ }
        }
        // the rest of the room: everyone down (the bank's own people when no job is on)
        for (const o of this.open) if (!o.job && o.people.includes(p)) { o.calmT = 45; if (!o.scared) this.scare(o); }
        if (mine && !p.counted) {
            p.counted = true;
            try { g.crewSkills?.hostageHurt?.({ x: p.x, z: p.z }); } catch (e) { /* no crew skills in this build */ }
            if (g.crimes && g.crimes.report) try { g.crimes.report('assault', g.player.pos, { detail: dead ? 'killed a hostage' : 'hurt a hostage' }); } catch (e) { /* an offence it does not know */ }
        }
        return dead;
    }
    // While hurt: the ragdoll lies, then (if alive) they get up and cower again. True: the pose is the ragdoll's.
    hurtPose(p, dt) {
        const a = p.actor;
        if (!(p.hurtT > 0) && !p.dead) return false;
        a.fig.visible = true; a.fig.detail = 1; a.fig.parent = null;
        if (a.rag) { const r = a.rag.p; p.x = r[0]; p.z = r[2]; }
        if (p.dead) {
            if (!a.rag) { a.anim.play('down', { k: 1, side: 0.7, spin: 0.4 }, 0.05); a.fig.pos.set(p.x, p.y, p.z); a.fig.yaw = p.yaw; }
            return true;
        }
        p.hurtT -= dt;
        if (p.hurtT > 0) {
            if (!a.rag) { a.anim.play('down', { k: 1, side: 0.6 }, 0.08); a.fig.pos.set(p.x, p.y, p.z); a.fig.yaw = p.yaw; }
            return true;
        }
        // up again: cowering where they fell
        const pe = this.game.people;
        if (a.rag && pe && pe.ragEnd) { pe.ragEnd(a, a.fig); p.yaw = a.fig.yaw; }
        p.y = this.game.world.groundAt(p.x, p.z, p.y + 1);
        p.hurtT = 0;
        p.state = p.hx !== undefined ? 'down' : 'cower';
        if (p.hx !== undefined) { p.hx = p.x; p.hz = p.z; }
        return false;
    }

    // ------------------------------------------------------------------ the camera indoors
    fixCamera(cam, rig) {
        const r = this.playerIn();
        if (!r || this.game.mode !== 'foot') return;
        const o = r.o, L = o.L, P = this.game.playerPos();
        const low = P.y < o.floorY - 1.6;
        const top = o.floorY + (low ? L.LOWCEIL : L.CEIL) - 0.3;
        if (cam.position.y > top) { cam.position.y = top; if (rig && rig.pos) rig.pos.y = Math.min(rig.pos.y, top); }
        const q = o.toL(cam.position.x, cam.position.z);
        const u = Math.max(L.uL + 0.3, Math.min(L.uR - 0.3, q.u)), v = Math.max(0.3, Math.min(L.D - 0.3, q.v));
        if (u !== q.u || v !== q.v) { const w = o.toW(u, v); cam.position.x = w.x; cam.position.z = w.z; }
    }
}

// Installed by game.js after the crew jobs (crew4/): the system, the ground and camera hooks.
export function installBanks(game) {
    if (!game.world || !game.crimes) return null;
    const B = new Banks(game);
    game.banks = B;
    game.world.banks = B;
    game.systems.push(B);
    const I = game.interiors;
    if (I && I.fixCamera) { const fc = I.fixCamera.bind(I); I.fixCamera = (cam, rig) => { fc(cam, rig); B.fixCamera(cam, rig); }; }
    // SBS round 12b: the hostages on the list of what bullets and blows hit
    const W = game.weapons;
    if (W && W.cast && W.impact) {
        const cast = W.cast.bind(W);
        W.cast = (ox, oy, oz, dx, dy, dz, range, H, skip = null) => {
            cast(ox, oy, oz, dx, dy, dz, range, H, skip);
            if (B.on) B.rayHostage(ox, oy, oz, dx, dy, dz, H.kind ? H.t : range, H);
            return H;
        };
        const impact = W.impact.bind(W);
        W.impact = (H, dx, dy, dz, dmg, mine) => {
            if (H.kind !== 'hostage') return impact(H, dx, dy, dz, dmg, mine);
            const p = H.ref, fx = W.fx;
            if (W.sound && W.sound.hit) W.sound.hit('body', 1);
            W.lastSurf = 'flesh';
            if (fx) {
                if (game.settings.blood !== false) { fx.burst(H.x, H.y, H.z, dx * 0.7, 0.15, dz * 0.7, 9, 0x8c0b0b, 3.4, 0.032, 9.8, 0.5, 0.45); if (W.surfaceY) fx.blood(p.x + dx * 0.6, W.surfaceY(p.x + dx * 0.6, p.z + dz * 0.6, p.y + 0.4), p.z + dz * 0.6, 0, 1, 0, 0.35); }
                else fx.burst(H.x, H.y, H.z, -dx, 0.3, -dz, 5, 0xd8d2c4, 2, 0.03, 6, 0.35);
            }
            const dead = B.hurtHostage(p, dmg, dx, dz, H.head, mine, false);
            if (mine && W.noteMark) W.noteMark(dead ? (H.head ? 'head' : 'kill') : 'hit');
            return true;
        };
        // a shove (unarmed) or a blow (a bat, a knife) at a hostage in reach
        if (W.punch) {
            const punch = W.punch.bind(W);
            W.punch = () => {
                if (B.on && W.punchT <= 0 && !W.gunDef && game.rig) {
                    const fx = Math.sin(game.rig.yaw), fz = Math.cos(game.rig.yaw), h = B.hostageInReach(1.7, fx, fz);
                    if (h) { W.punchT = 0.4; if (W.sound) W.sound.punch(); B.hurtHostage(h, 12, fx, fz, false, true, true); game.rig.addShake(0.15); return; }
                }
                return punch();
            };
        }
        const T = game.crimes && game.crimes.tools;
        if (T && T.land) {
            const land = T.land.bind(T);
            T.land = (blow) => {
                if (B.on && blow && blow.st) {
                    const fx = Math.sin(blow.yaw), fz = Math.cos(blow.yaw), h = B.hostageInReach(blow.st.reach || 1.8, fx, fz);
                    if (h) { if (W.sound) { W.sound.punch(); W.sound.hit('body', 1); } if (game.rig) game.rig.addShake(0.2); B.hurtHostage(h, blow.st.dmg || 30, fx, fz, false, true, true); return; }
                }
                return land(blow);
            };
        }
    }
    return B;
}
