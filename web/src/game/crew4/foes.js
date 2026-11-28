// The people the four fight on a job: the target's guards, police on foot who arrive by
// car in waves, and the tactical team (SWAT: armour, rifles, some of them up on a roof).
// They are figures of people.js with a rifle each (one instanced rifle for all of them),
// and they fight with tactics of their own, simpler than the crew's: each picks the
// enemy it can see (the player or one of the AI crew) that is nearest and most dangerous,
// moves to cover that shelters it from that enemy, shoots from there, keeps its head
// down when it is fired at (suppressed), and the tactical team moves up cover to cover.
//
// The player's bullets find them through the weapons' `targets` hook (weapons.js cast()
// asks game.weapons.targets.rayHit, the shooting range's hook: never both at once), the
// crew's through squad.js; a blast (ordnance.boom) hurts them too.

import * as THREE from 'three';
import { gunParts, gunGeometry, gunMaterial } from '../gunmesh.js';
import { gunOf } from '../weapondata.js';
import { gunHand } from '../characters.js';
import { pickLook } from '../humanroster.js';
import { walk, stuck } from './tactics.js';

const MAX = 16;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _h = { x: 0, y: 0, z: 0 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// what each kind is like
export const KINDS = {
    guard: { hp: 70, armour: 0, acc: 0.2, dmg: 8, rate: [0.9, 1.6], speed: 3.2, look: { shirt: 0x5a6068, pants: 0x2a2d33, hat: 0x2a2d33 }, threat: 1 },
    police: { hp: 80, armour: 0, acc: 0.24, dmg: 9, rate: [0.8, 1.4], speed: 3.8, look: { shirt: 0x1a2b52, pants: 0x10182c }, threat: 1.3 },
    swat: { hp: 90, armour: 40, acc: 0.3, dmg: 11, rate: [0.45, 0.9], speed: 3.6, look: { shirt: 0x1c1f24, pants: 0x1c1f24, hat: 0x121418 }, threat: 2 },
};

export class Foes {
    constructor(game, squad) {
        this.game = game;
        this.squad = squad;
        this.list = [];
        this.idle = [];              // actors made once and kept for the next foe
        this.next = 0;
        this.thinkAt = 0;
        this.stats = { spawned: 0, killed: 0, shots: 0, hitsOnCrew: 0, hitsOnPlayer: 0 };
        // the rifle, once for all of them
        this.spec = gunParts(gunOf('m4a1'), {});
        this.guns = new THREE.InstancedMesh(gunGeometry(this.spec), gunMaterial(), MAX);
        this.guns.frustumCulled = false; this.guns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < MAX; i++) this.guns.setMatrixAt(i, ZERO);
        this.guns.visible = false;
        this.guns.raycast = () => {};
        game.scene.add(this.guns);
        try { this.guns.visible = true; game.renderer.compile(this.guns, game.camera); } catch (e) { /* compiled when first drawn */ }
        this.guns.visible = false;
        // the player's bullets
        this.hitter = { rayHit: (...a) => this.rayHit(...a), struck: (H, d) => this.struck(H, d) };
    }
    alive() { let n = 0; for (const f of this.list) if (f.alive) n++; return n; }
    live() { return this.list.filter((f) => f.alive); }

    // ------------------------------------------------------------------ spawning
    // A foe of `kind` at (x, z). o: { roof: y, hold: true (stays put), yaw }
    add(kind, x, z, o = {}) {
        if (this.list.filter((f) => f.alive).length >= MAX) return null;
        const g = this.game, K = KINDS[kind] || KINDS.police;
        const slot = this.freeSlot();
        if (slot < 0) return null;
        const y = o.roof !== undefined ? o.roof : g.world.groundAt(x, z, 500);
        const f = { id: `f${this.next++}`, kind, K, slot, x, y, z, yaw: o.yaw || 0, hp: K.hp, armour: K.armour, alive: true, deadT: 0, roof: o.roof !== undefined, hold: !!o.hold, goal: null, cover: null, target: null, fireT: 1 + Math.random(), supp: 0, thinkT: Math.random() * 0.4, pitch: 0, speed: 0, stuckT: 0, side: Math.random() < 0.5 ? 1 : -1, lastShotT: -9, hitT: -9, peek: 0, moving: false };
        f.actor = this.actor(kind, slot);
        if (f.actor) f.actor.foe = f;
        this.list.push(f);
        this.stats.spawned++;
        return f;
    }
    freeSlot() { const used = new Set(this.list.map((f) => f.slot)); for (let i = 0; i < MAX; i++) if (!used.has(i)) return i; return -1; }
    actor(kind, slot) {
        const g = this.game, pe = g.people;
        if (!pe) return null;
        const K = KINDS[kind];
        const look = { ...pickLook('officer'), skin: [0xf1c8a8, 0xc68c64, 0x9a6a46, 0x6e4a32][slot % 4], hair: 0x14161c, height: 1.02, build: kind === 'swat' ? 1.2 : 1.05, female: slot % 4 === 1, sleeves: 1, shorts: false, shoes: 0x101010, ...K.look };
        const a = pe.actor(look);
        a.update = (dt) => this.pose(a, dt);
        return a;
    }
    // Police arrive: n of a kind at a point (round a car of theirs, which is cover too).
    wave(kind, at, n, o = {}) {
        const out = [];
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, r = 2.5 + Math.random() * 1.5;
            const f = this.add(kind, at.x + Math.cos(a) * r, at.z + Math.sin(a) * r, o);
            if (f) out.push(f);
        }
        return out;
    }
    clear() {
        const pe = this.game.people;
        for (const f of this.list) if (f.actor && pe) pe.release(f.actor);
        this.list.length = 0;
        for (let i = 0; i < MAX; i++) this.guns.setMatrixAt(i, ZERO);
        this.guns.instanceMatrix.needsUpdate = true;
        this.guns.visible = false;
    }

    // ------------------------------------------------------------------ damage
    damage(f, dmg, from, head = false) {
        if (!f.alive) return false;
        let d = dmg * (head ? (f.kind === 'swat' ? 2 : 3) : 1);
        if (f.armour > 0 && !head) { const a = Math.min(f.armour, d * 0.6); f.armour -= a; d -= a; }
        f.hp -= d;
        f.hitT = this.game.realTime;
        f.supp = Math.min(1, f.supp + 0.5);
        if (from && from.x !== undefined) f.lastFrom = { x: from.x, z: from.z };
        if (f.hp <= 0) {
            f.alive = false; f.deadT = 0; f.goal = null;
            this.stats.killed++;
            if (f.cover) { f.cover.by = null; f.cover = null; }
            const W = this.game.weapons;
            if (W && this.game.settings.blood !== false) setTimeout(() => { try { W.bloodPool(f.x, f.y, f.z); } catch (e) { /* gone */ } }, 600);
            return true;
        }
        return false;
    }
    // near misses keep their heads down
    suppress(f, k) { if (f.alive) f.supp = Math.min(1, f.supp + k); }

    // weapons.js: the first foe along the ray within `best` metres
    rayHit(ox, oy, oz, dx, dy, dz, best, H) {
        const prev = this.prevTargets;
        if (prev && prev.rayHit) best = prev.rayHit(ox, oy, oz, dx, dy, dz, best, H);
        for (const f of this.list) {
            if (!f.alive) continue;
            const h = f.crouch ? 1.25 : 1.8;
            const t = rayCyl(ox, oy, oz, dx, dy, dz, f.x, f.z, 0.3, f.y, f.y + h, best);
            if (t >= 0 && t < best) { best = t; H.kind = 'target'; H.ref = f; H.foe = true; H.head = oy + dy * t > f.y + h - 0.28; H.nx = -dx; H.ny = 0; H.nz = -dz; }
        }
        return best;
    }
    struck(H, dmg) {
        if (!H.foe) { const prev = this.prevTargets; if (prev && prev.struck) prev.struck(H, dmg); return; }
        const g = this.game, W = g.weapons, f = H.ref;
        if (W) {
            W.sound.hit('body', 1);
            if (g.settings.blood !== false) W.fx.burst(H.x, H.y, H.z, -H.nx * 0.7, 0.2, -H.nz * 0.7, 8, 0x8c0b0b, 3.2, 0.03, 9.8, 0.5, 0.45);
            else W.fx.burst(H.x, H.y, H.z, H.nx, 0.3, H.nz, 5, 0xd8d2c4, 2, 0.03, 6, 0.35);
        }
        const P = g.playerPos();
        const dead = this.damage(f, dmg, P, H.head);
        if (W && W.noteMark) W.noteMark(dead ? (H.head ? 'head' : 'kill') : 'hit');
        if (dead && this.squad) this.squad.onFoeKilled(f, 'player');
        if (f.kind !== 'guard' && g.police) g.police.crime('shootcop', P);
    }
    // ordnance.boom: a blast hurts foes in its radius
    blast(x, y, z, R, energy) {
        for (const f of this.list) {
            if (!f.alive) continue;
            const d = Math.hypot(f.x - x, f.y + 1 - y, f.z - z);
            if (d < R) { const dead = this.damage(f, (energy / 3) * (1 - d / R) + 10, { x, z }); if (dead && this.squad) this.squad.onFoeKilled(f, 'blast'); }
            else if (d < R * 2) this.suppress(f, 0.6);
        }
    }

    // ------------------------------------------------------------------ every frame
    update(dt) {
        const g = this.game, S = this.squad;
        if (!this.list.length) { if (this.guns.visible) { this.guns.visible = false; } return; }
        // a few of them think each frame
        let thinks = 3;
        const n = this.list.length;
        for (let k = 0; k < n && thinks > 0; k++) {
            const f = this.list[(this.thinkAt + k) % n];
            if (!f.alive || f.passive) continue;
            f.thinkT -= dt * n / 3;
            if (f.thinkT > 0) continue;
            f.thinkT = 0.5 + Math.random() * 0.3;
            this.think(f);
            thinks--;
        }
        this.thinkAt = (this.thinkAt + 3) % Math.max(1, n);
        for (let i = this.list.length - 1; i >= 0; i--) {
            const f = this.list[i];
            if (!f.alive) {
                f.deadT += dt;
                if (f.deadT > 25) { if (f.actor && g.people) g.people.release(f.actor); this.list.splice(i, 1); }
                continue;
            }
            f.supp = Math.max(0, f.supp - dt * 0.35);
            // moving
            const want = f.goal && !f.hold && !f.roof;
            f.moving = false;
            if (want) {
                const sp = f.K.speed * (f.supp > 0.7 ? 0.6 : 1);
                const d = walk(g, f, f.goal.x, f.goal.z, sp, dt, null);
                f.moving = d > 0.4;
                if (!f.moving) f.goal = null;
                if (stuck(f, dt, f.moving) > 4) { f.goal = null; f.stuckT = 0; }
            }
            // facing and shooting at the target (a guard who does not know yet stands and looks round)
            if (f.passive) { f.target = null; f.yaw += Math.sin(g.realTime * 0.4 + f.slot) * dt * 0.3; continue; }
            const T = f.target;
            if (T && S) {
                const tp = S.posOf(T);
                if (!tp) { f.target = null; continue; }
                const dx = tp.x - f.x, dz = tp.z - f.z, dist = Math.hypot(dx, dz);
                const yaw = f.moving && f.yawMove !== undefined && dist > 12 ? f.yawMove : Math.atan2(dx, dz);
                f.yaw += wrap(yaw - f.yaw) * Math.min(1, dt * 8);
                f.pitch = Math.atan2(tp.y + 1.1 - (f.y + 1.45), Math.max(1, dist));
                f.fireT -= dt;
                // pinned: they keep down and fire less
                const pinned = f.supp > 0.75 && !f.moving;
                f.crouch = !!(f.cover && (!f.peek || pinned));
                if (f.peek > 0) f.peek -= dt;
                if (f.fireT <= 0 && !pinned && f.sees) {
                    f.fireT = f.K.rate[0] + Math.random() * (f.K.rate[1] - f.K.rate[0]);
                    f.peek = 0.7;
                    this.fire(f, T, tp, dist);
                } else if (f.fireT <= 0 && pinned) f.fireT = 0.6;
            } else if (f.moving) f.yaw += wrap(f.yawMove - f.yaw) * Math.min(1, dt * 8);
        }
        this.draw();
    }

    // Choose a target and a place to fight from.
    think(f) {
        const g = this.game, S = this.squad, sight = S.sight;
        if (!S) return;
        // the enemy: seen, near, shooting at us, the player a little more
        let best = null, bs = -1e9;
        for (const T of S.targets()) {
            const tp = S.posOf(T);
            if (!tp) continue;
            const d = Math.hypot(tp.x - f.x, tp.z - f.z);
            if (d > 90) continue;
            const seen = sight.see(`${f.id}>${T.id}`, f.x, f.y + 1.5, f.z, tp.x, tp.y + 1.2, tp.z, 0.5);
            let s = (seen ? 30 : 0) + 40 / (d + 4) + (T.isPlayer ? 3 : 0) + (T.lastShotAt && T.lastShotAt === f.id ? 6 : 0);
            if (T.down) s -= 40;
            if (s > bs) { bs = s; best = T; best._seen = seen; }
        }
        f.target = best;
        f.sees = !!(best && best._seen);
        if (!best || f.hold || f.roof) return;
        const tp = S.posOf(best), d = Math.hypot(tp.x - f.x, tp.z - f.z);
        // is where I am sheltered from the target? (at cover: the guess from its probes)
        const covered = f.cover && S.cover.shelters(f.cover, tp.x, tp.z);
        const tactical = f.kind === 'swat';
        if (covered && !(tactical && f.supp < 0.3 && d > 14 && Math.random() < 0.35)) return;
        // a new cover point: sheltered from the target, between 8 and 32 m from it, near me (the
        // tactical team: nearer the target, bounding forward)
        const C = S.cover, list = C.near(f.x, f.z, tactical ? 16 : 12, S.tmp);
        let pick = null, ps = -1e9;
        for (const p of list) {
            if (p.by && p.by !== f) continue;
            const pd = Math.hypot(p.x - tp.x, p.z - tp.z);
            if (pd < 7 || pd > 34) continue;
            let s = C.shelters(p, tp.x, tp.z) ? 10 : 0;
            s -= Math.hypot(p.x - f.x, p.z - f.z) * 0.25;
            if (tactical) s += (d - pd) * 0.3;
            if (s > ps) { ps = s; pick = p; }
        }
        if (pick) {
            if (f.cover) f.cover.by = null;
            pick.by = f; f.cover = pick; f.goal = { x: pick.x, z: pick.z };
        } else if (d > 28) {
            // nothing near: close in
            f.goal = { x: f.x + (tp.x - f.x) * 0.3, z: f.z + (tp.z - f.z) * 0.3 };
        }
    }

    fire(f, T, tp, dist) {
        const g = this.game, W = g.weapons, S = this.squad;
        if (!W) return;
        // the muzzle, in front of the raised hands
        gunHand(f.pitch, true, _h);
        const cy = Math.cos(f.yaw), sy = Math.sin(f.yaw);
        const mz = _h.z + this.spec.muzzle.z;
        const mx = f.x + _h.x * cy + mz * sy, my = f.y + _h.y + 0.05, mzw = f.z - _h.x * sy + mz * cy;
        const ty = tp.y + (T.isPlayer && g.mode === 'drive' ? 0.6 : 1.15);
        let dx = tp.x - mx, dy = ty - my, dz = tp.z - mzw;
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        W.fx.flash(mx, my, mzw, dx, dy, dz, 0.3);
        W.sound.at(_p.set(mx, my, mzw)).shot(f.kind === 'swat' ? 'rifle' : 'smg', false, 1);
        this.stats.shots++;
        f.lastShotT = g.realTime;
        // the chance: the kind's aim, the distance, a target behind cover (only the head shows)
        let p = f.K.acc * Math.max(0.25, 1.15 - dist / 60);
        const chest = S.sight.see(`${f.id}c${T.id}`, mx, my, mzw, tp.x, tp.y + 1.0, tp.z, 0.4, true);
        if (!chest) p *= 0.3;
        if (T.moving) p *= 0.7;
        p *= 1 - 0.5 * f.supp;
        p *= S.foeAccMul || 1;
        S.shotAt(T, f, dist);
        if (Math.random() < p) {
            W.fx.tracer(mx, my, mzw, tp.x, ty, tp.z, 0.03, 0.07);
            if (T.isPlayer) { W.damagePlayer(f.K.dmg * (g.mode === 'drive' ? 0.4 : 1) * (S.playerDmgMul || 1), f.x, f.z); this.stats.hitsOnPlayer++; }
            else { S.hurt(T, f.K.dmg, f); this.stats.hitsOnCrew++; }
        } else {
            const a = Math.random() * 6.283, r = 0.03 + Math.random() * 0.06;
            dx += Math.cos(a) * r; dy += Math.abs(Math.sin(a)) * r * 0.5; dz += Math.sin(a) * r;
            const k = Math.hypot(dx, dy, dz); dx /= k; dy /= k; dz /= k;
            missShot(this, W, g, mx, my, mzw, dx, dy, dz);
            if (T.isPlayer && W.sound.whizz && dist < 40) W.sound.whizz();
        }
    }

    // ------------------------------------------------------------------ drawing
    pose(a, dt) {
        const f = a.foe;
        const fig = a.fig, an = a.anim;
        if (!f) { fig.visible = false; return; }
        fig.visible = true; fig.detail = 1; fig.parent = null;
        fig.pos.set(f.x, f.y, f.z); fig.yaw = f.yaw;
        fig.setIK('handR', null);
        if (!f.alive) {
            an.playUpperBody(null);
            an.play('down', { k: Math.min(1, f.deadT * 4), side: f.slot % 2 ? 0.5 : -0.5 }, 0.06);
            return;
        }
        if (f.moving) an.move(f.speed || 3, dt);
        else if (f.crouch) an.play('crouch', {}, 0.2);
        else an.play('stand', {}, 0.25);
        an.playUpperBody('aim');
        gunHand(f.pitch, true, _h);
        const cy = Math.cos(f.yaw), sy = Math.sin(f.yaw), yo = f.crouch && !f.moving ? -0.42 : 0;
        _p.set(f.x + _h.x * cy + _h.z * sy, f.y + _h.y + yo, f.z - _h.x * sy + _h.z * cy);
        fig.setIK('handR', _p);
    }
    draw() {
        let any = false;
        for (let i = 0; i < MAX; i++) this.guns.setMatrixAt(i, ZERO);
        for (const f of this.list) {
            if (!f.alive) continue;
            any = true;
            gunHand(f.pitch, true, _h);
            const cy = Math.cos(f.yaw), sy = Math.sin(f.yaw), yo = f.crouch && !f.moving ? -0.42 : 0;
            _p.set(f.x + _h.x * cy + _h.z * sy, f.y + _h.y + yo, f.z - _h.x * sy + _h.z * cy);
            _q.setFromEuler(_e.set(-f.pitch, f.yaw, 0, 'YXZ'));
            _m.compose(_p, _q, _s);
            this.guns.setMatrixAt(f.slot, _m);
        }
        this.guns.visible = any;
        this.guns.instanceMatrix.needsUpdate = true;
    }
    blips(out) { for (const f of this.list) if (f.alive) out.push({ x: f.x, z: f.z, color: f.kind === 'swat' ? '#1e4fff' : f.kind === 'guard' ? '#ff4d4d' : '#3a7bff', size: 3, cat: 'objective', icon: 'dot', label: f.kind === 'swat' ? 'SWAT' : f.kind === 'guard' ? 'Guard' : 'Police', kind: 'armed' }); }
}

