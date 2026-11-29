// The AI crew of "The Four": the three characters the player is not playing, each with a
// role (inside lead, vault/hacker, crowd control/gunman, getaway driver), a goal from the
// job's step and a plan of its own that changes with what happens.
//
// How they think (one of them each frame, each about ten times a second, under a time
// budget; line-of-sight answers come from a cache with a budget of new casts a frame):
//
//   what they know   every enemy anyone in the crew has seen in the last three seconds
//                    (shared, as if called out), with whom it is shooting at
//   the target       scored by threat: shooting at the crew, near the player, a flanker
//                    (well off to the side of the crew's front), SWAT more than police, in
//                    sight from here, already hit; spread: no more than two on one enemy
//   where to be      cover points (tactics.js CoverMap) scored for shelter from every
//                    known enemy (the probes' guess, then a real ray for the best few), a
//                    line to shoot from, near the player or the job, not taken, not in
//                    the player's line of fire, not in a doorway
//   the choice       in order: down (wait); help a downed friend (the nearest free one,
//                    within the time); their job's own task (the hacker at the vault, the
//                    gunman over the hostages, the driver at the car), from cover near it
//                    when shot at; hurt and under fire: fall back; empty: reload in cover;
//                    in the open under fire: to cover; told to flank: go round; else
//                    shoot from cover (up to fire, down between bursts), suppress a
//                    pinned enemy, throw a grenade at a group or smoke to cover a move
//   the crew         every half second: who goes to a downed friend, a pinned enemy to
//                    flank (one suppresses, one goes round), grenades, callouts
//   the player       follows the player in a wedge (along the player's trail round
//                    corners), keeps the player in sight, steps out of the player's line
//                    of fire and doorways, shares ammunition, obeys the orders (orders.js)
//   stuck            no progress for 3 s: a detour; for 8 s: moved next to the player
//                    where the camera cannot see it happen (the last resort)
//
// The enemies (foes.js) and the police on foot (ai/officers.js, through game.copTarget)
// shoot at the crew; the crew shoots at both.

import * as THREE from 'three';
import { CLIPS } from '../poses.js';
import { gunParts, gunGeometry, gunMaterial } from '../gunmesh.js';
import { gunOf } from '../weapondata.js';
import { gunHand } from '../characters.js';
import { bodyMatrix } from '../carseq.js';
import { Sight, CoverMap, walk, stuck, inside } from './tactics.js';
import { LINES } from './voice.js';
import { P as PI_ } from '../figure.js';

const _h = { x: 0, y: 0, z: 0 }, _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _f = new THREE.Vector3(), _M = new THREE.Matrix4(), _v = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const NAMES = ['Mara', 'Dez', 'Lena', 'Tomas'];

// a crouch behind cover (added to the figures' clips: poses.js)
CLIPS.crouch = function crouch(o, t, f) {
    CLIPS.stand(o, t, f);
    const br = Math.sin(t * 1.6 + f.seed) * 0.01;
    o[PI_.Y] = -0.44 + br; o[PI_.PITCH] = 0.22; o[PI_.SP] = 0.18; o[PI_.HP] = -0.2;
    o[PI_.LHP] = 1.25; o[PI_.RHP] = 0.95; o[PI_.LK] = 1.75; o[PI_.RK] = 1.55; o[PI_.LA] = -0.55; o[PI_.RA] = -0.55;
    o[PI_.LHT] = 0.15; o[PI_.RHT] = 0.15;
};

// the guns the four carry on these jobs
export const ARMS = {
    smg: { gun: 'mp5', sound: 'smg', dmg: 13, gap: 0.11, burst: 4, pause: [0.5, 0.9], mag: 30, reload: 2.2, range: 40, acc: 0.42 },
    rifle: { gun: 'ak47', sound: 'rifle', dmg: 19, gap: 0.14, burst: 3, pause: [0.55, 1.0], mag: 30, reload: 2.4, range: 65, acc: 0.48 },
    carbine: { gun: 'm4a1', sound: 'rifle', dmg: 18, gap: 0.12, burst: 3, pause: [0.45, 0.8], mag: 30, reload: 2.2, range: 70, acc: 0.52 },
    sniper: { gun: 'r700', sound: 'sniper', dmg: 95, gap: 1.6, burst: 1, pause: [1.2, 1.8], mag: 5, reload: 3.0, range: 160, acc: 0.9 },
};
const KIT = ['smg', 'rifle', 'carbine', 'smg'];        // Mara, Dez, Lena, Tomas

export class Squad {
    constructor(game) {
        this.game = game;
        this.sight = new Sight(game);
        this.cover = new CoverMap(game);
        this.mates = [];
        this.active = false;
        this.order = 'follow';       // follow, hold, cover, regroup, attack
        this.quiet = false;          // weapons tight: fire only when fired on
        this.focus = null;           // the enemy the player pointed at
        this.tmp = [];
        this.known = new Map();      // enemy -> { t, x, z } (seen by someone lately)
        this.trail = [];             // the player's path (breadcrumbs every 2 m)
        this.thinkAt = 0;
        this.boardT = 0;
        this.sayT = 0;
        this.nadeT = 0;
        this.ms = { think: 0, frame: 0, n: 0, max: 0, sum: 0 };
        this.stats = this.freshStats();
        this.playerDown = null;
        this.foeAccMul = 1; this.playerDmgMul = 1;
        this.playerProxy = { id: 'player', isPlayer: true, moving: false, down: false, lastShotAt: null };
        // a gun for each of the four, made now (and their programs compiled now)
        this.guns = KIT.map((k) => { const sp = gunParts(gunOf(ARMS[k].gun), {}); const m = new THREE.Mesh(gunGeometry(sp), gunMaterial()); m.visible = false; m.raycast = () => {}; m.userData.spec = sp; game.scene.add(m); return m; });
        this.sniperGun = (() => { const sp = gunParts(gunOf('r700'), {}); const m = new THREE.Mesh(gunGeometry(sp), gunMaterial()); m.visible = false; m.raycast = () => {}; m.userData.spec = sp; game.scene.add(m); return m; })();
        try { for (const m of [...this.guns, this.sniperGun]) m.visible = true; for (const m of [...this.guns, this.sniperGun]) game.renderer.compile(m, game.camera); } catch (e) { /* compiled when first drawn */ }
        for (const m of [...this.guns, this.sniperGun]) m.visible = false;
        this.foes = null;            // set by index.js
    }
    freshStats() { return { mates: {}, teleports: 0, revives: 0, playerRevived: 0, flanks: 0, suppress: 0, grenades: 0, smokes: 0, ammoShared: 0, callouts: 0, kills: 0, orders: {} }; }
    statOf(i) { return this.stats.mates[i] || (this.stats.mates[i] = { underFire: 0, covered: 0, dealt: 0, taken: 0, kills: 0, shots: 0, hits: 0, downs: 0, reloads: 0, reloadsInCover: 0, exposedT: 0 }); }

    // ------------------------------------------------------------------ the crew on a job
    // roles: { inside, hacker, gunman, driver } -> character index. Starts the three AI members.
    begin(roles, o = {}) {
        this.end();
        const g = this.game;
        this.active = true; this.wasDown = false;
        this.roles = { ...roles };
        this.order = 'follow'; this.quiet = !!o.quiet; this.focus = null;
        this.stats = this.freshStats();
        this.sniper = !!o.sniper;
        this.known.clear(); this.trail.length = 0; this.sight.clear();
        const P = g.playerPos();
        let k = 0;
        for (let i = 0; i < 4; i++) {
            if (i === g.who) continue;
            if (this.absent && this.absent.has(i)) continue;      // CREW HEIST CALLS: not on this job (game/crewcall.js)
            const a = (k++ / 3) * Math.PI * 2 + 0.6;
            const m = this.makeMate(i, P.x + Math.cos(a) * 2.2, P.z + Math.sin(a) * 2.2);
            this.mates.push(m);
        }
        this.hookOfficers();
        return this.mates;
    }
    makeMate(i, x, z) {
        const g = this.game, R = g.roster;
        const c = R ? R.chars[i] : null;
        const role = Object.keys(this.roles).find((r) => this.roles[r] === i) || 'gunman';
        const arm = ARMS[this.sniper && role === 'gunman' ? 'sniper' : KIT[i]];
        // CREW AI (round 12): the crew's skills as they have grown with jobs (crew4/skills.js)
        const sk = g.crewSkills ? g.crewSkills.mateSkills(`c${i}`) : c ? c.def.skills : { shooting: 0.5, strength: 0.5, driving: 0.5, stealth: 0.5 };
        const m = {
            i, id: `m${i}`, name: NAMES[i], role, arm, sk, x, y: g.world.groundAt(x, z, 500), z, yaw: 0, hp: 100, maxHp: 100,
            down: false, downT: 0, out: false, goal: null, target: null, sees: false, fireT: 0.6, burstLeft: 0, mag: arm.mag, reloadT: 0,
            crouch: false, moving: false, speed: 0, pitch: 0, shotAtT: -9, shotBy: null, supp: 0, stuckT: 0, progT: 0, task: null,
            car: null, seat: 0, bags: 0, nades: g.ordnance ? 2 : 0, smokes: g.ordnance ? 1 : 0, coverPt: null, flank: null, revive: null, reviveT: 0,
            lastShotAt: null, losPlayerT: 0, thinkT: 0, action: 'follow', peekT: 0, hurtSaid: false, side: 1,
        };
        m.gun = this.sniper && role === 'gunman' ? this.sniperGun : this.guns[i];
        if (g.people) {
            m.actor = g.people.actor(R ? R.lookOf(c) : {});
            m.actor.update = (dt) => this.pose(m, dt);
        }
        return m;
    }
    end() {
        const g = this.game;
        for (const m of this.mates) { if (m.actor && g.people) g.people.release(m.actor); if (m.coverPt) m.coverPt.by = null; m.gun.visible = false; }
        this.mates.length = 0;
        this.active = false;
        this.cover.clear();
        this.known.clear();
        if (this.playerDown) this.playerDown = null;
        this.focus = null;
    }
    mateOf(i) { return this.mates.find((m) => m.i === i) || null; }
    // who has a role: 'player' or the mate
    holder(role) { const i = this.roles ? this.roles[role] : -1; if (i === this.game.who) return 'player'; return this.mateOf(i); }
    posOfRole(role) { const h = this.holder(role); return h === 'player' ? this.game.playerPos() : h; }

