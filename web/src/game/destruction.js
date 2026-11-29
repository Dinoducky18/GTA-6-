// Buildings that break. One interface for everything that can hurt a building:
//
//   game.destruction.damageAt(x, y, z, radius, energy, kind)
//       kind: 'bullet' | 'impact' | 'blast' | 'fire' | 'quake' | 'wind' | 'flood' ('explosion' is taken as 'blast')
//       energy in kilojoules at the centre (it falls off to nothing at `radius` metres).
//       For scale: a pistol bullet 2, a car at 50 km/h 150, a hand grenade 500, a fuel
//       pump 1500, a storage tank 6000. A pane breaks at 4, a shop front falls at 45, a
//       timber wall at 70, a brick wall section at 300, concrete at 520. 'quake', 'wind'
//       and 'flood' are spread over every building within the radius: `energy` is then
//       what each wall section has to take (wind tears at roofs and upper storeys, a
//       flood at the ground floor, a quake at everything, harder higher up).
//       Returns { buildings, sections, panes, collapsed }: what it did.
//   game.destruction.ignite(x, y, z)          sets fire to the building at (or within 3 m of)
//       the point, on the storey at height y. Returns true if something caught fire.
//   game.destruction.stateOf(buildingId)      { id, health (1 whole .. 0 ruin), storeys,
//       standing, ruin, burning (cells alight), burnt, sectionsGone, panesBroken, byPlayer }
//       (a building nobody has touched: health 1). buildingId: game.interiors.buildingAt(x, z).
//   game.destruction.blast(x, y, z, energy, radius, opts)     an explosion: fireball, dust,
//       sound, damageAt(..., 'blast'), people and vehicles thrown, fires started.
//       opts: { byPlayer, quiet, noFire }
//   game.destruction.onDamage                 array of (event) => {}: { id, kind, x, y, z,
//       sections, panes, collapsed, byPlayer } for whoever keeps score (crimes, the police)
//
// What a hit does: glass breaks, doors and shop fronts smash, wall sections crack and then
// fall (a section falls too when nothing below it or beside that is left to carry it),
// floors and roofs break where they are hit, a storey that has lost most of its walls
// brings down everything above it, and a ground floor that has lost them leaves a ruin.
// Fire spreads from floor cell to floor cell and upwards, blackens what it burns and
// can bring a timber building down. The state of a building is a few byte arrays
// (world/interiors/damage.js); what is drawn follows it (world/interiors/interiors.js).

import * as THREE from 'three';
import { Damage, layoutOf, slabGrid } from '../world/interiors/damage.js';
import { FACE_N, FACE_T, WALL_T, facePoint } from '../world/interiors/layout.js';
import { GeoBuf } from '../world/interiors/shell.js';
import { overlayMaterial } from '../world/interiors/material.js';
import { DestructFx } from './destructfx.js';
import { COL_CIRCLE } from '../world/collision.js';

const KEEP = 72;                 // buildings whose state is kept in full
const SAVE = 12;                 // of those the player wrecked, how many go into the save
const pt = {}, pt2 = {};
const bkey = (s, i, j) => s * 4096 + j * 64 + i;

