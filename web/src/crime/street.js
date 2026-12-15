// Crime against people in the street, and what people do about it. Everyone has a
// nature (frightened, quick on their feet, ready to fight, or, out in the country now and
// then, armed) and a wallet:
//
//   mugging       point a gun at someone close by, or stand beside them with a blade or
//                 a bat in hand, and press G: the frightened put their hands up and
//                 hand the wallet over, the quick run, the others fight or draw
//   pickpocketing walk up behind someone, without running, and press E
//   fighting back a fist for whoever attacked them or a friend; an armed citizen shoots
//
// They are the ordinary townsfolk of ai/peds.js with a few fields more; the gestures are
// played on their figures (people.js).

import * as THREE from 'three';
import { gunParts, gunGeometry, gunMaterial } from '../game/gunmesh.js';
import { gunOf } from '../game/weapondata.js';
import { usd, money } from '../game/prices.js';

// (round 31: 2026 dollars, prices.js) what is in a wallet: street crime takings ('reward')
const WALLET_LEAST = usd('reward', 20);

const _f = new THREE.Vector3(), _h = new THREE.Vector3();
const OK_MODES = { walk: 1, idle: 1, wait: 1, cross: 1, return: 1 };

export class Street {
    constructor(game, crimes) {
        this.game = game;
        this.crimes = crimes;
        this.cowering = [];
        this.victims = [];          // about to hand the wallet over
        this.fighters = [];
        this.gunmen = [];
        this.aimed = null; this.aimT = 0;
        this.mugged = 0; this.picked = 0;
        // pistols for those who carry one: held along the forearm
        const geo = gunGeometry(gunParts(gunOf('glock17'), {})).rotateX(Math.PI / 2);
        this.guns = [0, 1, 2].map(() => { const m = new THREE.Mesh(geo, gunMaterial()); m.visible = false; m.frustumCulled = false; game.scene.add(m); return m; });
    }

    nature(p) {
        if (!p.nature) {
            const r = Math.random(), rural = this.crimes.places.rural(p.x, p.z);
            // (guns are carried out in the country, now and then; in town a few will use their fists)
            p.nature = p.keeper ? 'coward' : rural ? (r < 0.45 ? 'coward' : r < 0.7 ? 'runner' : r < 0.82 ? 'fighter' : 'armed') : (r < 0.5 ? 'coward' : r < 0.8 ? 'runner' : 'fighter');
            p.wallet = usd('reward', 12 + Math.floor(Math.random() * Math.random() * 280));
        }
        return p.nature;
    }

    // Down on the ground with the hands over the head, for so many seconds.
    cow(p, secs) {
        p.cowed = true; p.cower = true; p.cowT = secs; p.cross = null;
        p.mode = 'idle'; p.idle = secs + 0.5; p.cur = 0;
        if (!this.cowering.includes(p)) this.cowering.push(p);
    }

    gesture(p, name, secs) { const pe = this.game.people; if (pe) pe.gesture(p, name, secs); }

    // ------------------------------------------------------------------ mugging
    mug(p, how) {
        const g = this.game, C = this.crimes, P = g.player.pos;
        const nat = this.nature(p), d = Math.hypot(p.x - P.x, p.z - P.z);
        p.mugged = true; p.cross = null; this.cand = null;
        p.yaw = Math.atan2(P.x - p.x, P.z - p.z);
        const words = how === 'gun' ? 'at gunpoint' : 'with a weapon in hand';
        if (nat === 'coward' || (nat === 'fighter' && how === 'gun' && d > 3.2) || (nat === 'armed' && Math.random() < 0.35)) {
            p.mode = 'idle'; p.idle = 6; p.cur = 0;
            this.victims.push({ p, t: 1.5, gave: false });
            this.gesture(p, 'handsup', 1.5);
            g.ui.message('"Take it! Take it!"', 2);
            C.report('mugging', P, { victim: p, victimTells: true, detail: `robbed a person ${words}` });
        } else if (nat === 'runner') {
            g.peds.flee(p, P.x, P.z, 8); p.wave = 1;
            g.ui.message('They run for it', 2);
            C.report('mugging', P, { victim: p, victimTells: true, detail: `tried to rob a person ${words}, who ran` });
        } else if (nat === 'fighter') {
            g.ui.message('This one would rather fight', 2);
            C.report('mugging', P, { victim: p, detail: `tried to rob a person ${words}, who fought back` });
            this.fight(p);
        } else {
            C.report('mugging', P, { victim: p, detail: `tried to rob a person ${words}, who was armed` });
            this.draw(p);
        }
        this.mugged++;
        // those standing round: away
        for (const q of g.peds.list) if (q !== p && !q.keeper && !q.witness && OK_MODES[q.mode] && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 64 && Math.random() < 0.5) g.peds.flee(q, P.x, P.z, 4 + Math.random() * 3);
    }