    // The player becomes character j (a switch on the job): the mate who was j takes the
    // player's place and body, seamlessly (squad.js keeps the actor of each character).
    swap(j) {
        const g = this.game, m = this.mateOf(j);
        if (!m) return null;
        const old = g.who, P = g.playerPos(), W = g.weapons;
        const before = { x: P.x, y: P.y, z: P.z, yaw: g.mode === 'foot' ? g.player.yaw : 0, hp: W ? W.health : 100, car: g.mode === 'drive' ? g.vehicle : null };
        const R = g.roster, c = R ? R.chars[old] : null;
        // the mate becomes the old character
        const nm = this.makeMate(old, before.x, before.z);
        nm.hp = Math.max(30, before.hp);
        nm.task = m.task; nm.bags = m.bags;
        const idx = this.mates.indexOf(m);
        if (m.actor && g.people) g.people.release(m.actor);
        if (m.coverPt) m.coverPt.by = null;
        m.gun.visible = false;
        this.mates[idx] = nm;
        return { from: before, to: m, mate: nm, oldChar: c };
    }

    // ------------------------------------------------------------------ for the foes
    targets() {
        const out = this.tmpT || (this.tmpT = []);
        out.length = 0;
        if (!this.playerDown) out.push(this.playerProxy);
        for (const m of this.mates) if (!m.down && !m.out && !m.car) out.push(m);
        return out;
    }
    posOf(T) {
        if (!T) return null;
        if (T.isPlayer) { const P = this.game.playerPos(); const o = this.ppos || (this.ppos = { x: 0, y: 0, z: 0 }); o.x = P.x; o.y = P.y; o.z = P.z; return o; }
        if (T.down || T.out) return null;
        return T;
    }
    // a foe (or an officer) fired at T from distance d
    shotAt(T, f, d) {
        const now = this.game.realTime;
        T.shotAtT = now; T.shotBy = f;
        if (!T.isPlayer) { T.supp = Math.min(1, (T.supp || 0) + 0.2); }
        else this.playerShotAtT = now;
        void d;
    }
    hurt(m, dmg, from) {
        if (m.down || m.out) return;
        // (strength: a little less; on a loud job the crew wears body armour: two thirds)
        const k = (1 - 0.25 * (m.sk.strength || 0)) * (this.wentLoud ? 0.65 : 1);
        m.hp -= dmg * k * (this.mateDmgMul || 1);
        const st = this.statOf(m.i);
        st.taken += dmg * k;
        if (m.hp <= 0) {
            m.hp = 0; m.down = true; m.wentDown = true; m.downT = 45; st.downs++;          // (CREW AI round 12: wentDown, for loyalty)
            m.goal = null; m.target = null;
            if (m.coverPt) { m.coverPt.by = null; m.coverPt = null; }
            this.say(m, 'down', 2);
            this.game.ui.message(`${m.name} is down: get to ${m.i === 2 ? 'her' : m.i === 0 ? 'her' : 'him'} (or a friend will)`, 3);
        } else if (m.hp < 45 && !m.hurtSaid) { m.hurtSaid = true; this.say(m, 'hurt', 1); }
        void from;
    }
    onFoeKilled(f, by) {
        if (by && by.i !== undefined) { const st = this.statOf(by.i); st.kills++; this.stats.kills++; if (Math.random() < 0.35) this.say(by, 'kill', 0); }
        this.known.delete(f);
        if (this.focus === f) this.focus = null;
    }

    // ------------------------------------------------------------------ the police on foot shoot at the crew too
    // (ai/officers.js asks game.copTarget(officer) for something other than the player)
    hookOfficers() {
        const g = this.game;
        g.copTarget = (o) => {
            if (!this.active) return null;
            let best = null, bd = 1e9;
            const P = g.playerPos(), dp = Math.hypot(P.x - o.x, P.z - o.z);
            for (const m of this.mates) {
                if (m.down || m.out || m.car) continue;
                const d = Math.hypot(m.x - o.x, m.z - o.z);
                if (d < bd && d < dp - 3) { bd = d; best = m; }
            }
            if (!best) return null;
            const self = this;
            return { x: best.x, y: best.y, z: best.z, hit(dmg) { self.hurt(best, dmg, o); }, near() { self.shotAt(best, o, bd); } };
        };
    }

    // ------------------------------------------------------------------ talking
    say(m, ev, pri = 1) {
        const g = this.game;
        const now = g.realTime;
        if (now < this.sayT && pri < 2) return false;
        const L = LINES[ev];
        if (!L || !m) return false;
        const set = L[m.i] || L[0];
        const text = set[Math.floor(Math.random() * set.length) % set.length];
        this.sayT = now + 1.6;
        this.stats.callouts++;
        this.lastLine = { who: m.i, ev, text, t: now };
        const M = g.missions;
        try { if (M && M.say) M.say(m.i, text, 2.4); else g.ui.subtitle(text, 2.4, m.name); } catch (e) { /* a line not said */ }
        return true;
    }

    // ------------------------------------------------------------------ every frame
    update(dt) {
        if (!this.active) return;
        const t0 = performance.now();
        const g = this.game;
        this.sight.frame(dt);
        this.cover.step(36, 0.6);
        // the player's trail
        const P = g.playerPos();
        const last = this.trail[this.trail.length - 1];
        if (!last || Math.hypot(last.x - P.x, last.z - P.z) > 2) { this.trail.push({ x: P.x, z: P.z }); if (this.trail.length > 40) this.trail.shift(); }
        const pv = g.mode === 'drive' && g.vehicle ? g.vehicle.vel : g.player.vel;
        this.playerProxy.moving = Math.hypot(pv.x, pv.z) > 1.5;
        this.playerProxy.down = !!this.playerDown;
        // the crew's board every half second
        this.boardT -= dt;
        if (this.boardT <= 0) { this.boardT = 0.5; this.board(); }
        // one of them thinks
        const tt = performance.now();
        const live = this.mates;
        if (live.length) {
            for (let k = 0; k < live.length; k++) {
                const m = live[(this.thinkAt + k) % live.length];
                m.thinkT -= dt;
            }
            const m = live[this.thinkAt % live.length];
            this.thinkAt = (this.thinkAt + 1) % live.length;
            if (!m.out && m.thinkT <= 0) { m.thinkT = 0.08; this.think(m); }
        }
        const thinkMs = performance.now() - tt;
        for (const m of this.mates) this.tick(m, dt);
        this.downedPlayer(dt);
        const ms = performance.now() - t0;
        if (ms > 20) this.spike = { ms: +ms.toFixed(1), think: +thinkMs.toFixed(1), at: this.lastLine ? this.lastLine.t : 0, t: g.realTime };
        this.ms.think = thinkMs; this.ms.frame = ms; this.ms.n++; this.ms.sum += ms; if (ms > this.ms.max) this.ms.max = ms;
    }