// A ray against an upright cylinder (radius r, from y0 to y1). Returns t or -1.
export function rayCyl(ox, oy, oz, dx, dy, dz, cx, cz, r, y0, y1, maxT) {
    const px = ox - cx, pz = oz - cz;
    const a = dx * dx + dz * dz;
    if (a < 1e-8) return -1;
    const b = px * dx + pz * dz, c = px * px + pz * pz - r * r;
    const disc = b * b - a * c;
    if (disc < 0) return -1;
    const s = Math.sqrt(disc);
    let t = (-b - s) / a;
    if (t < 0) t = (-b + s) / a;
    if (t < 0 || t > maxT) return -1;
    const y = oy + dy * t;
    if (y < y0 || y > y1) return -1;
    return t;
}

// A miss: the bullet goes by and lands on the first wall within 60 m (the static colliders
// only: the full bullet path of weapons.js, which marches over the ground too, costs too
// much for a crowd of shooters), with the wall's own puff and sound.
function missShot(o, W, g, x, y, z, dx, dy, dz) {
    const H = o.missH || (o.missH = { kind: null, ref: null, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, head: false, t: 0 });
    const t = g.world.colliders.rayHit(x, y, z, dx, dy, dz, 60, H, false);
    const far = H.col ? t : 60;
    W.fx.tracer(x, y, z, x + dx * far, y + dy * far, z + dz * far, 0.025, 0.06);
    if (H.col) { H.kind = 'static'; H.ref = H.col; H.t = t; H.x = x + dx * t; H.y = y + dy * t; H.z = z + dz * t; try { W.impact(H, dx, dy, dz, 18, false); } catch (e) { /* a surface it does not know */ } }
}