    // ------------------------------------------------------------------ pickpocketing
    pick(p) {
        const g = this.game, C = this.crimes, P = g.player.pos;
        const nat = this.nature(p);
        const stealth = g.roster ? g.roster.skill('stealth') : 0.3;
        const chance = 0.5 + 0.4 * stealth + (p.mode === 'idle' ? 0.1 : 0) - (nat === 'fighter' || nat === 'armed' ? 0.08 : 0);
        p.picked = true; this.cand = null;
        this.picked++;
        const pe = g.people;
        if (pe && pe.playerAnim) pe.playerAnim.playUpperBody('reach', 0.5);
        if (this.forcePick !== undefined ? this.forcePick : Math.random() < chance) {
            const cash = p.wallet || WALLET_LEAST;
            g.money += cash; p.wallet = 0;
            C.stats.takings = (C.stats.takings || 0) + cash;
            C.stats.pockets = (C.stats.pockets || 0) + 1;
            if (g.audio) g.audio.cash();
            g.ui.message(`${money(cash)} lifted: they did not feel a thing`, 2.5);
            C.theft.loot(p);
            C.report('pickpocket', P, { victim: p, range: 7, noDrivers: true, detail: 'picked a pocket' });
            return true;
        }
        g.ui.message('They felt your hand!', 2.5);
        p.yaw = Math.atan2(P.x - p.x, P.z - p.z);
        if (nat === 'fighter') { C.report('pickpocket', P, { victim: p, detail: 'was caught with a hand in a pocket' }); this.fight(p); }
        else if (nat === 'armed') { C.report('pickpocket', P, { victim: p, detail: 'was caught with a hand in a pocket' }); this.draw(p); }
        else {
            C.report('pickpocket', P, { victim: p, victimTells: true, detail: 'was caught with a hand in a pocket' });
            if (nat === 'runner') g.peds.flee(p, P.x, P.z, 5); else { p.mode = 'idle'; p.idle = 2; this.gesture(p, 'angry', 1.5); }
        }
        return false;
    }

    // ------------------------------------------------------------------ fighting back
    fight(p) {
        if (this.fighters.some((f) => f.p === p) || this.fighters.length >= 2) return;
        p.cross = null; p.mode = 'idle'; p.idle = 30; p.fighting = true;
        this.fighters.push({ p, t: 0, hit: 0.5 });
    }
    draw(p) {
        if (this.gunmen.some((f) => f.p === p) || this.gunmen.length >= this.guns.length) { this.fight(p); return; }
        const mesh = this.guns.find((m) => !m.visible);
        if (!mesh) return;
        p.cross = null; p.mode = 'idle'; p.idle = 40; p.gunman = true;
        this.gunmen.push({ p, t: 0, fire: 1.1 + Math.random() * 0.6, shots: 5 + Math.floor(Math.random() * 3), mesh, lost: 0 });
        if (this.crimes.time - (this.lastArmedMsg || -99) > 10) { this.lastArmedMsg = this.crimes.time; this.game.ui.message('They have a gun!', 2.5); }
    }
    end(list, f) {
        const p = f.p, i = list.indexOf(f);
        if (i >= 0) list.splice(i, 1);
        p.fighting = false; p.gunman = false;
        if (f.mesh) { f.mesh.visible = false; if (this.game.people) this.game.people.carry(p, null); }
        if (p.mode === 'idle' && this.game.peds.list.includes(p)) this.game.peds.flee(p, this.game.player.pos.x, this.game.player.pos.z, 6);
    }