    // The crew's shared picture and the decisions for more than one of them.
    board() {
        const g = this.game, now = g.realTime;
        // what anyone has seen lately
        for (const [f, k] of this.known) if (now - k.t > 3 || (f.alive === false) || (f.mode === 'dead')) this.known.delete(f);
        // a downed friend: the nearest free one goes
        const downs = [];
        if (this.playerDown) downs.push({ who: 'player', ...g.playerPos() });
        for (const m of this.mates) if (m.down && !m.out) downs.push({ who: m, x: m.x, z: m.z });
        for (const dn of downs) {
            if (this.mates.some((m) => m.revive === dn.who)) continue;
            let best = null, bd = 1e9;
            // (the driver leaves the car only when nobody else is left on their feet to go)
            const onFoot = this.mates.filter((x) => !x.down && !x.out && !x.car && !x.revive).length;
            for (const m of this.mates) {
                if (m.down || m.out || m.revive || m === dn.who) continue;
                if (m.car && (onFoot > 0 || (dn.who === 'player' ? false : !this.mates.every((x) => x === m || x.down || x.out)))) continue;
                if (m.car) { m.car = null; m.x += 2; m.task = null; m.leftCar = true; }
                const locked = m.task && (m.task.kind === 'hack' || m.task.kind === 'car') && downs.length < 2 && this.mates.filter((x) => !x.down && !x.out && !x.car).length > 1;
                const d = Math.hypot(m.x - dn.x, m.z - dn.z) + (locked ? 60 : 0) + (m.hp < 35 ? 25 : 0);
                if (d < bd) { bd = d; best = m; }
            }
            if (best && bd < 120) { best.revive = dn.who; best.reviveT = 0; this.say(best, 'reviving', 2); }
        }
        // a pinned enemy: one suppresses, one goes round
        if (!this.quiet || this.fightOn()) {
            for (const [f] of this.known) {
                if (!f.alive || f.supp === undefined || f.supp < 0.7 || !f.cover) continue;
                if (this.mates.some((m) => m.flank && m.flank.f === f)) continue;
                // (the one who goes round: healthy, not under fire, a fair shot, free of a task)
                const free = this.mates.filter((m) => !m.down && !m.out && !m.car && !m.revive && !m.flank && m.hp > 50 && now - m.shotAtT > 2 && (m.supp || 0) < 0.3 && (m.sk.shooting || 0) >= 0.4 && (!m.task || m.task.kind === 'follow' || m.task.kind === 'goto'));
                if (!free.length) break;
                const pt = this.flankPoint(f);
                if (!pt) continue;
                free.sort((a, b) => Math.hypot(a.x - pt.x, a.z - pt.z) - Math.hypot(b.x - pt.x, b.z - pt.z));
                const fl = free[0];
                if (Math.hypot(fl.x - pt.x, fl.z - pt.z) > 16 || !this.reach(fl, pt)) continue;
                fl.flank = { f, x: pt.x, z: pt.z, t: now, pt };
                pt.by = fl;
                this.stats.flanks++;
                this.say(fl, 'flanking', 1);
                const sup = this.mates.find((m) => m !== fl && !m.down && !m.out && !m.car && m.target === f);
                if (sup) { sup.suppressing = f; this.stats.suppress++; this.say(sup, 'suppress', 0); }
                break;
            }
        }
        // a flanker or the roof: called out
        const front = this.front();
        for (const [f, k] of this.known) {
            if (k.called || !f.alive) continue;
            if (f.roof) { k.called = true; const m = this.anyMate(); if (m) this.say(m, 'roof', 2); continue; }
            if (front) {
                const c = this.centroid();
                const a = wrap(Math.atan2(f.x - c.x, f.z - c.z) - front);
                if (Math.abs(a) > 1.2) { k.called = true; const m = this.anyMate(); if (m) this.say(m, a > 0 ? 'flankR' : 'flankL', 1); f.flanker = true; }
            }
            if (f.kind === 'swat' && !this.swatSaid) { this.swatSaid = true; const m = this.anyMate(); if (m) this.say(m, 'swat', 1); }
        }
        if (this.fightOn()) this.fightT = now;
        if (this.hadFight && !this.fightOn() && this.mates.length) { this.hadFight = false; const m = this.anyMate(); if (m) this.say(m, 'clear', 0); }
        if (this.fightOn()) this.hadFight = true;
        // ammunition for the player, when the player is low and it is calm
        this.ammoT = (this.ammoT || 0) - 0.5;
        if (this.ammoT <= 0 && !this.fightNear(18)) {
            const W = g.weapons, L = W && W.loadout;
            const cur = L && L.current, gd = W && W.gunDef;
            if (cur && gd && gd.cal && !(W.stats && W.stats.melee) && L.ammoOf) {
                const left = L.ammoOf(gd), mag = (Array.isArray(gd.mag) ? gd.mag[0] : gd.mag) || 30;
                if (left < mag) {
                    const m = this.nearestFree(g.playerPos());
                    if (m) { m.giveAmmo = true; this.ammoT = 45; }
                }
            }
        }
    }
    anyMate() { return this.mates.find((m) => !m.down && !m.out) || null; }
    centroid() {
        const P = this.game.playerPos();
        let x = P.x, z = P.z, n = 1;
        for (const m of this.mates) if (!m.down && !m.out && !m.car) { x += m.x; z += m.z; n++; }
        return { x: x / n, z: z / n };
    }
    // the way the fight lies from the crew (to the middle of the known enemies)
    front() {
        if (!this.known.size) return null;
        let x = 0, z = 0, n = 0;
        for (const [, k] of this.known) { x += k.x; z += k.z; n++; }
        const c = this.centroid();
        return Math.atan2(x / n - c.x, z / n - c.z);
    }
    fightOn() { return this.known.size > 0; }
    fightNear(r) { const P = this.game.playerPos(); for (const [, k] of this.known) if (Math.hypot(k.x - P.x, k.z - P.z) < r + 15) return true; return false; }
    nearestFree(p) { let best = null, bd = 1e9; for (const m of this.mates) { if (m.down || m.out || m.car || m.revive || (m.task && m.task.kind !== 'follow')) continue; const d = Math.hypot(m.x - p.x, m.z - p.z); if (d < bd) { bd = d; best = m; } } return best; }

    // A place to go round a pinned enemy: cover off to its side, from where its own cover does not shelter it.
    flankPoint(f) {
        const c = this.centroid();
        const toCrew = Math.atan2(c.x - f.x, c.z - f.z);
        let best = null, bs = -1e9;
        for (const p of this.cover.near(f.x, f.z, 24, this.tmp)) {
            if (p.by) continue;
            const d = Math.hypot(p.x - f.x, p.z - f.z);
            if (d < 7 || d > 24) continue;
            const a = Math.abs(wrap(Math.atan2(p.x - f.x, p.z - f.z) - toCrew));
            if (a < 1.1 || a > 2.3) continue;
            if (f.cover && this.cover.shelters(f.cover, p.x, p.z)) continue;
            let s = a * 3 - d * 0.15;
            // sheltered from the other enemies?
            for (const [o, k] of this.known) if (o !== f && o.alive !== false) s += this.cover.shelters(p, k.x, k.z) ? 1 : -1.5;
            if (s > bs) { bs = s; best = p; }
        }
        return best;
    }

    // ------------------------------------------------------------------ one of them thinks
    threats(m) {
        const g = this.game, out = this.tmpThreat || (this.tmpThreat = []);
        out.length = 0;
        const F = this.foes;
        if (F) for (const f of F.list) if (f.alive && (f.x - m.x) ** 2 + (f.z - m.z) ** 2 < 95 * 95) out.push(f);
        const O = g.officers;
        if (O) for (const o of O.list) if (o.mode === 'out' && (o.x - m.x) ** 2 + (o.z - m.z) ** 2 < 80 * 80) { o.id = o.id || `o${o.slot}`; out.push(o); }
        return out;
    }
    think(m) {
        const g = this.game, now = g.realTime;
        if (m.down || m.out) return;
        if (m.car) { this.target(m, null); return; }
        const P = g.playerPos();
        const th = this.threats(m);
        // what this one sees (and so the crew knows)
        let seen = 0;
        for (const f of th) {
            const v = this.sight.see(`${m.id}>${f.id}`, m.x, m.y + (m.crouch ? 1.15 : 1.55), m.z, f.x, f.y + 1.3, f.z, 0.4);
            f['seen' + m.i] = v;
            if (v) { seen++; const k = this.known.get(f); if (k) { k.t = now; k.x = f.x; k.z = f.z; } else this.known.set(f, { t: now, x: f.x, z: f.z }); }
        }
        const underFire = now - m.shotAtT < 1.6;
        const fight = this.known.size > 0 && (!this.quiet || underFire || this.wentLoud);
        // ---- 1 a downed friend
        if (m.revive) {
            const who = m.revive;
            const tp = who === 'player' ? (this.playerDown ? P : null) : (!who.down || who.out ? null : who);
            if (!tp) { m.revive = null; }
            else {
                const d = Math.hypot(tp.x - m.x, tp.z - m.z);
                m.action = 'revive';
                m.goal = { x: tp.x + 0.6, z: tp.z + 0.4 };
                m.run = true;
                const left = who === 'player' ? (this.playerDown ? this.playerDown.t : 0) : who.downT;
                if (d > 3 && underFire && m.supp > 0.5 && left > 15 && !(m.smokes > 0)) { this.coverNear(m, tp.x, tp.z, 8, P); this.chooseTarget(m, th, P, fight); return; }
                // smoke to cover the run when they are shooting at the downed one
                if (d > 6 && fight && m.smokes > 0 && this.known.size >= 2 && now - this.nadeT > 6) this.throwAt(m, 'smoke', (m.x + tp.x) / 2, (m.z + tp.z) / 2);
                this.chooseTarget(m, th, P, fight);
                return;
            }
        }
        // ---- 2 ammunition for the player
        if (m.giveAmmo) {
            const d = Math.hypot(P.x - m.x, P.z - m.z);
            m.action = 'ammo'; m.goal = { x: P.x + 1, z: P.z + 1 }; m.run = d > 6;
            if (d < 2.2) this.handAmmo(m);
            return;
        }
        // ---- 3 the job's own task
        const task = m.task;
        const hurt = m.hp < 35;
        if (task && task.kind !== 'follow') {
            const r = this.doTask(m, task, th, P, fight, underFire);
            if (r) return;
        }
        // ---- 4 fighting
        if (fight) {
            this.chooseTarget(m, th, P, fight);
            // empty: reload, in cover if there is any near
            if (m.mag <= 0 && m.reloadT <= 0) this.startReload(m);
            // hurt and shot at: fall back
            if (hurt && underFire) {
                // one safer place further back, then hold it (not a new one every think)
                m.action = 'retreat';
                if (!m.retreatPt || m.retreatPt !== m.coverPt) { this.takeCover(m, P, true); m.retreatPt = m.coverPt; }
                else { this.coverNear(m, m.coverPt.x, m.coverPt.z, 4, P); }
                this.chooseTarget(m, th, P, fight);
                return;
            }
            m.retreatPt = null;
            // flanking
            if (m.flank) {
                const f = m.flank.f;
                if (!f.alive || now - m.flank.t > 14) { if (m.flank.pt) m.flank.pt.by = null; m.flank = null; }
                else { m.action = 'flank'; m.goal = { x: m.flank.x, z: m.flank.z }; m.run = true; m.target = f; if (Math.hypot(m.x - m.flank.x, m.z - m.flank.z) < 1) { m.coverPt = m.flank.pt; } return; }
            }
            // a grenade at a group
            if (m.nades > 0 && now - this.nadeT > 9 && !this.quiet) {
                const grp = this.cluster(m);
                if (grp) { this.throwAt(m, 'frag', grp.x, grp.z); }
            }
            // orders that say where to be
            if (this.order === 'hold' && m.holdAt) { m.action = 'hold'; this.coverNear(m, m.holdAt.x, m.holdAt.z, 10, P); return; }
            if (this.order === 'regroup' && this.carAt) { m.action = 'regroup'; m.goal = this.carSpot(m); m.run = true; return; }
            m.action = 'fight';
            this.takeCover(m, P, false);
            return;
        }
        // ---- 5 calm: the order of the moment (a fight that stopped less than four seconds ago: stay put)
        m.target = null; m.suppressing = null;
        if (now - (this.fightT || -99) < 4 && m.coverPt && m.coverPt.by === m && !(task && task.kind === 'goto')) { m.goal = { x: m.coverPt.x, z: m.coverPt.z }; m.action = 'wait'; return; }
        if (m.mag < m.arm.mag * 0.5 && m.reloadT <= 0) this.startReload(m);
        if (m.flank) { if (m.flank.pt) m.flank.pt.by = null; m.flank = null; }
        if (this.order === 'hold' || this.order === 'cover') { m.action = this.order; const at = m.holdAt || m; if (this.order === 'cover') this.coverNear(m, m.x, m.z, 10, P); else m.goal = { x: at.x, z: at.z }; return; }
        if (this.order === 'regroup' && this.carAt) { m.action = 'regroup'; m.goal = this.carSpot(m); m.run = true; return; }
        if (task && task.kind === 'goto') { m.action = 'goto'; m.goal = { x: task.x, z: task.z }; m.run = Math.hypot(task.x - m.x, task.z - m.z) > 8; return; }
        this.followPlayer(m, P);
    }