export class Destruction {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.I = game.interiors;
        this.reg = this.I.reg;
        this.states = new Map();
        this.fx = new DestructFx(game.scene, this.world, game.quality.name);
        this.onDamage = [];
        this.overlayMat = overlayMaterial();
        this.queue = [];             // blasts waiting their turn (chain reactions)
        this.fireTick = 0;
        this.burning = [];           // states with fire in them
        this.t = 0;
        this.fireAt = null;
        this._fire = new THREE.Vector3();
        this.tankHp = new Map();
        this.bulkJobs = [];          // buildings a quake, a gale or a flood has still to reach
        this.deferred = [];          // crashes reported from inside the physics step, dealt with after it
        this.crashJobs = [];         // cars' crashes against buildings, a step a frame (crash, crashStep)
        this.pendingRestore = new Map();     // wrecked buildings of the save whose part of the map is not there yet
        this.perf = { last: 0, max: 0 };     // what update() took (ms): the last frame, the longest
        this.reg.onAdd.push((e) => { const r = this.pendingRestore.get(e.id); if (r) { this.pendingRestore.delete(e.id); this.applyRestore(r); } });
    }

    // One building's share of a disaster.
    bulkOne(j) {
        const B = this.reg.get(j.id);
        if (!B) return;
        const D = this.state(j.id);
        if (!D || D.ruin) return;
        const before = D.rev, g0 = D.gone, p0 = D.broken, c0 = D.cut;
        this.bulk(B, D, j.energy, j.kind);
        if (D.rev === before) { if (!D.rev && !this.I.open.has(j.id)) this.states.delete(j.id); return; }
        this.settle(B, D);
        D.t = this.t;
        const ev = { id: j.id, kind: j.kind, x: j.x, y: j.y, z: j.z, sections: D.gone - g0, panes: D.broken - p0, collapsed: D.cut !== c0, ruin: D.ruin, byPlayer: j.byPlayer };
        for (const fn of this.onDamage) fn(ev);
    }

    // ------------------------------------------------------------------ the interface
    stateOf(id) {
        const D = this.states.get(id);
        const B = this.reg.cache.get(id);
        const n = B ? B.storeys.length : 0;
        if (!D) return { id, health: 1, storeys: n, standing: n, ruin: false, burning: 0, burnt: 0, sectionsGone: 0, panesBroken: 0, byPlayer: false };
        return { id, health: D.ruin ? 0 : +D.health().toFixed(3), storeys: D.n ?? n, standing: D.ruin ? 0 : D.cut >= 0 ? D.cut : (D.n ?? n), ruin: !!D.ruin, burning: D.fires ? D.fires.length : 0, burnt: D.burnt ? D.burnt.size : 0, sectionsGone: D.gone || 0, panesBroken: D.broken || 0, byPlayer: !!D.mine };
    }

    // The state a building is drawn from: null if nothing has happened to it.
    forOpen(id) {
        const D = this.states.get(id);
        if (!D) return null;
        return D.compact ? this.state(id) : D;
    }

    // The full state of a building (made when first needed; a compact one is opened out).
    state(id, make = true) {
        let D = this.states.get(id);
        if (D && !D.compact) return D;
        if (!make && !D) return null;
        const B = this.reg.get(id);
        if (!B) return null;
        layoutOf(B);
        const full = new Damage(B);
        full.n = B.storeys.length;
        if (D) { full.cut = D.cut; full.ruin = D.ruin; full.scorch = D.scorch || 0; full.mine = D.mine; full.rev = D.rev; }
        this.states.set(id, full);
        this.trim();
        return full;
    }

    // Keep the full state of the buildings touched last; the rest shrink to what matters from afar.
    trim() {
        if (this.states.size <= KEEP) return;
        const P = this.game.playerPos();
        const all = Array.from(this.states.values()).filter((D) => !D.compact && !this.I.open.has(D.id));
        all.sort((a, b) => a.t - b.t);
        for (const D of all) {
            if (this.states.size <= KEEP) break;
            if (this.reg.dist(D.id, P.x, P.z) < 300) continue;
            if (D.cut >= 0 || D.ruin || D.scorch > 0.3) this.states.set(D.id, { id: D.id, compact: true, cut: D.cut, ruin: D.ruin, scorch: D.scorch || 0, mine: D.mine, rev: D.rev, t: D.t, n: D.n, health: () => (D.ruin ? 0 : 0.5), gone: D.gone, broken: D.broken });
            else { this.states.delete(D.id); const B = this.reg.cache.get(D.id); if (B) B.lay = null; }
        }
    }

    damageAt(x, y, z, radius, energy, kind = 'blast', opts = {}) {
        if (kind === 'explosion') kind = 'blast';
        const out = { buildings: 0, sections: 0, panes: 0, collapsed: 0 };
        if (!(radius > 0) || !(energy > 0)) return out;
        const ids = this.reg.near(x, z, radius + 1, this._ids || (this._ids = [])).slice();
        const bulk = kind === 'quake' || kind === 'wind' || kind === 'flood';
        const P = this.game.playerPos();
        for (const id of ids) {
            const b = this.reg.rec(id);
            const d = this.reg.dist(id, x, z);
            if (!b || d > radius) continue;
            if (bulk) {
                // a disaster is spread over the frames that follow, a building at a time (see update);
                // far from the player it is settled with one throw of the dice per building
                const k = 1 - d / radius;
                if (this.reg.dist(id, P.x, P.z) > 320) this.bulkFar(id, energy * (0.4 + 0.6 * k), kind, out);
                else { this.bulkJobs.push({ id, energy: energy * (0.4 + 0.6 * k), kind, byPlayer: !!opts.byPlayer, x, y, z }); out.buildings++; }
                continue;
            } else if (y > b.y0 + b.h + 260 + radius) continue;
            const B = this.reg.get(id);
            if (!B) continue;
            if (!bulk && (y > B.top + radius + 3 || y < B.parts[0].g - radius - 4)) continue;
            const D = this.state(id);
            if (!D || D.ruin) continue;
            const before = D.rev, g0 = D.gone, p0 = D.broken, c0 = D.cut;
            this.local(B, D, x, y, z, radius, energy, kind, opts);
            if (D.rev !== before) {
                this.settle(B, D);
                D.t = this.t;
                if (opts.byPlayer) D.mine = true;
                out.buildings++; out.sections += D.gone - g0; out.panes += D.broken - p0;
                if (D.cut !== c0) out.collapsed++;
                const ev = { id, kind, x, y, z, sections: D.gone - g0, panes: D.broken - p0, collapsed: D.cut !== c0, ruin: D.ruin, byPlayer: !!opts.byPlayer };
                for (const fn of this.onDamage) fn(ev);
            } else if (!D.rev && !this.I.open.has(id)) this.states.delete(id);
        }
        return out;
    }

    ignite(x, y, z) {
        let id = this.reg.at(x, z, 0);
        if (id < 0) id = this.reg.at(x, z, 3);
        if (id < 0) return false;
        const B = this.reg.get(id);
        if (!B || y > B.top + 4) return false;
        const D = this.state(id);
        if (!D || D.ruin) return false;
        const n = D.cut >= 0 ? D.cut : B.storeys.length;
        if (n <= 0) return false;
        let s = 0;
        for (let i = 0; i < n; i++) if (B.storeys[i].floor <= y + 0.8) s = i;
        const g = slabGrid(B, s);
        const i = Math.max(0, Math.min(g.gx - 1, Math.floor((x - g.x0) / g.cw))), j = Math.max(0, Math.min(g.gz - 1, Math.floor((z - g.z0) / g.cd)));
        return this.light(B, D, s, i, j);
    }

    // ------------------------------------------------------------------ fire
    light(B, D, s, i, j) {
        const k = bkey(s, i, j);
        if (D.burnt.has(k) || D.fires.some((f) => f.k === k) || D.fires.length >= 48) return false;
        const burn = B.parts[B.storeys[s].part].mat.burn;
        D.fires.push({ k, s, i, j, t: 9 + 16 * burn + Math.random() * 6, age: 0 });
        if (!this.burning.includes(D)) this.burning.push(D);
        D.t = this.t;
        if (!D.rev) D.rev = 1;
        return true;
    }

    isBurnt(B, D, s, x, z) {
        const g = slabGrid(B, s);
        const i = Math.max(0, Math.min(g.gx - 1, Math.floor((x - g.x0) / g.cw))), j = Math.max(0, Math.min(g.gz - 1, Math.floor((z - g.z0) / g.cd)));
        return D.burnt.has(bkey(s, i, j));
    }

    stepFire(dt) {
        const fx = this.fx, cam = this.game.camera.position;
        let nearest = null, nd = 1e9;
        for (let n = this.burning.length - 1; n >= 0; n--) {
            const D = this.burning[n];
            const B = this.reg.get(D.id);
            if (!D.fires.length || D.ruin || !B) { this.burning.splice(n, 1); if (B && !D.ruin) this.afterFire(B, D); continue; }
            let changed = false;
            const ns = D.cut >= 0 ? D.cut : B.storeys.length;
            for (let f = D.fires.length - 1; f >= 0; f--) {
                const F = D.fires[f];
                if (F.s >= ns) { D.fires.splice(f, 1); continue; }
                const st = B.storeys[F.s], p = B.parts[st.part], g = slabGrid(B, F.s), burn = p.mat.burn;
                F.t -= dt; F.age += dt;
                const cx = g.x0 + (F.i + 0.5) * g.cw, cz = g.z0 + (F.j + 0.5) * g.cd;
                // spread: to the cells beside it, and up through the floor
                if (F.age > 2.5) {
                    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                        const i2 = F.i + di, j2 = F.j + dj;
                        if (i2 < 0 || j2 < 0 || i2 >= g.gx || j2 >= g.gz) {
                            // at the outer wall: the glass goes, soot gathers over the opening
                            if (Math.random() < dt * 0.6) changed = this.scorchWall(B, D, F.s, cx, cz, di, dj) || changed;
                            continue;
                        }
                        if (Math.random() < dt * (0.05 + 0.2 * burn)) this.light(B, D, F.s, i2, j2);
                    }
                    if (F.s + 1 < ns && Math.random() < dt * (0.03 + 0.12 * burn)) {
                        const g2 = slabGrid(B, F.s + 1);
                        const i2 = Math.floor((cx - g2.x0) / g2.cw), j2 = Math.floor((cz - g2.z0) / g2.cd);
                        if (i2 >= 0 && j2 >= 0 && i2 < g2.gx && j2 < g2.gz) this.light(B, D, F.s + 1, i2, j2);
                    }
                    // a timber floor burns through
                    if (burn > 0.6 && F.age > 12 && Math.random() < dt * 0.05) { const slab = D.slab(B, F.s, true); if (slab[F.j * g.gx + F.i]) { slab[F.j * g.gx + F.i] = 0; changed = true; fx.shatter(cx, st.floor + st.h, cz, g.cw / 2, 0.1, g.cd / 2, 0x2a211a, 4, 0, -0.5, 0, 2); } }
                }
                if (F.t <= 0) { D.fires.splice(f, 1); D.burnt.add(F.k); changed = true; continue; }
                // flames and smoke where someone can see them
                const d2 = (cx - cam.x) ** 2 + (cz - cam.z) ** 2;
                if (d2 < 170 * 170) {
                    if (Math.random() < dt * 9) fx.flame(cx + (Math.random() - 0.5) * g.cw, st.floor + 0.4 + Math.random() * 0.8, cz + (Math.random() - 0.5) * g.cd, 0.9 + Math.random() * 1.1, 0.5 + Math.random() * 0.5);
                    if (Math.random() < dt * 1.6) fx.smoke.add(cx, st.floor + st.h * 0.8, cz, 1.6, 4 + Math.random() * 3, 0.1, 0.1, 0.1, 0.55, 1.1, 2.2 + Math.random(), 0.4, 0.3);
                    if (d2 < nd) { nd = d2; nearest = this._fire.set(cx, st.floor + 1.2, cz); }
                }
            }
            if (changed) { D.rev++; D.t = this.t; this.settle(B, D); }
            const total = this.cellsOf(B);
            D.scorch = Math.min(1, (D.burnt.size + D.fires.length * 0.5) / Math.max(1, total) * 1.4);
        }
        this.fireAt = nearest;
        // fire hurts whoever stands in it
        const g = this.game;
        if (g.mode === 'foot' && this.burning.length && this.I.inside) {
            const o = this.I.inside.o, D = this.states.get(o.id);
            if (D && D.fires && D.fires.length) {
                const P = g.player.pos, s = this.I.inside.s, gr = slabGrid(o.B, s);
                const i = Math.floor((P.x - gr.x0) / gr.cw), j = Math.floor((P.z - gr.z0) / gr.cd);
                if (D.fires.some((f) => f.s === s && f.i === i && f.j === j)) { this.hurt = (this.hurt || 0) + dt * 22; if (this.hurt > 4) { g.weapons.damagePlayer(this.hurt); this.hurt = 0; } }
            }
        }
    }
    cellsOf(B) { let n = 0; for (let s = 0; s < B.storeys.length; s++) { const g = slabGrid(B, s); n += g.gx * g.gz; } return n; }

    // The fire has reached an outer wall beside floor cell (cx, cz) on storey s: break the glass, leave soot.
    scorchWall(B, D, s, cx, cz, di, dj) {
        if (!B.lay) layoutOf(B);   // the layout is dropped when nobody is near (interiors close); rebuild it
        if (!B.lay) return false;
        const st = B.storeys[s], p = B.parts[st.part], L = B.lay.parts[st.part];
        const f = di > 0 ? 1 : di < 0 ? 3 : dj > 0 ? 2 : 0;
        const row = L.faces[f].rows[st.si];
        const a = (cx - p.b.x) * FACE_T[f][0] + (cz - p.b.z) * FACE_T[f][1] + L.faces[f].Wf / 2;
        let changed = false;
        for (let i = 0; i < row.cells.length; i++) {
            const c = row.cells[i];
            if (a < c.a0 - 1 || a > c.a1 + 1) continue;
            const ci = row.start + i;
            if (D.hp[ci] === 0) continue;
            if (D.soot[ci] < 200) { D.soot[ci] = Math.min(255, D.soot[ci] + 90); changed = true; }
            for (let k = 0; k < c.ops.length; k++) {
                const op = c.ops[k];
                if (op.door || !(op.kind === 'win' || op.kind === 'shopwin') || (D.glass[ci] >> k) & 1) continue;
                D.glass[ci] |= 1 << k; D.broken++; changed = true;
                this.sill(B, st.part, st.si, op);
                const w = facePoint(p.b, f, (op.a0 + op.a1) / 2, 0.1, pt);
                this.fx.glass(w.x, p.g + (op.y0 + op.y1) / 2, w.z, 0.4, 0.4, 0.4, FACE_N[f][0] * 2, 0, FACE_N[f][1] * 2, 6);
            }
            // weak walls burn away
            const hp = D.hp[ci] - Math.round(40 * p.mat.burn);
            if (p.mat.burn > 0.5 && hp <= 0) { this.fell(B, D, st.part, f, st.si, i, 0, 0, 0); changed = true; } else if (p.mat.burn > 0.5) D.hp[ci] = hp;
        }
        return changed;
    }

    // When the fire is out: a timber building that burnt through is a ruin.
    afterFire(B, D) {
        const total = this.cellsOf(B);
        const p = B.parts[0];
        if (p.mat.burn > 0.6 && D.burnt.size > total * 0.55) this.collapse(B, D, 0, true);
        D.rev++;
    }

    // ------------------------------------------------------------------ a hit in one place
    local(B, D, x, y, z, radius, energy, kind, opts) {
        const lay = B.lay, fx = this.fx;
        const soft = kind === 'fire';
        for (let k = 0; k < B.parts.length; k++) {
            const p = B.parts[k], L = lay.parts[k], b = p.b;
            const left = D.left(B, k);
            if (left <= 0) continue;
            if (Math.abs(x - b.x) > b.w / 2 + radius || Math.abs(z - b.z) > b.d / 2 + radius) continue;
            for (let f = 0; f < 4; f++) {
                const F = L.faces[f], nx = FACE_N[f][0], nz = FACE_N[f][1];
                // distance from the wall's plane, and where along the wall
                const half = f === 0 || f === 2 ? b.d / 2 : b.w / 2;
                const dn = (x - b.x) * nx + (z - b.z) * nz - half;
                if (Math.abs(dn) > radius) continue;
                const a = (x - b.x) * FACE_T[f][0] + (z - b.z) * FACE_T[f][1] + F.Wf / 2;
                const yr = y - p.g;
                for (let s = 0; s < left; s++) {
                    const row = F.rows[s], st = L.st[s];
                    const y1 = s + 1 < L.st.length ? L.st[s + 1].y : p.H;
                    const dy = yr < st.y ? st.y - yr : yr > y1 ? yr - y1 : 0;
                    if (dy > radius) continue;
                    const strength = st.shop ? 45 : p.mat.strength;
                    for (let i = 0; i < row.cells.length; i++) {
                        const c = row.cells[i], ci = row.start + i;
                        if (D.hp[ci] === 0 && !(st.shop && D.str[ci] > 0)) continue;
                        const da = a < c.a0 ? c.a0 - a : a > c.a1 ? a - c.a1 : 0;
                        const dist = Math.sqrt(dn * dn + da * da + dy * dy);
                        if (dist >= radius) continue;
                        const fall = 1 - dist / radius;
                        const E = energy * fall * fall * (soft ? p.mat.burn : 1);
                        if (D.hp[ci] === 0) {
                            // a shop front that is gone already: what is left to hit are the piers and the beam behind it
                            if (!opts.glassOnly && kind !== 'bullet') { const left = Math.max(0, D.str[ci] - Math.round(255 * E / p.mat.strength)); if (left === 0 && D.str[ci] > 0) D.rev++; D.str[ci] = left; }
                            continue;
                        }
                        // glass first
                        if (E > 4 || kind === 'bullet') for (let o = 0; o < c.ops.length; o++) {
                            const op = c.ops[o];
                            if (op.door || !(op.kind === 'win' || op.kind === 'shopwin') || (D.glass[ci] >> o) & 1) continue;
                            if (kind === 'bullet' && (a < op.a0 - 0.1 || a > op.a1 + 0.1 || yr < op.y0 - 0.1 || yr > op.y1 + 0.1)) continue;
                            D.glass[ci] |= 1 << o; D.broken++; D.rev++;
                            this.sill(B, k, s, op);
                            const w = facePoint(b, f, (op.a0 + op.a1) / 2, 0.05, pt);
                            const sgn = dn > 0 ? -1 : 1;
                            fx.glass(w.x, p.g + (op.y0 + op.y1) / 2, w.z, Math.abs(FACE_T[f][0]) * (op.a1 - op.a0) / 2 + 0.05, (op.y1 - op.y0) / 2, Math.abs(FACE_T[f][1]) * (op.a1 - op.a0) / 2 + 0.05, nx * sgn * 2, 0, nz * sgn * 2, 9);
                        }
                        // then the wall itself (behind a shop front: the piers and the beam that carry the building)
                        if (opts.glassOnly) continue;
                        if (st.shop) D.str[ci] = Math.max(0, D.str[ci] - Math.round(255 * E / p.mat.strength));
                        const loss = Math.round(255 * E / strength);
                        if (loss <= 0) continue;
                        const hp = D.hp[ci] - loss;
                        if (hp <= 0) this.fell(B, D, k, f, s, i, dn > 0 ? -nx : nx, 0.2, dn > 0 ? -nz : nz);
                        else { D.hp[ci] = hp; if (hp < 150 && hp + loss >= 150) D.rev++; if (kind === 'blast' || kind === 'fire') D.soot[ci] = Math.min(255, D.soot[ci] + Math.round(160 * fall)); }
                    }
                }
            }
            // floors and the roof within reach
            if (kind === 'blast' && p.enter) for (let s = p.s0; s < p.s0 + Math.min(left, p.storeys.length); s++) {
                const stg = B.storeys[s];
                const level = s + 1 < B.storeys.length ? B.storeys[s + 1].floor : B.top;
                const dyl = Math.abs(y - level);
                if (dyl > radius) continue;
                const g = slabGrid(B, s);
                const need = s === p.s0 + p.storeys.length - 1 ? 380 : 600;
                for (let j = 0; j < g.gz; j++) for (let i = 0; i < g.gx; i++) {
                    const cx = g.x0 + (i + 0.5) * g.cw, cz = g.z0 + (j + 0.5) * g.cd;
                    const dist = Math.sqrt((cx - x) ** 2 + (cz - z) ** 2 + dyl * dyl);
                    if (dist >= radius) continue;
                    const fall = 1 - dist / radius;
                    if (energy * fall * fall < need) continue;
                    const slab = D.slab(B, s, true);
                    if (!slab[j * g.gx + i]) continue;
                    slab[j * g.gx + i] = 0; D.rev++; D.gone++;
                    fx.shatter(cx, level - 0.15, cz, g.cw / 2, 0.15, g.cd / 2, 0x8d8b86, 6, 0, y > level ? -0.6 : 0.5, 0, 3);
                }
                void stg;
            }
        }
        // doors, and the things inside that give way or go off
        const o = this.I.open.get(B.id);
        if (o && kind !== 'bullet') for (const F of o.floors.values()) for (const d of F.doors) {
            if (d.broken) continue;
            const dist = Math.hypot(d.x - x, d.z - z, d.base + 1 - y);
            if (dist < radius && energy * (1 - dist / radius) ** 2 > 15) { d.broken = true; if (d.col) d.col.alive = false; this.I.doorsDirty = true; }
        }
        if (kind !== 'bullet') for (const d of B.doors) {
            if (d.broken) continue;
            const dist = Math.hypot(d.x - x, d.z - z, B.parts[0].g + d.y0 + 1 - y);
            if (dist < radius && energy * (1 - dist / radius) ** 2 > (d.kind === 'roller' || d.kind === 'slide' ? 90 : 25)) this.breakDoor(B, D, d, (d.x - x) / (dist || 1), (d.z - z) / (dist || 1));
        }
        if (o && kind === 'blast') for (const F of o.floors.values()) for (const it of F.items) {
            const dist = Math.hypot(it.x - x, it.z - z, it.y - y);
            if (dist > radius) continue;
            const E = energy * (1 - dist / radius) ** 2;
            if (it.explosive && !it.hidden && E > 40) { it.hidden = true; if (it.col) it.col.alive = false; this.I.propsDirty = true; this.queue.push({ x: it.x, y: it.y + 0.6, z: it.z, energy: it.explosive, radius: 9, t: 0.12 + Math.random() * 0.25, byPlayer: opts.byPlayer }); }
            if ((it.use === 'safe' || it.use === 'vault') && E > (it.use === 'vault' ? 260 : 120) && this.I.interact) this.I.interact.openStrong(it);
        }
    }

    // A wall section comes down.
    fell(B, D, k, f, s, i, dx, dy, dz) {
        const p = B.parts[k], L = B.lay.parts[k], row = L.faces[f].rows[s], c = row.cells[i], ci = row.start + i;
        if (D.hp[ci] === 0) return;
        D.hp[ci] = 0; D.gone++; D.rev++;
        for (let o = 0; o < c.ops.length; o++) if (!((D.glass[ci] >> o) & 1) && (c.ops[o].kind === 'win' || c.ops[o].kind === 'shopwin')) { D.glass[ci] |= 1 << o; }
        for (const op of c.ops) if (op.door && !op.door.broken) this.breakDoor(B, D, op.door, dx, dz, true);
        const st = L.st[s], y1 = s + 1 < L.st.length ? L.st[s + 1].y : p.H;
        const w = facePoint(p.b, f, (c.a0 + c.a1) / 2, -WALL_T / 2, pt);
        const hl = (c.a1 - c.a0) / 2, hx = Math.abs(FACE_T[f][0]) * hl + 0.1, hz = Math.abs(FACE_T[f][1]) * hl + 0.1;
        const cam = this.game.camera.position;
        if ((w.x - cam.x) ** 2 + (w.z - cam.z) ** 2 < 260 * 260) {
            const glassy = st.shop || p.geom.type === 1;
            this.fx.shatter(w.x, p.g + (st.y + y1) / 2, w.z, hx, (y1 - st.y) / 2, hz, glassy ? 0x9fb2bd : p.mat.rubble, glassy ? 5 : 8, dx, dy, dz, 4, glassy ? 0.4 : 0.6);
            if (glassy) this.fx.glass(w.x, p.g + (st.y + y1) / 2, w.z, hx, (y1 - st.y) / 2, hz, dx * 2, 0, dz * 2, 14);
            this.fx.dust(w.x, p.g + (st.y + y1) / 2, w.z, 2.2, 2);
        }
    }

    // A shop window that is smashed is open down to the floor: the pavement runs into the shop.
    sill(B, k, s, op) { if (k === 0 && s === 0 && op.kind === 'shopwin') op.y0 = B.storeys[0].floor - B.parts[0].g; }

    // Furniture a car has gone through.
    smash(col, car) {
        const it = col.furniture;
        col.alive = false;
        if (!it || it.hidden) return;
        it.hidden = true; it.use = null;
        this.I.propsDirty = true;
        const v = car && car.vel ? car.vel : { x: 0, z: 0 };
        const sp = Math.hypot(v.x, v.z) || 1;
        this.fx.shatter(it.x, it.y + (it.h || 1) * 0.5, it.z, 0.5, (it.h || 1) * 0.4, 0.5, 0x8a7a66, 4, v.x / sp, 0.3, v.z / sp, Math.min(7, sp * 0.5), 0.4);
    }

    breakDoor(B, D, d, dx = 0, dz = 0, quiet = false) {
        if (d.broken) return;
        d.broken = true; D.rev++;
        if (d.col) d.col.alive = false;
        this.I.doorsDirty = true;
        const y = B.parts[0].g + (d.y0 + d.y1) / 2;
        if (!quiet) this.fx.shatter(d.x, y, d.z, Math.abs(d.tx) * 0.5 + 0.05, 0.9, Math.abs(d.tz) * 0.5 + 0.05, d.kind === 'shopdoor' ? 0x2a3038 : d.kind === 'door' ? 0x5a3a26 : 0x7a8894, 4, dx, 0.2, dz, 4, 0.5);
        if (d.kind === 'shopdoor') this.fx.glass(d.x, y, d.z, 0.5, 0.9, 0.5, dx * 2, 0, dz * 2, 8);
    }

    // One pane shot out (called from the wall's collider: world/interiors/interiors.js).
    breakGlass(B, ci, k, x, y, z, dx, dy, dz, byPlayer) {
        const D = this.state(B.id);
        if (!D || (D.glass[ci] >> k) & 1) return;
        D.glass[ci] |= 1 << k; D.broken++; D.rev++; D.t = this.t;
        if (byPlayer) D.mine = true;
        // (which storey and pane that was: a shop window loses its sill)
        { const L = B.lay.parts[0]; for (let f = 0; f < 4; f++) { const row = L.faces[f].rows[0]; if (ci >= row.start && ci < row.start + row.n) this.sill(B, 0, 0, row.cells[ci - row.start].ops[k]); } }
        this.fx.glass(x, y, z, 0.35, 0.45, 0.35, dx * 2.5, 0, dz * 2.5, 10);
        const g = this.game;
        if (g.audio) g.audio.impact(9, false);
        const ev = { id: B.id, kind: 'bullet', x, y, z, sections: 0, panes: 1, collapsed: false, ruin: false, byPlayer: !!byPlayer };
        for (const fn of this.onDamage) fn(ev);
    }

    // A bullet stopped by a wall (game/weapons.js). Walls of buildings that are not open are
    // found from where the bullet struck; a window there is broken, a wall chipped.
    bulletHit(col, H, dx, dy, dz, dmg) {
        if (col.explosive) { this.explodeCollider(col, true); return; }
        if (col.type === COL_CIRCLE && !col.tree && !col.prop && col.r >= 2.4 && col.r <= 14 && col.y1 - col.y0 >= 3 && col.y1 - col.y0 <= 30) { this.tankHit(col, H, dmg); return; }
        if (col.door) {
            // a door takes a few bullets, then it is matchwood
            const d = col.door;
            d.hp = (d.hp ?? 90) - dmg;
            if (d.hp <= 0 && !d.broken) { if (d.interior) { d.broken = true; col.alive = false; this.I.doorsDirty = true; this.fx.shatter(d.x, H.y, d.z, 0.4, 0.8, 0.4, 0xcbb898, 4, dx, 0.2, dz, 3, 0.4); } else { const B = this.reg.get(col.bld); if (B) this.breakDoor(B, this.state(B.id), d, dx, dz); } }
            return;
        }
        if (col.furniture || col.inner !== undefined) return;
        let id = col.bld;
        if (id === undefined) id = this.reg.at(H.x - H.nx * 0.4, H.z - H.nz * 0.4, 0.2);
        if (id === undefined || id < 0) return;
        this.damageAt(H.x, H.y, H.z, 0.35, 2 * dmg / 30, 'bullet', { byPlayer: true });
    }

    // A car through a section that gives way, or through a door (game.onProp).
    vehicleBreak(col, speed, car) {
        // (called from inside the car's own collision step: only the collider goes now, the rest after the step)
        col.alive = false;
        const o = this.I.open.get(col.bld);
        if (o && col.cell !== undefined) for (const c of o.cols) if (c.cell === col.cell) c.alive = false;
        this.deferred.push(() => this.vehicleBroke(col, speed, car));
    }
    vehicleBroke(col, speed, car) {
        const o = this.I.open.get(col.bld);
        if (!o) return;
        const B = o.B, D = this.state(B.id), g = this.game;
        const f = car.forward ? car.forward(new THREE.Vector3()) : new THREE.Vector3(0, 0, 1);
        const p = car.pos || car.group.position;
        if (col.door) this.breakDoor(B, D, col.door, f.x, f.z);
        else if (col.cell !== undefined) {
            // which section: by its index in the layout
            const L = B.lay.parts[col.part], row = L.faces[col.face].rows[0];
            this.fell(B, D, col.part, col.face, 0, col.cell - row.start, f.x, 0.25, f.z);
            for (const c of o.cols) if (c.cell === col.cell) c.alive = false;
        }
        col.alive = false;
        D.mine = D.mine || car === g.vehicle; D.t = this.t;
        this.settle(B, D);
        if (car.crash) car.crash(p.x + f.x * (car.hl || 2), p.y, p.z + f.z * (car.hl || 2), -f.x, -f.z, Math.min(16, 4 + speed * 0.6));
        else if (g.audio) g.audio.impact(speed, car === g.vehicle, 'wall');
        if (g.peds) g.peds.scare(p, 25);
        const ev = { id: B.id, kind: 'impact', x: p.x, y: p.y, z: p.z, sections: col.door ? 0 : 1, panes: 0, collapsed: false, ruin: false, byPlayer: car === g.vehicle };
        for (const fn of this.onDamage) fn(ev);
    }

    // A crash against a wall that held (game.onCrash): hard enough and the wall gives after all.
    crash(car, impact, px, py, pz) {
        if (impact < 9) return;
        const mass = car.mass || 1500;
        const E = 0.5 * mass * impact * impact / 1000;
        const mine = car === this.game.vehicle;
        // (a building the crash reaches whose plan has not been worked out yet is worked out first, one step a frame:
        // the building, then the layout of its walls, then the damage. In one frame it was 50 ms and more, in the frame
        // after the crash: test/crash_hitch.mjs. The damage shows two or three frames later.)
        this.crashJobs.push({ x: px, y: py, z: pz, E: E * 1.15, mine });
    }

    // One step of the crash jobs: false while a building still needs its plan (one is made per call).
    crashStep() {
        const job = this.crashJobs[0];
        if (!job) return;
        const ids = this.reg.near(job.x, job.z, 3.2, this._cids || (this._cids = []));
        for (const id of ids) {
            if (this.reg.dist(id, job.x, job.z) > 2.2) continue;
            const D = this.states.get(id);
            if (D && !D.compact) continue;
            if (!this.reg.cache.has(id)) { this.reg.get(id); return; }
            const B = this.reg.cache.get(id);
            if (B && !B.lay) { layoutOf(B); return; }
        }
        this.crashJobs.shift();
        this.damageAt(job.x, job.y, job.z, 2.2, job.E, 'impact', { byPlayer: job.mine });
    }

    // ------------------------------------------------------------------ what follows from a hit
    // Sections with nothing under them fall; a storey without walls brings down what is above.
    settle(B, D) {
        const lay = B.lay;
        let again = true, guard = 0;
        while (again && guard++ < 40) {
            again = false;
            for (let k = 0; k < B.parts.length; k++) {
                const L = lay.parts[k], left = D.left(B, k);
                for (let f = 0; f < 4; f++) {
                    const rows = L.faces[f].rows;
                    for (let s = 1; s < left; s++) {
                        const row = rows[s], below = rows[s - 1];
                        // (only a storey with a hole under it is looked at)
                        let hole = false;
                        const carry0 = L.st[s - 1].shop ? D.str : D.hp;
                        for (let ci = below.start; ci < below.start + below.n; ci++) if (carry0[ci] === 0) { hole = true; break; }
                        if (!hole) continue;
                        for (let i = 0; i < row.cells.length; i++) {
                            if (D.hp[row.start + i] === 0) continue;
                            const c = row.cells[i], w = c.a1 - c.a0;
                            let held = false;
                            const carry = L.st[s - 1].shop ? D.str : D.hp;
                            for (let j = 0; j < below.cells.length && !held; j++) { const q = below.cells[j]; if (q.a1 > c.a0 - w * 0.6 && q.a0 < c.a1 + w * 0.6 && carry[below.start + j] > 0) held = true; }
                            if (!held) { this.fell(B, D, k, f, s, i, 0, -0.3, 0); again = true; }
                        }
                    }
                }
            }
        }
        // storey by storey: is there enough wall left to carry what stands on it?
        const n = D.cut >= 0 ? D.cut : B.storeys.length;
        for (let s = 0; s < n; s++) {
            const st = B.storeys[s], L = lay.parts[st.part];
            let all = 0, good = 0;
            for (let f = 0; f < 4; f++) {
                const row = L.faces[f].rows[st.si], w = L.faces[f].Wf / row.n;       // (sections of a storey are near enough equal)
                const carry = st.shop ? D.str : D.hp;
                for (let ci = row.start; ci < row.start + row.n; ci++) { all += w; if (carry[ci] > 0) good += w; }
            }
            const frac = good / Math.max(1, all);
            if (frac < 0.36) { this.collapse(B, D, frac < 0.2 || s === 0 ? s : s + 1); break; }
        }
    }

    // Everything from storey `to` upwards comes down (to 0: the whole building).
    collapse(B, D, to, burnt = false) {
        if (D.cut >= 0 && to >= D.cut) return;
        const g = this.game, fx = this.fx;
        const P = g.playerPos();
        const b = B.parts[0].b;
        const base = to > 0 ? B.storeys[to - 1].floor : B.parts[0].g;
        const fallen = B.top - (to >= B.storeys.length ? B.top - 2 : to > 0 ? B.storeys[to].floor : B.parts[0].g);
        D.cut = to; D.rev++; D.t = this.t;
        D.fires = D.fires.filter((f) => f.s < to);
        if (to === 0) { D.ruin = true; D.fires.length = 0; }
        // lumps rain down round the walls, dust rolls out
        const cam = g.camera.position, near = (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2 < 300 * 300;
        if (near) {
            const mat = B.parts[0].mat.rubble, w = b.w / 2, d = b.d / 2;
            const lumps = Math.min(90, 24 + Math.round(fallen * 1.5));
            for (let i = 0; i < lumps; i++) {
                const a = Math.random() * 6.28, r = 0.3 + Math.random() * 0.85;
                fx.shatter(b.x + Math.cos(a) * w * r, base + 1 + Math.random() * Math.min(fallen, 14), b.z + Math.sin(a) * d * r, 0.6, 0.6, 0.6, burnt ? 0x2a2420 : mat, 1, Math.cos(a) * 0.6, 0.1, Math.sin(a) * 0.6, 5, 0.6 + Math.random() * 0.7);
            }
            for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; fx.dust(b.x + Math.cos(a) * (w + 1), base + 1.5, b.z + Math.sin(a) * (d + 1), 5 + Math.min(8, fallen * 0.2), 2, burnt ? 0.7 : 0.1); }
            fx.dust(b.x, base + 4, b.z, Math.max(w, d) * 1.3, 6);
        }
        const dist = Math.hypot(b.x - P.x, b.z - P.z);
        if (g.audio && g.audio.explosion) g.audio.explosion(b.x, base + 2, b.z, 0.9);        // (a collapse: the thump, the rumble and the debris, from where it stands and late by the distance)
        if (dist < 160 && g.rig) g.rig.addShake(Math.min(1.4, 60 / Math.max(20, dist)));
        if (g.peds) g.peds.scare({ x: b.x, y: base, z: b.z }, 90);
        // whoever is inside is not unhurt
        if (this.I.inside && this.I.inside.o.id === B.id && g.mode === 'foot') {
            g.weapons.damagePlayer(to === 0 ? 70 : 35);
            g.ui.message('The building is coming down!', 3);
        }
        // the ground of a ruin is its rubble: lift whatever stood inside onto it
        if (to === 0) for (const v of g.vehicles) { const vp = v.pos || v.group.position; if (vp.x > B.x0 && vp.x < B.x1 && vp.z > B.z0 && vp.z < B.z1) { vp.y = Math.max(vp.y, this.I.moundAt(B, vp.x, vp.z) + 0.6); if (v.damage !== undefined) v.damage += 0.6; } }
        if (to === 0 && g.mode === 'foot') { const pp = g.player.pos; if (pp.x > B.x0 && pp.x < B.x1 && pp.z > B.z0 && pp.z < B.z1) pp.y = this.I.moundAt(B, pp.x, pp.z) + 0.1; }
        if (D.mine && g.ui && to === 0) g.ui.message('The building is a ruin', 3);
    }

    // ------------------------------------------------------------------ disasters
    // What a quake, a gale or a flood does to one building near the player: every wall section throws the dice.
    bulk(B, D, E, kind) {
        const lay = B.lay;
        let seed = (B.seed ^ Math.floor(this.t * 1000) ^ (D.rev * 7919)) >>> 0;
        const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
        const nTot = B.storeys.length;
        for (let k = 0; k < B.parts.length; k++) {
            const p = B.parts[k], L = lay.parts[k], left = D.left(B, k);
            for (let s = 0; s < left; s++) {
                const gs = (p.s0 ?? nTot) + s;
                // how hard this storey is taken
                let w = 1;
                if (kind === 'quake') w = 0.8 + 0.5 * gs / Math.max(1, nTot);
                else if (kind === 'wind') w = 0.25 + 1.1 * gs / Math.max(1, nTot - 1 || 1);
                else if (kind === 'flood') w = k === 0 && s === 0 ? 1 : 0;
                if (w <= 0) continue;
                const st = L.st[s];
                const strength = st.shop ? 45 : p.mat.strength;
                const ratio = E * w / strength;
                for (let f = 0; f < 4; f++) {
                    const row = L.faces[f].rows[s];
                    for (let i = 0; i < row.cells.length; i++) {
                        const ci = row.start + i;
                        if (D.hp[ci] === 0) continue;
                        const c = row.cells[i];
                        // glass
                        if (E * w > 4) for (let o = 0; o < c.ops.length; o++) {
                            const op = c.ops[o];
                            if (op.door || !(op.kind === 'win' || op.kind === 'shopwin') || (D.glass[ci] >> o) & 1) continue;
                            if (rnd() < Math.min(0.9, E * w / 40)) { D.glass[ci] |= 1 << o; D.broken++; D.rev++; this.sill(B, k, s, op); }
                        }
                        const r = rnd();
                        if (st.shop) { const rs = E * w / p.mat.strength; if (rs > 0.25 && rnd() < (rs - 0.25) * 0.5) D.str[ci] = 0; }
                        if (ratio > 0.25 && r < (ratio - 0.25) * 0.5) this.fell(B, D, k, f, s, i, FACE_N[f][0], 0, FACE_N[f][1]);
                        else if (ratio > 0.1 && r < ratio) { const hp = Math.max(1, D.hp[ci] - Math.round(120 * Math.min(1, ratio))); if (hp < 150 && D.hp[ci] >= 150) D.rev++; D.hp[ci] = hp; }
                    }
                }
            }
        }
        // wind lifts roofs, a quake cracks floors
        if (kind === 'wind' || kind === 'quake') {
            const s = (D.cut >= 0 ? D.cut : nTot) - 1;
            if (s >= 0) {
                const p = B.parts[B.storeys[s].part], g = slabGrid(B, s);
                const pr = Math.min(0.7, E / (kind === 'wind' ? p.mat.strength * 1.2 : 900));
                if (pr > 0.08) for (let j = 0; j < g.gz; j++) for (let i = 0; i < g.gx; i++) if (rnd() < pr * 0.6) { const slab = D.slab(B, s, true); if (slab[j * g.gx + i]) { slab[j * g.gx + i] = 0; D.rev++; D.gone++; this.fx.shatter(g.x0 + (i + 0.5) * g.cw, B.top, g.z0 + (j + 0.5) * g.cd, g.cw / 2, 0.2, g.cd / 2, p.mat.rubble, 3, 0, kind === 'wind' ? 1.5 : 0, 0, 5); } }
            }
        }
        if (kind === 'flood') for (const d of B.doors) if (!d.broken && rnd() < Math.min(0.8, E / 60)) this.breakDoor(B, D, d, -d.nx, -d.nz);
    }

    // The same for a building far from the player: either it stands or it does not.
    bulkFar(id, E, kind, out) {
        if (kind !== 'quake') return;
        const e = this.reg.byId.get(id), b = e.b;
        const D0 = this.states.get(id);
        if (D0 && D0.ruin) return;
        // a rough strength from its style, without resolving the building
        const seed = Math.abs(Math.sin(b.seed * 9973 + this.t * 3.3) * 43758.5) % 1;
        if (E < 300 || seed > (E - 300) / 1500) return;
        this.states.set(id, { id, compact: true, cut: 0, ruin: true, scorch: 0, mine: false, rev: 1, t: this.t, n: 0, gone: 0, broken: 0, health: () => 0 });
        const B = this.reg.cache.get(id);
        if (B) this.squash(B, this.states.get(id)); else { this.I.hideBox(e.b); for (const u of e.ups) this.I.hideBox(u.b); }
        const c = this.reg.colliderOf(b, b.y0 + b.bury);
        if (c) c.alive = false;
        out.buildings++; out.collapsed++;
    }

    // ------------------------------------------------------------------ explosions
    blast(x, y, z, energy = 500, radius = 7, opts = {}) {
        const g = this.game, fx = this.fx;
        const cam = g.camera.position, dist = Math.hypot(x - cam.x, y - cam.y, z - cam.z);
        if (dist < 400) fx.fireball(x, y, z, Math.min(9, radius * 0.6));
        if (!opts.quiet && g.audio && g.audio.explosion) g.audio.explosion(x, y, z, Math.max(0.5, Math.min(2.2, Math.sqrt(energy / 500))));        // (the blast itself, from there: audio/oneshots.js)
        if (dist < 70 && g.rig) g.rig.addShake(Math.min(1.5, 14 / Math.max(4, dist)));
        const res = this.damageAt(x, y, z, radius, energy, 'blast', opts);
        // people, the player, vehicles
        const P = g.playerPos();
        const dp = Math.hypot(P.x - x, P.y + 1 - y, P.z - z);
        if (dp < radius) {
            const hurt = 110 * (1 - dp / radius) ** 1.5 * Math.min(1, energy / 500);
            if (g.mode === 'foot') { g.weapons.damagePlayer(hurt); if (dp < radius * 0.6) { g.player.knock = Math.max(g.player.knock, 1.6); g.player.vel.set((P.x - x) / (dp || 1) * 7, 4, (P.z - z) / (dp || 1) * 7); } } else g.weapons.damagePlayer(hurt * 0.35);
        }
        if (g.peds) {
            g.peds.forNear(x, z, radius, (p) => { const d = Math.hypot(p.x - x, p.z - z); g.peds.shot(p, 160 * (1 - d / radius), (p.x - x) / (d || 1), (p.z - z) / (d || 1), false); });
            g.peds.scare({ x, y, z }, radius * 6);
        }
        for (const v of g.vehicles) {
            const vp = v.pos || v.group.position;
            const d = Math.hypot(vp.x - x, vp.y - y, vp.z - z);
            if (d > radius + 2 || !v.vel) continue;
            const k = (1 - d / (radius + 2)) * Math.min(1.5, energy / 500);
            v.awake = true;
            v.vel.x += (vp.x - x) / (d || 1) * 9 * k; v.vel.z += (vp.z - z) / (d || 1) * 9 * k; v.vel.y += 4 * k;
            if (v.angVel) { v.angVel.x += (Math.random() - 0.5) * 4 * k; v.angVel.z += (Math.random() - 0.5) * 4 * k; }
            if (v.crash) v.crash(x, y, z, (vp.x - x) / (d || 1), (vp.z - z) / (d || 1), 8 + 18 * k);
        }
        { const R = g.crimes && g.crimes.response; if (R && R.heliBlast) R.heliBlast(x, y, z, radius, energy, !!opts.byPlayer); }
        // SLOW-MOTION MOMENTS (game/slowmo.js): a blast that catches several things (people, cars, the job's police)
        if (g.slowmo && !opts.quiet) {
            let caught = 0;
            if (g.peds) g.peds.forNear(x, z, radius, () => { caught++; });
            for (const v of g.vehicles) { const vp = v.pos || v.group.position; if (Math.hypot(vp.x - x, vp.z - z) < radius + 2) caught++; }
            if (g.four && g.four.foes) for (const f of g.four.foes.list) if (f.alive && Math.hypot(f.x - x, f.z - z) < radius) caught++;
            g.slowmo.event('blast', { x, y, z }, { byPlayer: !!opts.byPlayer, caught });
        }
        if (g.police && opts.byPlayer) g.police.crime('shootped', P);
        // fire catches where the blast was
        if (!opts.noFire && energy >= 300) { this.ignite(x, y, z); if (energy > 1200) for (let i = 0; i < 3; i++) this.ignite(x + (Math.random() - 0.5) * radius, y, z + (Math.random() - 0.5) * radius); }
        // other things that can go off
        for (const c of this.world.colliders.query(x, z, radius)) {
            if (!c.alive || !c.explosive || c.exploded) continue;
            const d = Math.hypot(c.x - x, c.z - z);
            if (d < radius) { c.exploded = true; this.queue.push({ x: c.x, y: (c.y0 + c.y1) / 2, z: c.z, energy: c.explosive, radius: c.blastR || 9, t: 0.15 + Math.random() * 0.3, col: c, byPlayer: opts.byPlayer }); }
        }
        return res;
    }

    // Something explosive was shot (a fuel pump, a gas bottle).
    explodeCollider(c, byPlayer) {
        if (c.exploded) return;
        c.exploded = true;
        this.queue.push({ x: c.x, y: (c.y0 + c.y1) / 2, z: c.z, energy: c.explosive, radius: c.blastR || 9, t: 0.05, col: c, byPlayer });
    }
    // A storage tank takes a few bullets before it goes.
    tankHit(c, H, dmg) {
        const hp = (this.tankHp.get(c) ?? 240) - dmg;
        this.tankHp.set(c, hp);
        this.fx.flame(H.x, H.y, H.z, 0.5, 0.4);
        if (hp > 0 || c.exploded) return;
        c.exploded = true;
        this.queue.push({ x: c.x, y: c.y0 + Math.min(4, (c.y1 - c.y0) / 2), z: c.z, energy: 6000, radius: Math.min(26, 12 + c.r * 1.6), t: 0.3, byPlayer: true, tank: c });
    }

    // ------------------------------------------------------------------ every frame
    update(dt) {
        const t0 = performance.now();
        this.t += dt;
        if (this.deferred.length) { const d = this.deferred; this.deferred = []; for (const fn of d) fn(); }
        if (this.crashJobs.length) this.crashStep();
        // a disaster reaches the buildings one after another, a couple of milliseconds a frame
        while (this.bulkJobs.length) { this.bulkOne(this.bulkJobs.shift()); if (performance.now() - t0 > 2) break; }
        for (let i = this.queue.length - 1; i >= 0; i--) {
            const q = this.queue[i];
            q.t -= dt;
            if (q.t > 0) continue;
            this.queue.splice(i, 1);
            if (q.col) { q.col.alive = false; if (q.col.onExplode) q.col.onExplode(q.col); }
            this.blast(q.x, q.y, q.z, q.energy, q.radius, { byPlayer: q.byPlayer });
            if (q.tank) for (let k = 0; k < 5; k++) this.fx.fireball(q.x + (Math.random() - 0.5) * 6, q.y + k * 2.5, q.z + (Math.random() - 0.5) * 6, 7);
        }
        this.fireTick += dt;
        if (this.fireTick > 0.1) { this.stepFire(this.fireTick); this.fireTick = 0; }
        this.fx.update(dt, this.game.camera.position, this.fireAt, this.I.lampAt());
        const ms = performance.now() - t0;
        this.perf.last = ms; if (ms > this.perf.max) this.perf.max = ms;
    }

    // ------------------------------------------------------------------ what is drawn
    // Cracks on sections that are close to falling, soot where it burnt.
    overlay(B, D) {
        if (D.compact) return null;
        const G = new GeoBuf();
        G.uv = [];
        const lay = B.lay;
        const quad = (p, f, a0, a1, y0, y1, u0) => {
            const A = facePoint(p.b, f, a0, 0.03, pt), ax = A.x, az = A.z, Bq = facePoint(p.b, f, a1, 0.03, pt2);
            G.quad(ax, p.g + y0, az, ax, p.g + y1, az, Bq.x, p.g + y1, Bq.z, Bq.x, p.g + y0, Bq.z, FACE_N[f][0], 0, FACE_N[f][1], 0xffffff);
            G.uv.push(u0, 0, u0, 1, u0 + 0.5, 1, u0 + 0.5, 0);
        };
        for (let k = 0; k < B.parts.length; k++) {
            const p = B.parts[k], L = lay.parts[k], left = D.left(B, k);
            for (let f = 0; f < 4; f++) for (let s = 0; s < left; s++) {
                const row = L.faces[f].rows[s], st = L.st[s];
                const y1 = s + 1 < L.st.length ? L.st[s + 1].y : p.H;
                for (let i = 0; i < row.n; i++) {
                    const ci = row.start + i;
                    if (D.hp[ci] === 0 || (D.hp[ci] >= 150 && D.soot[ci] <= 60)) continue;
                    const c = row.cells[i];
                    if (D.hp[ci] < 150) quad(p, f, c.a0, c.a1, st.y, y1, 0);
                    if (D.soot[ci] > 60) quad(p, f, c.a0 - 0.3, c.a1 + 0.3, st.y + (y1 - st.y) * 0.25, y1 + (y1 - st.y) * 0.45, 0.5);
                }
            }
        }
        if (!G.count) return null;
        const m = new THREE.Mesh(G.geometry(), this.overlayMat);
        m.name = 'destruction:overlay';
        m.renderOrder = 2;
        return m;
    }

    // Inside a storey: the floor where it burnt.
    dress(G, B, D, s) {
        if (!D.burnt || !D.burnt.size) return;
        const g = slabGrid(B, s), y = B.storeys[s].floor + 0.02;
        for (let j = 0; j < g.gz; j++) for (let i = 0; i < g.gx; i++) if (D.burnt.has(bkey(s, i, j))) G.flat(g.x0 + i * g.cw, g.z0 + j * g.cd, g.x0 + (i + 1) * g.cw, g.z0 + (j + 1) * g.cd, y, 0x15120f);
    }

    // The heap a collapse leaves: over the whole plot for a ruin, on the top floor otherwise.
    rubble(G, B, D) {
        const p0 = B.parts[0];
        const col = D.scorch > 0.5 ? 0x2c2622 : p0.mat.rubble;
        let seed = B.seed >>> 0;
        const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
        const ruin = D.ruin;
        const p = ruin ? p0 : B.parts[B.storeys[Math.max(0, D.cut - 1)].part];
        const base = ruin ? p0.g : B.storeys[D.cut - 1].floor;
        const x0 = p.x0, x1 = p.x1, z0 = p.z0, z1 = p.z1;
        const nx = Math.max(3, Math.min(10, Math.round((x1 - x0) / 3))), nz = Math.max(3, Math.min(10, Math.round((z1 - z0) / 3)));
        const hm = ruin ? Math.min(4.5, 1.2 + (B.top - B.storeys[0].floor) * 0.09) : Math.min(1.3, 0.5 + (B.top - base) * 0.03);
        const H = [];
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
            const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz;
            const e = Math.max(0, Math.min(x - x0, x1 - x, z - z0, z1 - z));
            const k = Math.min(1, e / Math.max(2, Math.min(x1 - x0, z1 - z0) * 0.3));
            H.push(base + (ruin ? hm * k : hm * k * (0.3 + 0.7 * rnd())) + (i && j && i < nx && j < nz ? (rnd() - 0.5) * 0.5 * k : 0) + 0.03);
        }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
            const xa = x0 + (x1 - x0) * i / nx, xb = x0 + (x1 - x0) * (i + 1) / nx, za = z0 + (z1 - z0) * j / nz, zb = z0 + (z1 - z0) * (j + 1) / nz;
            const h00 = H[j * (nx + 1) + i], h10 = H[j * (nx + 1) + i + 1], h01 = H[(j + 1) * (nx + 1) + i], h11 = H[(j + 1) * (nx + 1) + i + 1];
            G.quad(xa, h00, za, xa, h01, zb, xb, h11, zb, xb, h10, za, 0, 1, 0, col, 0, 0.7 + rnd() * 0.5);
        }
        // slabs and stumps of wall sticking out of it
        const n = ruin ? 10 : 4;
        for (let i = 0; i < n; i++) {
            const x = x0 + 1 + rnd() * Math.max(0.1, x1 - x0 - 2), z = z0 + 1 + rnd() * Math.max(0.1, z1 - z0 - 2), w = 0.6 + rnd() * 2.2, d = 0.25 + rnd() * 0.5, h = 0.4 + rnd() * (ruin ? 2.6 : 1.0);
            const y = ruin ? this.I.moundAt(B, x, z) - 0.3 : base;
            if (rnd() < 0.5) G.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, col, 47); else G.box(x - d / 2, y, z - w / 2, x + d / 2, y + h, z + w / 2, col, 47);
        }
    }

    // What the city's own mesh shows of a building that is no longer open: nothing of a
    // ruin, the storeys that are left of one that lost its top.
    squash(B, D) {
        for (let k = 0; k < B.parts.length; k++) {
            const p = B.parts[k], b = p.b;
            const n = B.lay ? B.lay.parts[k].st.length : (p.storeys ? p.storeys.length : 1);
            let left = n;
            if (D.ruin) left = 0;
            else if (D.cut >= 0) left = p.s0 === undefined ? (D.cut >= B.storeys.length ? n : 0) : Math.max(0, Math.min(n, D.cut - p.s0));
            if (left <= 0) { this.I.hideBox(b); continue; }
            if (left < n && p.storeys) this.I.boxHeight(b, b.bury + p.storeys[left].y);
            else this.I.showBox(b);
        }
    }

    // ------------------------------------------------------------------ saved with the game
    serialize() {
        const list = [];
        for (const D of this.states.values()) if (D.mine && (D.ruin || D.cut >= 0 || (D.scorch || 0) > 0.3)) list.push(D);
        list.sort((a, b) => b.t - a.t);
        const out = list.slice(0, SAVE).map((D) => [D.id, D.ruin ? 0 : D.cut, Math.round((D.scorch || 0) * 100)]);
        for (const r of this.pendingRestore.values()) if (out.length < SAVE) out.push(r);
        return out;
    }
    // From a save: [[id, storeys left (0 a ruin, -1 all), scorch %]]. A building whose part of
    // the map is not there yet is wrecked when it appears.
    restore(list) {
        this.reset();
        if (!Array.isArray(list)) return;
        for (const r of list) {
            if (!Array.isArray(r) || r.length !== 3) continue;      // (a save from before ids were places)
            if (this.reg.byId.has(r[0])) this.applyRestore(r); else this.pendingRestore.set(r[0], r);
        }
    }
    applyRestore(r) {
        const [id, cut, sc] = r;
        const B = this.reg.get(id);
        if (!B) return;
        layoutOf(B);
        const D = { id, compact: true, cut, ruin: cut === 0, scorch: (sc || 0) / 100, mine: true, rev: 1, t: 0, n: B.storeys.length, gone: 0, broken: 0, health: () => (cut === 0 ? 0 : 0.5) };
        this.states.set(id, D);
        if (cut >= 0) this.squash(B, D);
        for (let k = 0; k < B.parts.length; k++) { const p = B.parts[k]; if (p.col) p.col.alive = !(D.ruin || (cut >= 0 && (p.s0 === undefined || cut - p.s0 <= 0))); }
    }
    // A new game: every building whole again.
    reset() {
        for (const o of this.I.list.slice()) this.I.close(o);
        for (const D of this.states.values()) {
            const e = this.reg.byId.get(D.id);
            if (!e) continue;
            const B = this.reg.cache.get(D.id);
            for (const q of [e, ...e.ups]) this.I.showBox(q.b);
            if (B) { for (const p of B.parts) if (p.col) p.col.alive = true; for (const d of B.doors) { d.broken = false; d.open = 0; d.want = 0; } B.lay = null; } else { const c = this.reg.colliderOf(e.b, e.b.y0 + e.b.bury); if (c) c.alive = true; }
        }
        this.pendingRestore.clear(); this.bulkJobs.length = 0; this.deferred.length = 0; this.crashJobs.length = 0;
        this.states.clear(); this.burning.length = 0; this.queue.length = 0; this.tankHp.clear();
        this.fx.clear();
    }
}