    // Something violent has just been done here: someone standing by may take it up.
    violence(pos, victim) {
        const g = this.game;
        if (!g.peds) return;
        for (const q of g.peds.list) {
            if (q === victim || q.keeper || q.witness || !OK_MODES[q.mode]) continue;
            const d2 = (q.x - pos.x) ** 2 + (q.z - pos.z) ** 2;
            if (d2 > 81) continue;
            const nat = this.nature(q);
            if (nat === 'fighter' && Math.random() < 0.6) { this.fight(q); return; }
            if (nat === 'armed' && Math.random() < 0.7) { this.draw(q); return; }
        }
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        const C = this.crimes, peds = game.peds, P = game.player.pos, W = game.weapons;
        if (!peds) return;
        // the frightened, on the ground
        for (let i = this.cowering.length - 1; i >= 0; i--) {
            const p = this.cowering[i];
            p.cowT -= dt;
            if (p.mode !== 'idle' || p.cowT <= 0 || !peds.list.includes(p)) {
                p.cower = false; p.cowed = false;
                this.cowering.splice(i, 1);
                if (p.mode === 'idle' && !p.witness && !p.keeper && peds.list.includes(p)) peds.flee(p, P.x, P.z, 6);
                else if (p.mode === 'idle' && p.keeper && !p.witness) p.idle = 1e9;
            }
        }
        // wallets handed over
        for (let i = this.victims.length - 1; i >= 0; i--) {
            const v = this.victims[i], p = v.p;
            if (p.mode !== 'idle' || !peds.list.includes(p)) { this.victims.splice(i, 1); continue; }
            v.t -= dt;
            if (!v.gave && v.t <= 0.9) this.gesture(p, 'give', 1.2);
            if (!v.gave && v.t <= 0) {
                v.gave = true;
                const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz) || 1;
                C.drop(p.x + dx / d * 0.9, p.z + dz / d * 0.9, p.wallet || WALLET_LEAST, { what: 'A wallet' });
                C.stats.muggings = (C.stats.muggings || 0) + 1;
                C.theft.loot(p);
                p.wallet = 0;
                this.cow(p, 3 + Math.random() * 2);
                this.victims.splice(i, 1);
            }
        }
        const foot = game.mode === 'foot' && !(W && W.down);
        // fists
        for (let i = this.fighters.length - 1; i >= 0; i--) {
            const f = this.fighters[i], p = f.p;
            f.t += dt;
            const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz);
            if (p.mode !== 'idle' || !peds.list.includes(p) || f.t > 14 || d > 28 || !foot || (d < 7 && C.aimingAt(p.x, p.y, p.z, 7))) { this.end(this.fighters, f); continue; }
            p.idle = 30; p.yaw = Math.atan2(dx, dz);
            if (d > 1.15) {
                const sp = 3.4;
                p.x += dx / d * sp * dt; p.z += dz / d * sp * dt; p.cur = sp; p.phase += dt * 9;
                peds.collide(p); peds.ground(p);
            } else {
                p.cur = 0;
                f.hit -= dt;
                if (f.hit <= 0) {
                    f.hit = 0.85 + Math.random() * 0.4;
                    this.gesture(p, 'jab', 0.4);
                    W.sound.punch();
                    W.damagePlayer(6 + Math.random() * 5);
                    game.rig.addShake(0.25);
                }
            }
        }
        // guns
        for (let i = this.gunmen.length - 1; i >= 0; i--) {
            const f = this.gunmen[i], p = f.p;
            f.t += dt;
            const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz);
            const sees = d < 45 && C.los(p.x, p.y + 1.5, p.z, P.x, P.y + 1.1, P.z);
            f.lost = sees ? 0 : f.lost + dt;
            if (p.mode !== 'idle' || !peds.list.includes(p) || f.shots <= 0 || f.lost > 6 || f.t > 30 || (W && W.down)) { this.end(this.gunmen, f); continue; }
            p.idle = 40; p.cur = 0; p.yaw = Math.atan2(dx, dz);
            this.gesture(p, 'aim', 0.5);
            if (f.t > 0.5 && game.people) f.mesh.visible = game.people.carry(p, f.mesh);
            f.fire -= dt;
            if (f.fire <= 0 && sees && f.t > 0.9) {
                f.fire = 0.9 + Math.random() * 0.9; f.shots--;
                const mx = p.x + Math.sin(p.yaw) * 0.6, my = p.y + 1.4 * (p.look.height || 1), mz = p.z + Math.cos(p.yaw) * 0.6;
                const ty = P.y + (game.mode === 'drive' ? 0.5 : 1.15);
                let ax = P.x - mx, ay = ty - my, az = P.z - mz;
                const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
                W.fx.flash(mx, my, mz, ax, ay, az, 0.26);
                W.sound.at({ x: mx, y: my, z: mz }).shot('pistol', false, 1);
                peds.scare(p, 18);
                p.mode = 'idle'; p.idle = 40;
                const pv = game.mode === 'drive' && game.vehicle ? game.vehicle.speed : game.player.speed;
                let chance = Math.max(0.05, Math.min(0.3, 0.4 - d / 80));
                if (pv > 4) chance *= 0.5;
                if (Math.random() < chance) { W.fx.tracer(mx, my, mz, P.x, ty, P.z, 0.03, 0.07); W.damagePlayer(8 + Math.random() * 6); }
                else { W.fx.tracer(mx, my, mz, mx + ax * 60 + (Math.random() - 0.5) * 6, my + ay * 60 + Math.random() * 3, mz + az * 60 + (Math.random() - 0.5) * 6, 0.03, 0.07); W.sound.whizz(); }
            }
        }
        if (!foot || C.action) { this.cand = null; return; }
        // a shot fired where an armed citizen can see it
        if (W.lastShot !== this.seenShot) {
            this.seenShot = W.lastShot;
            if (!W.safe && this.gunmen.length === 0 && C.places.rural(P.x, P.z) && Math.random() < 0.5) {
                for (const q of peds.list) {
                    if (q.keeper || q.witness || q.mode === 'dead' || q.mode === 'down') continue;
                    const d2 = (q.x - P.x) ** 2 + (q.z - P.z) ** 2;
                    if (d2 < 30 * 30 && this.nature(q) === 'armed' && C.los(q.x, q.y + 1.5, q.z, P.x, P.y + 1.2, P.z)) { this.draw(q); break; }
                }
            }
        }
        // who could be robbed from here? (looked for a few times a second, not every frame)
        this.scanT = (this.scanT || 0) - dt;
        if (this.scanT <= 0) { this.scanT = 0.12; this.cand = this.scan(game); }
        if (this.cand) C.offer(this.cand);
    }

    // The person the gun is pointed at, or beside whom the player stands with a blade, or
    // whose pocket is within reach: as a prompt, or null.
    scan(game) {
        const C = this.crimes, peds = game.peds, P = game.player.pos, W = game.weapons;
        const gunUp = W.armed() && !W.stats.melee && (W.aim > 0.35 || W.raise > 0.6);
        if (gunUp) {
            // the nearest person in the line of fire
            let target = null, bd = 7.5;
            game.camera.getWorldDirection(_f);
            const fl = Math.hypot(_f.x, _f.z) || 1;
            for (const q of peds.list) {
                if (!OK_MODES[q.mode] || q.keeper || q.cowed || q.mugged || q.calling || q.fighting || q.gunman) continue;
                const dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz);
                if (d > bd || d < 0.4 || Math.abs(q.y - P.y) > 2) continue;
                if ((dx * _f.x + dz * _f.z) / (d * fl) < Math.cos(Math.atan2(0.7, d) + 0.05)) continue;
                bd = d; target = q;
            }
            this.aimed = target;
            if (!target || !C.los(P.x, P.y + 1.5, P.z, target.x, target.y + 1.2, target.z)) return null;
            return { pri: 4, text: 'G: demand their wallet', g: () => { if (OK_MODES[target.mode] && !target.mugged) this.mug(target, 'gun'); } };
        }
        this.aimed = null;
        // a blade or a bat in hand, beside someone: threaten them; empty hands behind someone: their pocket
        const melee = W.armed() && W.stats.melee && W.gunDef && !W.stats.tool;
        if (!melee && game.player.speed >= 3.4) return null;
        const fx = Math.sin(game.rig.yaw), fz = Math.cos(game.rig.yaw);
        let best = null, bd = melee ? 2.7 : 1.45;
        for (const q of peds.list) {
            if (!OK_MODES[q.mode] || q.keeper || q.cowed || q.calling || q.fighting || q.gunman) continue;
            const dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz);
            if (d > bd || Math.abs(q.y - P.y) > 1.5 || (dx * fx + dz * fz) < d * 0.3) continue;
            if (melee ? q.mugged : (q.picked || q.mugged)) continue;
            // (a pocket is picked from behind)
            if (!melee && (Math.sin(q.yaw) * -dx + Math.cos(q.yaw) * -dz) / (d || 1) > -0.25) continue;
            bd = d; best = q;
        }
        if (!best) return null;
        if (melee) return { pri: 4, text: 'G: threaten them for their wallet', g: () => { if (OK_MODES[best.mode] && !best.mugged) this.mug(best, 'blade'); } };
        return { pri: 4, text: 'E: pick their pocket', e: () => { if (OK_MODES[best.mode] && !best.picked) this.pick(best); } };
    }

    reset() {
        for (const f of this.gunmen) f.mesh.visible = false;
        this.cowering.length = 0; this.victims.length = 0; this.fighters.length = 0; this.gunmen.length = 0;
        this.mugged = 0; this.picked = 0; this.aimed = null; this.cand = null;
    }
}

void _h;