    // The job's task for this one (true: it took the turn).
    doTask(m, task, th, P, fight, underFire) {
        const g = this.game;
        if (task.kind === 'car') { m.action = 'car'; return true; }
        if (task.kind === 'stack') {
            m.action = 'stack'; m.goal = { x: task.x, z: task.z }; m.run = Math.hypot(task.x - m.x, task.z - m.z) > 5;
            m.faceYaw = task.yaw;
            if (fight) this.chooseTarget(m, th, P, fight);
            m.stacked = Math.hypot(task.x - m.x, task.z - m.z) < 0.9;
            return true;
        }
        if (task.kind === 'guard') {
            // keep the hostages down: stand where they can all be seen, turn to the one moving
            m.action = 'guard';
            const d = Math.hypot(task.x - m.x, task.z - m.z);
            // (a fight, or one that went quiet less than six seconds ago: from cover near the spot)
            if (fight || g.realTime - (this.fightT || -99) < 6) { this.coverNear(m, task.x, task.z, 7, P); this.chooseTarget(m, th, P, fight); return true; }
            m.goal = d > 0.6 ? { x: task.x, z: task.z } : null; m.run = d > 6;
            if (fight) this.chooseTarget(m, th, P, fight); else { m.target = null; m.faceYaw = task.watchYaw !== undefined ? task.watchYaw : m.faceYaw; }
            return true;
        }
        if (task.kind === 'clear') return this.doClear(m, task, th, P);
        if (task.kind === 'hack') {
            const d = Math.hypot(task.x - m.x, task.z - m.z);
            m.action = 'hack';
            // pinned at the vault: down behind the nearest cover until it eases
            // shots coming in: is the panel itself hidden from the one shooting? (a real ray)
            if (underFire) {
                const k0 = m.shotBy && m.shotBy.x !== undefined ? m.shotBy : null;
                const exposed = k0 && this.sight.see(`v${task.x | 0},${task.z | 0}>${k0.id}`, k0.x, (k0.y || 0) + 1.5, k0.z, task.x, m.y + 0.9, task.z, 0.8, false);
                if (exposed || m.supp > 0.5 || m.hp < 45) m.pinUntil = this.game.realTime + 2;
            }
            if (this.game.realTime < (m.pinUntil || 0)) {
                // the panel itself hidden from whoever is shooting: keep working, down at the panel;
                // exposed there: to the nearest cover until it eases (the vault waits)
                const k = m.shotBy && m.shotBy.x !== undefined ? m.shotBy : this.mainThreat(m);
                const hidden = !k || !this.sight.see(`v${task.x | 0},${task.z | 0}>${k.id}`, k.x, (k.y || 0) + 1.5, k.z, task.x, m.y + 0.9, task.z, 1.0, true);
                if (hidden && m.hp >= 45) { m.goal = d > 0.5 ? { x: task.x, z: task.z } : null; m.crouchHold = true; m.hacking = d < 1.2; m.faceYaw = task.yaw; m.target = null; return true; }
                m.hacking = false;
                this.coverNear(m, task.x, task.z, 4, P);
                if (fight) this.chooseTarget(m, th, P, fight);
                return true;
            }
            m.crouchHold = false;
            m.goal = d > 0.5 ? { x: task.x, z: task.z } : null; m.run = d > 6;
            m.hacking = d < 1.2; m.faceYaw = task.yaw; m.target = null;
            return true;
        }
        if (task.kind === 'bag') {
            // to the next bag (under fire and still far from it: the nearest cover first)
            m.action = 'bag';
            const b = task.at;
            if (fight && underFire && b && Math.hypot(b.x - m.x, b.z - m.z) > 3 && m.supp > 0.3) { this.coverNear(m, m.x, m.z, 6, P); this.chooseTarget(m, th, P, fight); return true; }
            if (b) { m.goal = { x: b.x, z: b.z }; m.run = true; }
            if (fight) this.chooseTarget(m, th, P, fight);
            return true;
        }
        if (task.kind === 'overwatch') {
            m.action = 'overwatch';
            const d = Math.hypot(task.x - m.x, task.z - m.z);
            m.goal = d > 0.6 ? { x: task.x, z: task.z } : null; m.run = d > 4;
            this.chooseTarget(m, th, P, true);
            m.crouch = !m.goal;
            return true;
        }
        return false;
    }

    // SBS round 12b (owner's decision): clearing a walk-in bank as a team (crew4/steps.js breach,
    // startClear). entry: wait for one's turn at the stack, then through the street door; angle: to
    // one's own corner of the lobby, shooting whoever shows up on the way; sweep: after the guard
    // still standing that is this one's to take (through the bank's doors, world/interiors/banks.js
    // waypoint), standing still to shoot once it is in sight; hold: at the post, the guns on the room.
    // No cover-seeking while clearing: inside, the way to safety is to take the room fast.
    doClear(m, task, th, P) {
        const now = this.game.realTime, dt = Math.max(0, now - (task.lastT || now));
        task.lastT = now;
        task.t += dt;
        m.action = 'clear';
        this.chooseTarget(m, th, P, true);
        const T = m.target, sees = !!(T && m.sees);
        const dT = T ? Math.hypot(T.x - m.x, T.z - m.z) : 1e9;
        const near = (p, r) => Math.hypot(p.x - m.x, p.z - m.z) < r;
        const to = (p, run) => { m.goal = { x: p.x, z: p.z }; m.run = run; task.x = p.x; task.z = p.z; };
        m.crouchHold = false;
        if (task.phase === 'entry') {
            if (now < task.go) { m.goal = null; m.crouchHold = true; return true; }
            to(task.entry, true);
            if (near(task.entry, 1.0)) { task.phase = 'angle'; task.t = 0; }
            return true;
        }
        // a guard in sight and in reach: stop and take the shot (the others keep moving to their angles)
        if (sees && dT < 16 && task.phase !== 'hold') { m.goal = null; return true; }
        if (task.phase === 'angle') {
            to(task.angle, true);
            if (near(task.angle, 0.8) || task.t > 6) { task.phase = 'sweep'; task.t = 0; m.faceYaw = task.yaw; }
            return true;
        }
        const alive = task.guards ? task.guards.filter((f) => f.alive) : [];
        if (task.phase === 'sweep') {
            if (!alive.length) { task.phase = 'hold'; task.t = 0; }
            else {
                // (each takes a different one where there are several: by place in the stack)
                alive.sort((a, b) => (a.id < b.id ? -1 : 1));
                const f = alive[task.i % alive.length];
                if (!T || !sees) this.target(m, f);
                // up to the guard, by the bank's ways, until it is in sight
                const d = Math.hypot(f.x - m.x, f.z - m.z);
                if (d > 1.8) to(f, d > 4); else m.goal = null;
                return true;
            }
        }
        // hold: at the post, the gun on the room (and on anyone who comes in)
        if (near(task.post, 0.6)) { m.goal = null; m.faceYaw = task.yaw; }
        else to(task.post, false);
        return true;
    }

    // The target by threat.
    chooseTarget(m, th, P, fight) {
        if (!fight) { this.target(m, null); return; }
        const now = this.game.realTime;
        if (this.focus && this.focus.alive) {
            const f = this.focus;
            const v = this.sight.see(`${m.id}>${f.id}`, m.x, m.y + 1.5, m.z, f.x, f.y + 1.3, f.z, 0.4);
            if (v || this.order === 'attack') { this.target(m, f); m.sees = v; return; }
        }
        if (m.suppressing && m.suppressing.alive) { this.target(m, m.suppressing); m.sees = !!m.suppressing['seen' + m.i]; return; }
        let best = null, bs = -1e9;
        const front = this.front(), c = front !== null ? this.centroid() : null;
        for (const f of th) {
            const seen = f['seen' + m.i];
            const d = Math.hypot(f.x - m.x, f.z - m.z);
            if (d > m.arm.range * 1.4 && !seen) continue;
            let s = seen ? 20 : 0;
            const shooting = f.target && (f.target === this.playerProxy || f.target.isPlayer || this.mates.includes(f.target)) && now - (f.lastShotT || -9) < 2.5;
            if (shooting) s += 14;
            if (f.target === m) s += 6;
            const dp = Math.hypot(f.x - P.x, f.z - P.z);
            s += 30 / (dp + 3);
            s += 18 / (d + 3);
            if (f.kind === 'swat') s += 6;
            if (f.flanker) s += 8;
            else if (front !== null) { const a = Math.abs(wrap(Math.atan2(f.x - c.x, f.z - c.z) - front)); if (a > 1.2) s += 8; }
            if (f.hp !== undefined && f.K) s += (1 - f.hp / f.K.hp) * 6;
            if (f.roof) s += 4;
            // spread: two on one is enough
            let on = 0; for (const o of this.mates) if (o !== m && o.target === f) on++;
            if (on >= 2) s -= 15;
            if (s > bs) { bs = s; best = f; }
        }
        this.target(m, best);
        m.sees = !!(best && best['seen' + m.i]);
    }
    target(m, f) { if (m.target !== f) { m.target = f; m.burstLeft = 0; } }

    // To the best cover for the fight; `back`: further from the enemies (a retreat).
    takeCover(m, P, back) {
        const anchor = this.order === 'hold' && m.holdAt ? m.holdAt : (m.task && m.task.kind === 'guard' ? m.task : P);
        this.coverNear(m, anchor.x, anchor.z, back ? 16 : 11, P, back);
    }
    coverNear(m, ax, az, r, P, back = false) {
        const now = this.game.realTime;
        // keep the cover it has while a real ray says it still hides the crouched chest from
        // whoever is shooting at it (or the main enemy): checked every 0.8 s, no moving for nothing
        const cp = m.coverPt;
        if (cp && cp.by === m && !back && Math.hypot(cp.x - ax, cp.z - az) < r + 3) {
            const k = m.shotBy && m.shotBy.x !== undefined && (m.shotBy.alive !== false && m.shotBy.mode !== 'dead') ? m.shotBy : this.mainThreat(m);
            if (k && now - (m.coverChk || 0) > 0.8) {
                m.coverChk = now;
                const ok = !this.sight.see(`c${cp.x | 0},${cp.z | 0}>${k.id}`, k.x, (k.y || 0) + 1.5, k.z, cp.x, cp.y + 0.9, cp.z, 0.8, true);
                m.coverBad = ok ? 0 : (m.coverBad || 0) + 1;
                m.coverOK = m.coverBad < 2;          // (seen twice running: time to move)
            }
            if (m.coverOK !== false) { m.goal = { x: cp.x, z: cp.z }; m.run = Math.hypot(cp.x - m.x, cp.z - m.z) > 3; return; }
        }
        const list = this.cover.near(ax, az, r, this.tmp);
        let best = null, bs = -1e9;
        const aim = this.playerAim();
        let n = 0;
        const top = this.topC || (this.topC = []);
        top.length = 0;
        for (const p of list) {
            if (p.by && p.by !== m && now - p.byT < 20) continue;
            let s = this.sheltered(p) * 10;
            const dm = Math.hypot(p.x - m.x, p.z - m.z);
            s -= dm * (this.game.realTime - m.shotAtT < 1.5 ? 0.45 : 0.18);       // (shot at: the nearest shelter, not the best one across the open)
            s -= Math.max(0, Math.hypot(p.x - ax, p.z - az) - 6) * 0.25;
            const dp = Math.hypot(p.x - P.x, p.z - P.z);
            if (dp < 1.6) s -= 6;                          // (not on top of the player, not in the doorway they are in)
            if (aim && this.inLine(p, aim)) s -= 8;        // (not in the player's line of fire)
            if (back) { let dk = 0; for (const [, k] of this.known) dk += Math.hypot(p.x - k.x, p.z - k.z); s += dk / Math.max(1, this.known.size) * 0.2; }
            // a line to shoot from when standing (the guess: the probes do not shelter towards the target's side at head height)
            if (m.target && m.target.x !== undefined && !this.cover.shelters(p, m.target.x, m.target.z)) s -= 2;
            p._s = s;
            if (top.length < 4 || s > top[top.length - 1]._s) { top.push(p); top.sort((a, b) => b._s - a._s); if (top.length > 4) top.pop(); }
            if (++n > 90) break;
        }
        // real rays for the best few, against the (up to) three most dangerous enemies known:
        // the one that hides the crouched chest from most of them (ties: the better guess)
        best = top[0] || null;
        if (this.known.size && top.length) {
            const ks = this.dangerous(m, 3);
            const hides = (p) => { let h = 0; for (const k of ks) if (!this.sight.see(`c${p.x | 0},${p.z | 0}>${k.id}`, k.x, (k.y || 0) + 1.5, k.z, p.x, p.y + 0.9, p.z, 1.2, true)) h++; return h; };
            let bh = -1;
            for (const p of top) {
                if (p.badFor === m && now - p.badT < 15) continue;          // (could not be reached lately)
                if (!this.reach(m, p)) continue;
                const h = hides(p); if (h > bh) { bh = h; best = p; }
            }
            // the cover it has, unless the new one hides it from more of them (no running between two equally poor places)
            const cur = m.coverPt && m.coverPt.by === m && !back ? m.coverPt : null;
            if (cur && Math.hypot(cur.x - ax, cur.z - az) < r + 3 && hides(cur) >= bh) { m.coverOK = true; m.coverBad = 0; m.coverChk = now; m.goal = { x: cur.x, z: cur.z }; m.run = Math.hypot(cur.x - m.x, cur.z - m.z) > 3; return; }
        }
        if (best) {
            if (m.coverPt && m.coverPt !== best && m.coverPt.by === m) m.coverPt.by = null;
            best.by = m; best.byT = now;
            m.coverPt = best; m.coverT = now; m.coverOK = true; m.coverChk = now; m.coverBad = 0;
            m.goal = { x: best.x, z: best.z };
            m.run = Math.hypot(best.x - m.x, best.z - m.z) > 3;
        } else {
            // nothing: stay near the anchor, off the line of fire
            m.goal = { x: ax + Math.sin(m.i * 2.1) * 3, z: az + Math.cos(m.i * 2.1) * 3 };
        }
    }
    // Can m walk to p in a straight line? (a ray at knee height, stopping short of the point:
    // a cover point pressed against a planter is reached from the near side, not through it)
    reach(m, p) {
        const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz);
        if (d < 1.2) return true;
        const k = (d - 0.8) / d;
        return this.sight.see(`r${m.id}${p.x | 0},${p.z | 0}:${Math.round(m.x)},${Math.round(m.z)}`, m.x, m.y + 0.5, m.z, m.x + dx * k, p.y + 0.5, m.z + dz * k, 1.5, true);
    }
    // the enemies that matter most to m now: shooting at it, shooting at the crew, near
    dangerous(m, n) {
        const now = this.game.realTime, out = this.dang || (this.dang = []);
        out.length = 0;
        for (const [f] of this.known) {
            if (f.alive === false || f.mode === 'dead') continue;
            f._d = (m.shotBy === f ? 50 : 0) + (now - (f.lastShotT || -9) < 2 ? 20 : 0) - Math.hypot(f.x - m.x, f.z - m.z);
            out.push(f);
        }
        out.sort((a, b) => b._d - a._d);
        if (out.length > n) out.length = n;
        return out;
    }
    mainThreat(m) { const t = m.target; if (t && t.x !== undefined) return t; for (const [f] of this.known) return f; return null; }
    // share of the known enemies a point is sheltered from (the probes' guess)
    sheltered(p) {
        if (!this.known.size) return 0.5;
        let s = 0, n = 0;
        for (const [, k] of this.known) { n++; if (this.cover.shelters(p, k.x, k.z)) s++; }
        return s / n;
    }
    // Is the mate (or a point) in the way of the player's aim?
    playerAim() {
        const g = this.game, I = g.input && g.input.state;
        if (g.mode !== 'foot' || !I || !(I.aim || I.fire)) return null;
        g.camera.getWorldDirection(_f);
        const c = g.camera.position;
        return { x: c.x, z: c.z, dx: _f.x, dz: _f.z };
    }
    inLine(p, a) {
        const l = Math.hypot(a.dx, a.dz) || 1, dx = a.dx / l, dz = a.dz / l;
        const px = p.x - a.x, pz = p.z - a.z, along = px * dx + pz * dz;
        if (along < 1 || along > 35) return false;
        return Math.abs(px * dz - pz * dx) < 1.3;
    }

    // Formation behind the player: a wedge, each in their own slot, along the trail.
    followPlayer(m, P) {
        const g = this.game;
        m.action = 'follow';
        const k = this.mates.indexOf(m);
        const yaw = g.mode === 'foot' ? g.player.yaw : (g.vehicle ? g.vehicle.yaw : 0);
        const slots = [[-2.2, -2.4], [2.2, -2.4], [0, -4.2]];
        const s = slots[k % 3];
        const cs = Math.cos(yaw), sn = Math.sin(yaw);
        let gx = P.x + s[0] * cs + s[1] * sn, gz = P.z - s[0] * sn + s[1] * cs;
        // keep the player in sight: out of sight for two seconds, back along the trail
        const seeP = this.sight.see(`${m.id}>P`, m.x, m.y + 1.5, m.z, P.x, P.y + 1.4, P.z, 0.6, true);
        m.losPlayerT = seeP ? 0 : m.losPlayerT + 0.3;
        if (m.losPlayerT > 2 && this.trail.length) {
            // the trail point nearest to me that the player passed after
            let bi = this.trail.length - 1, bd = 1e9;
            for (let i = 0; i < this.trail.length; i++) { const tp = this.trail[i]; const d = Math.hypot(tp.x - m.x, tp.z - m.z); if (d < bd) { bd = d; bi = i; } }
            const tp = this.trail[Math.min(this.trail.length - 1, bi + 2)];
            gx = tp.x; gz = tp.z;
        }
        const d = Math.hypot(gx - m.x, gz - m.z);
        // a slot inside a wall: just near the player
        const near = g.world.colliders.query(gx, gz, 1);
        for (const c of near) if (inside(c, gx, gz, m.y, 0.35)) { gx = P.x - Math.sin(yaw) * 2 + (k - 1) * 1.2; gz = P.z - Math.cos(yaw) * 2; break; }
        m.goal = d > 0.8 ? { x: gx, z: gz } : null;
        m.run = d > 5 || this.playerProxy.moving && d > 2.5;
        // out of the line of fire
        const aim = this.playerAim();
        if (aim && this.inLine(m, aim)) {
            const l = Math.hypot(aim.dx, aim.dz) || 1, px = -aim.dz / l, pz = aim.dx / l;
            const sd = (m.x - aim.x) * px + (m.z - aim.z) * pz >= 0 ? 1 : -1;
            m.goal = { x: m.x + px * sd * 2.2, z: m.z + pz * sd * 2.2 }; m.run = true;
        }
    }
    carSpot(m) { const c = this.carAt; const k = this.mates.indexOf(m); return { x: c.x + Math.cos(k * 2.1) * 2.5, z: c.z + Math.sin(k * 2.1) * 2.5 }; }

    // Two or more enemies close together, at a fair distance, away from friends.
    cluster(m) {
        const F = this.foes;
        if (!F) return null;
        const P = this.game.playerPos();
        for (const f of F.list) {
            if (!f.alive || !f['seen' + m.i]) continue;
            const d = Math.hypot(f.x - m.x, f.z - m.z);
            if (d < 10 || d > 30) continue;
            let n = 0, sx = 0, sz = 0;
            for (const o of F.list) if (o.alive && Math.hypot(o.x - f.x, o.z - f.z) < 4.5) { n++; sx += o.x; sz += o.z; }
            if (n < 2) continue;
            const cx = sx / n, cz = sz / n;
            if (Math.hypot(cx - P.x, cz - P.z) < 10) continue;
            if (this.mates.some((o) => !o.down && Math.hypot(cx - o.x, cz - o.z) < 9)) continue;
            return { x: cx, z: cz };
        }
        return null;
    }
    throwAt(m, kind, x, z) {
        const g = this.game, O = g.ordnance;
        if (!O || !O.throwOne) return false;
        const d = Math.hypot(x - m.x, z - m.z);
        const T = 0.55 + d * 0.045;
        const oy = m.y + 1.7, ty = g.world.groundAt(x, z, m.y + 4) + 0.1;
        _p.set(m.x, oy, m.z);
        _v.set((x - m.x) / T, (ty - oy + 6 * T * T) / T, (z - m.z) / T);
        const it = O.throwOne(kind, kind === 'frag' ? T + 0.6 : 1.2, false, _p, _v, false);
        if (!it) return false;
        it.crew = true;
        this.nadeT = g.realTime;
        if (kind === 'frag') { m.nades--; this.stats.grenades++; this.say(m, 'grenade', 2); }
        else { m.smokes--; this.stats.smokes++; this.say(m, 'smoke', 2); }
        m.throwT = 0.62;
        return true;
    }
    handAmmo(m) {
        const g = this.game, W = g.weapons, L = W && W.loadout;
        m.giveAmmo = false;
        if (!L || !L.current) return;
        const gd = W.gunDef;
        try { if (gd && gd.cal) L.addAmmo(gd.cal, ((Array.isArray(gd.mag) ? gd.mag[0] : gd.mag) || 30) * 2); } catch (e) { /* a loadout without that calibre */ }
        this.stats.ammoShared++;
        this.say(m, 'ammo', 2);
        g.ui.toast(`${m.name} hands you two magazines' worth of ammunition`, { kind: 'mission', key: 'crew4ammo', secs: 2.5 });
    }
    startReload(m) {
        if (m.reloadT > 0) return;
        m.reloadT = m.arm.reload;
        const st = this.statOf(m.i); st.reloads++;
        const covered = m.coverPt && Math.hypot(m.coverPt.x - m.x, m.coverPt.z - m.z) < 1.2 && this.sheltered(m.coverPt) >= 0.5;
        if (covered || !this.known.size) st.reloadsInCover++;
        if (this.known.size) this.say(m, 'reload', 0);
    }

    // ------------------------------------------------------------------ every frame for each
    tick(m, dt) {
        const g = this.game, now = g.realTime;
        const st = this.statOf(m.i);
        if (m.out) return;
        if (m.throwT > 0) m.throwT -= dt;
        m.supp = Math.max(0, (m.supp || 0) - dt * 0.4);
        // down: bleeding, waiting for a friend
        if (m.down) {
            m.downT -= dt;
            m.moving = false; m.crouch = false;
            if (m.downT <= 0) { m.out = true; m.down = false; g.ui.message(`${m.name} bled out: the police will find ${m.i % 2 ? 'him' : 'her'}. ${m.name}'s share is lost`, 4); }
            else if (this.nearPlayerRevive(m, dt)) { /* the player is helping them up */ }
            return;
        }
        // riding in a car
        if (m.car) {
            const c = m.car.group.position;
            m.x = c.x; m.y = c.y; m.z = c.z; m.moving = false;
            return;
        }
        // reloading
        if (m.reloadT > 0) { m.reloadT -= dt; if (m.reloadT <= 0) m.mag = m.arm.mag; }
        // a downed friend reached: help them up
        if (m.revive) {
            const who = m.revive;
            const tp = who === 'player' ? (this.playerDown ? g.playerPos() : null) : (who.down && !who.out ? who : null);
            if (!tp) m.revive = null;
            else if (Math.hypot(tp.x - m.x, tp.z - m.z) < 1.4) {
                m.goal = null; m.reviveT += dt; m.crouch = true; m.moving = false;
                if (m.reviveT > 2.6) this.revived(m, who);
                this.face(m, Math.atan2(tp.x - m.x, tp.z - m.z), dt);
                return;
            }
        }
        // (a record of where each one decided to go, and why: the tests read it)
        if (m.goal && (!m.lastGoal || Math.hypot(m.goal.x - m.lastGoal.x, m.goal.z - m.lastGoal.z) > 1.5)) {
            const why = m.action + (m.coverPt && m.goal.x === m.coverPt.x ? ':cover' : '') + (now - m.shotAtT < 1 ? ':fire' : '');
            const dg = this.moves || (this.moves = {});
            dg[m.name] = dg[m.name] || {};
            dg[m.name][why] = (dg[m.name][why] || 0) + 1;
            m.lastGoal = { x: m.goal.x, z: m.goal.z };
        }
        // the move
        let speed = m.run ? 4.3 : 1.7;
        if (m.bags > 0) speed *= Math.max(0.45, 1 - m.bags * this.bagKg / 150);
        if (m.hp < 35) speed *= 0.85;
        const want = !!m.goal;
        m.moving = false;
        if (want) {
            const others = this.walkers || (this.walkers = []);
            others.length = 0;
            for (const o of this.mates) if (o !== m && !o.car && !o.down) others.push(o);
            others.push(g.playerPos());
            const d = walk(g, m, m.goal.x, m.goal.z, speed, dt, others);
            // (arrived: within 0.6 m of a cover point pressed against a planter is there)
            m.moving = d > (m.coverPt && m.goal.x === m.coverPt.x && m.goal.z === m.coverPt.z ? 0.6 : 0.3);
            if (!m.moving) m.goal = null;
        }
        // stuck: a detour, then (out of the camera's view) next to the player
        const s = stuck(m, dt, m.moving);
        if (s > 2 && m.coverPt && m.goal && m.goal.x === m.coverPt.x) { m.coverPt.badFor = m; m.coverPt.badT = now; m.coverPt.by = null; m.coverPt = null; m.coverOK = false; m.thinkT = 0; m.stuckT = 0; }
        if (s > 3 && !m.detour) { m.detour = true; const a = Math.random() * 6.283; m.goal = { x: m.x + Math.cos(a) * 3, z: m.z + Math.sin(a) * 3 }; }
        if (s > 8) this.unstick(m);
        if (s === 0) m.detour = false;
        // the stance: down in cover, up to fire
        const inCover = m.coverPt && Math.hypot(m.coverPt.x - m.x, m.coverPt.z - m.z) < 1.0;
        m.peekT = Math.max(0, (m.peekT || 0) - dt);
        m.crouch = !m.moving && (m.action === 'hack' || m.crouchHold || m.action === 'overwatch' || (inCover && (m.reloadT > 0 || m.peekT <= 0 || m.supp > 0.7)) || (m.action === 'stack' && m.stacked));
        // facing: the target, else the way of the move, else the task's way
        const T = m.target;
        let tp = null;
        if (T) tp = T.x !== undefined ? T : null;
        if (tp && (T.alive === false || T.mode === 'dead' || T.mode === 'down')) { m.target = null; tp = null; }
        if (tp) {
            const dx = tp.x - m.x, dz = tp.z - m.z, dist = Math.hypot(dx, dz);
            this.face(m, Math.atan2(dx, dz), dt);
            m.pitch = Math.atan2((tp.y || 0) + 1.2 - (m.y + 1.45), Math.max(1, dist));
            this.fireLoop(m, T, tp, dist, dt);
        } else if (m.moving && m.yawMove !== undefined) this.face(m, m.yawMove, dt);
        else if (m.faceYaw !== undefined) this.face(m, m.faceYaw, dt);
        // the stats: under fire, and behind cover while under fire
        m.sampT = (m.sampT || 0) - dt;
        if (now - m.shotAtT < 1.0 && m.sampT <= 0) {
            // (a sample every 0.2 s, with a ray of its own: the measure does not use the crew's sight budget)
            m.sampT = 0.2;
            st.underFire += 0.2;
            const by = m.shotBy;
            let covered = false;
            // (at a cover point the body is behind it, firing over it included: the chest at 0.95 m; in the open 1.3 m)
            const atCover = m.coverPt && Math.hypot(m.coverPt.x - m.x, m.coverPt.z - m.z) < 1.0;
            if (by && by.x !== undefined) covered = g.world.colliders.raycast(by.x, (by.y || 0) + 1.5, by.z, m.x, m.y + (m.crouch || atCover ? 0.95 : 1.3), m.z, 0.5) < 1;
            if (covered) st.covered += 0.2; else { st.exposedT += 0.2; st.exposedBy = st.exposedBy || {}; st.exposedBy[m.moving ? 'moving' : m.action] = +((st.exposedBy[m.moving ? 'moving' : m.action] || 0) + 0.2).toFixed(1); }
        }
    }
    face(m, yaw, dt) { m.yaw += wrap(yaw - m.yaw) * Math.min(1, dt * 9); }

    // Shooting: bursts with pauses, up out of cover to fire.
    fireLoop(m, T, tp, dist, dt) {
        const g = this.game, W = g.weapons;
        if (!W) return;
        if (this.quiet && !this.wentLoud && g.realTime - m.shotAtT > 2) return;
        if (m.reloadT > 0 || m.throwT > 0 || m.action === 'hack' && m.hacking) return;
        m.fireT -= dt;
        if (m.fireT > 0) return;
        // in cover with rounds coming in: stay down a moment and come up between their shots
        const inCover = m.coverPt && Math.hypot(m.coverPt.x - m.x, m.coverPt.z - m.z) < 1.0;
        if (inCover && m.burstLeft <= 0 && g.realTime - m.shotAtT < 0.45 && (m.supp || 0) > 0.3) { m.fireT = 0.35; return; }
        const seen = m.sees || T['seen' + m.i];
        const suppressing = m.suppressing === T || this.focus === T;
        if (!seen && !suppressing) { m.fireT = 0.3; return; }
        if (dist > m.arm.range * (suppressing ? 1.3 : 1)) { m.fireT = 0.4; return; }
        if (m.mag <= 0) { this.startReload(m); return; }
        if (m.burstLeft <= 0) m.burstLeft = m.arm.burst;
        m.burstLeft--;
        m.fireT = m.burstLeft > 0 ? m.arm.gap : m.arm.pause[0] + Math.random() * (m.arm.pause[1] - m.arm.pause[0]);
        m.peekT = 0.8;
        m.mag--;
        this.shoot(m, T, tp, dist, seen);
        if (m.mag <= 0) this.startReload(m);
    }
    shoot(m, T, tp, dist, seen) {
        const g = this.game, W = g.weapons, st = this.statOf(m.i);
        const spec = m.gun.userData.spec;
        gunHand(m.pitch, true, _h);
        const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw);
        const mz = _h.z + spec.muzzle.z;
        const mx = m.x + _h.x * cy + mz * sy, my = m.y + _h.y + 0.05, mzw = m.z - _h.x * sy + mz * cy;
        const ty = (tp.y || 0) + 1.2;
        let dx = tp.x - mx, dy = ty - my, dz = tp.z - mzw;
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        W.fx.flash(mx, my, mzw, dx, dy, dz, 0.3);
        W.sound.at(_p.set(mx, my, mzw)).shot(m.arm.sound, false, 1);
        if (g.peds) g.peds.scare(_p, 25);
        st.shots++;
        m.lastShotT = g.realTime;
        // the chance: the gun and the character's skill, the distance, the target behind cover,
        // moving, being fired on
        let p = m.arm.acc * (0.6 + 0.6 * (m.sk.shooting || 0.4)) * Math.max(0.3, 1.2 - dist / (m.arm.range * 1.1));
        if (!seen) p *= 0.15;                         // (suppressing: into the cover)
        else {
            const chest = this.sight.see(`${m.id}c${T.id}`, mx, my, mzw, tp.x, (tp.y || 0) + 1.0, tp.z, 0.4, true);
            if (!chest) p *= 0.4;
        }
        if (T.moving || T.cur > 0.5) p *= 0.75;
        if (m.moving) p *= 0.55;
        p *= 1 - 0.45 * (m.supp || 0);
        if (m.flank && m.flank.f === T && !m.moving) p *= 1.5;          // (from the side: its cover does not count)
        p *= this.crewAccMul || 1;
        const hit = Math.random() < Math.min(0.92, p);
        const F = this.foes;
        if (T.supp !== undefined && F) F.suppress(T, 0.22);
        if (hit) {
            W.fx.tracer(mx, my, mzw, tp.x, ty, tp.z, 0.03, 0.07);
            st.hits++; st.dealt += m.arm.dmg;
            const head = Math.random() < 0.12 + 0.1 * (m.sk.shooting || 0);
            if (T.K && F) { const dead = F.damage(T, m.arm.dmg, m, head); if (dead) this.onFoeKilled(T, m); }
            else if (T.slot !== undefined && g.officers) {
                // a police officer on foot (ai/officers.js)
                const dead = g.officers.shot(T, m.arm.dmg, dx, dz, head, false);
                if (dead) this.onFoeKilled(T, m);
            }
            if (W.sound.hit) W.sound.at(_p.set(tp.x, ty, tp.z)).hit('body', 0.6);
        } else {
            const a = Math.random() * 6.283, r = 0.02 + Math.random() * 0.05;
            dx += Math.cos(a) * r; dy += Math.abs(Math.sin(a)) * r * 0.5; dz += Math.sin(a) * r;
            const k = Math.hypot(dx, dy, dz); dx /= k; dy /= k; dz /= k;
            missShot(this, W, g, mx, my, mzw, dx, dy, dz);
        }
    }

    revived(m, who) {
        const g = this.game;
        m.revive = null; m.reviveT = 0;
        this.stats.revives++;
        this.say(m, 'revive', 2);
        if (who === 'player') this.revivePlayer();
        else { who.down = false; who.hp = 40; who.hurtSaid = false; who.downT = 0; }
    }
    // the player helps a downed mate up (stand close: it happens by itself in 2.6 s, with E quicker)
    nearPlayerRevive(m, dt) {
        const g = this.game, P = g.playerPos();
        if (this.playerDown || g.mode !== 'foot' || Math.hypot(P.x - m.x, P.z - m.z) > 1.8) { m.playerHelpT = 0; return false; }
        m.playerHelpT = (m.playerHelpT || 0) + dt;
        if (g.crimes) g.crimes.offer({ text: `Helping ${m.name} up...`, pri: 7 });
        if (m.playerHelpT > 2.6) { m.down = false; m.hp = 40; m.hurtSaid = false; this.stats.revives++; this.say(m, 'revive', 2); m.playerHelpT = 0; }
        return true;
    }

    // ------------------------------------------------------------------ the player down
    // (index.js turns the player's knock-out into this while a job runs)
    downPlayer() {
        const g = this.game, W = g.weapons;
        if (this.playerDown) return;
        if (!this.mates.some((m) => !m.down && !m.out && !m.car)) return false;
        this.playerDown = { t: 30 }; this.wasDown = true;
        if (W) { W.health = 1; }
        if (g.mode === 'drive' && g.vehicle) g.exitVehicle(true);
        g.player.knock = 999;
        g.ui.big('DOWN', 2);
        g.ui.message('You are down: your crew is coming for you (30 s)', 4);
        return true;
    }
    downedPlayer(dt) {
        const pd = this.playerDown;
        if (!pd) return;
        const g = this.game;
        pd.t -= dt;
        g.player.knock = Math.max(g.player.knock, 0.5);
        if (this.game.missions) this.game.missions.note(`Down: ${Math.max(0, Math.ceil(pd.t))} s for a friend to reach you`);
        if (pd.t <= 0) {
            this.playerDown = null;
            g.player.knock = 0;
            const W = g.weapons;
            if (W && this.realKnockOut) this.realKnockOut();
        }
    }
    revivePlayer() {
        const g = this.game, W = g.weapons;
        this.playerDown = null;
        this.stats.playerRevived++;
        g.player.knock = 0;
        if (W) { W.health = 45; W.down = false; }
        g.ui.message('Back on your feet', 2.5);
    }

    // The last resort: moved next to the player out of the camera's sight.
    unstick(m) {
        const g = this.game, P = g.playerPos(), cam = g.camera.position;
        g.camera.getWorldDirection(_f);
        // CREW AI (round 12): inside a walk-in bank, on the way to a task (the hacker to the vault
        // door, a bag carrier): on to the next point of the bank's route, out of the camera's sight,
        // not back to the player (who may be elsewhere in the bank: the hacker stalled in the lobby)
        const tk = m.task;
        if (g.banks && g.banks.on && tk && Number.isFinite(tk.x) && Number.isFinite(tk.z)) {
            const wp = g.banks.waypoint(m, tk.x, tk.z);
            if (wp) {
                const y = g.world.groundAt(wp.x, wp.z, m.y + 1.6);
                const hidden = (wp.x - cam.x) * _f.x + (wp.z - cam.z) * _f.z < 0 || g.world.colliders.raycast(cam.x, cam.y, cam.z, wp.x, y + 1, wp.z, 0.5) < 1;
                const wasSeen = (m.x - cam.x) * _f.x + (m.z - cam.z) * _f.z > 0 && g.world.colliders.raycast(cam.x, cam.y, cam.z, m.x, m.y + 1, m.z, 0.5) >= 1;
                if (hidden && !wasSeen && Math.abs(y - m.y) < 2.5) {
                    m.x = wp.x; m.y = y; m.z = wp.z; m.goal = null; m.stuckT = 0; m.progT = 0; m.lastX = m.x; m.lastZ = m.z;
                    this.stats.teleports++; this.stats.bankHops = (this.stats.bankHops || 0) + 1;
                    return true;
                }
            }
        }
        for (let k = 0; k < 10; k++) {
            const a = Math.random() * 6.283, r = 3 + Math.random() * 4;
            const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, y = g.world.groundAt(x, z, P.y + 2);
            if (Math.abs(y - P.y) > 1.5) continue;
            if (g.banks && g.banks.on && !g.banks.sameSide(x, z, y, P)) continue;          // (a walk-in bank: the player's side of its walls, world/interiors/banks.js)
            const near = g.world.colliders.query(x, z, 1);
            if (near.some((c) => inside(c, x, z, y, 0.4))) continue;
            const behind = (x - cam.x) * _f.x + (z - cam.z) * _f.z < 0;
            const hidden = behind || g.world.colliders.raycast(cam.x, cam.y, cam.z, x, y + 1, z, 0.5) < 1;
            const wasSeen = (m.x - cam.x) * _f.x + (m.z - cam.z) * _f.z > 0 && g.world.colliders.raycast(cam.x, cam.y, cam.z, m.x, m.y + 1, m.z, 0.5) >= 1;
            if (!hidden || wasSeen) continue;
            m.x = x; m.y = y; m.z = z; m.goal = null; m.stuckT = 0; m.progT = 0; m.lastX = x; m.lastZ = z;
            this.stats.teleports++;
            return true;
        }
        return false;
    }

    // ------------------------------------------------------------------ drawing
    pose(m, dt) {
        const g = this.game, fig = m.actor.fig, an = m.actor.anim;
        fig.setIK('handR', null); fig.setIK('handL', null);
        if (m.out) { fig.visible = false; m.gun.visible = false; return; }
        fig.visible = true; fig.detail = 1;
        if (m.car) {
            // a passenger: seated in the car's frame (hidden in a car whose inside is not known)
            const v = m.car, info = g.people.seatOf(v);
            m.gun.visible = false;
            if (!info || !info.seat) { fig.visible = false; return; }
            bodyMatrix(v, _M);
            fig.parent = (m.carM || (m.carM = new THREE.Matrix4())).copy(_M);
            // seat 0 the driver's, 1 beside, 2 and 3 behind (the player aboard sits at the wheel: the AI driver is not drawn then)
            if (m.seat === 0 && g.vehicle === v) { fig.visible = false; return; }
            const s = info.seat, seats = [[s.x, s.z], [-s.x, s.z], [s.x, s.z - 0.95], [-s.x, s.z - 0.95]];
            const q = seats[m.seat % seats.length];
            fig.pos.set(q[0], s.y, q[1]); fig.yaw = 0;
            an.play('sit', { recline: 0.2, knee: 1.2, spread: 0.12 }, 0.2);
            an.playUpperBody(null);
            return;
        }
        fig.parent = null;
        fig.pos.set(m.x, m.y, m.z); fig.yaw = m.yaw;
        if (m.down) {
            an.playUpperBody(null);
            an.play('down', { k: 1, side: m.i % 2 ? 0.5 : -0.5 }, 0.15);
            m.gun.visible = false;
            return;
        }
        if (m.moving) an.move(m.speed, dt);
        else if (m.crouch) an.play('crouch', {}, 0.2);
        else an.play('stand', {}, 0.25);
        if (m.throwT > 0) { an.playUpperBody('throw'); m.gun.visible = false; return; }
        if (m.reloadT > 0) an.playUpperBody('reload');
        else if (m.action === 'hack' && m.hacking) { an.playUpperBody('pick'); m.gun.visible = false; return; }
        else if (this.quiet && !this.wentLoud && !m.target && m.action !== 'guard') { an.playUpperBody('hold'); }
        else an.playUpperBody('aim');
        // the gun in the hands
        gunHand(m.pitch, true, _h);
        const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), yo = m.crouch ? -0.44 : 0;
        _p.set(m.x + _h.x * cy + _h.z * sy, m.y + _h.y + yo, m.z - _h.x * sy + _h.z * cy);
        fig.setIK('handR', _p);
        const gun = m.gun;
        gun.position.copy(_p);
        gun.quaternion.setFromEuler(_e.set(-m.pitch, m.yaw, 0, 'YXZ'));
        gun.visible = true;
        void _q;
    }
    blips(out) {
        for (const m of this.mates) {
            if (m.out || m.car) continue;
            out.push({ x: m.x, z: m.z, color: m.down ? '#ff3030' : '#00abeb', size: 4, cat: 'objective', icon: 'dot', label: m.name, kind: m.down ? 'down: help them up' : `crew: ${m.role}` });
        }
    }
    // A summary for the tests and the report.
    report() {
        const out = {};
        for (const m of this.mates) {
            const s = this.statOf(m.i);
            out[m.name] = { role: m.role, hp: Math.round(m.hp), down: m.down, out: m.out, underFire: +s.underFire.toFixed(1), covered: +s.covered.toFixed(1), coverShare: s.underFire > 0.5 ? +(s.covered / s.underFire).toFixed(2) : null, dealt: Math.round(s.dealt), taken: Math.round(s.taken), kills: s.kills, shots: s.shots, hits: s.hits, reloads: s.reloads, reloadsInCover: s.reloadsInCover, exposedBy: s.exposedBy || {} };
        }
        return { ...this.stats, mates: out, moves: this.moves || {}, ms: { avg: this.ms.n ? +(this.ms.sum / this.ms.n).toFixed(3) : 0, max: +this.ms.max.toFixed(2) }, sight: { ...this.sight.stats } };
    }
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
