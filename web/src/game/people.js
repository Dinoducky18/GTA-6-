// Everyone you can see: the player, the townsfolk, drivers at their wheels, a driver
// hauled out of his car. This file gives each of them a figure (figure.js) and an
// animator (poses.js), reads what the game says they are doing, and plays it.
//
// The scripted moments, getting into a car, out of it, stealing one, are in carseq.js.
//
// For other systems (the weapons, for one):
//   game.people.playerAnim.playUpperBody('aim' | 'fire' | 'reload' | null)
//   game.people.playerFig.held = anObject3D      carried in the right hand, moved every frame
//   game.people.playerFig.handPos('R', v) / handQuat('R', q)      the hand itself
//   ped.cower = true                             a townsperson ducks and covers his head
//   game.people.actor(look) / release(actor)     a figure of your own to direct

import * as THREE from 'three';
import { FigurePool, P } from './figure.js';
import { Animator } from './poses.js';
import { CarSeq, bodyMatrix } from './carseq.js';
import { PROP } from '../world/lots.js';
import { installCarFx } from './carfx.js';
import { gunHand } from './characters.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1);
const _cf = new THREE.Vector3(), _yAx = new THREE.Vector3(0, 1, 0);
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const COP = { skin: 0xc68c64, shirt: 0x1c2a4a, pants: 0x141c30, hair: 0x1a1410, hairStyle: 4, hat: 0x141c30, sleeves: 1, shorts: false, female: false, build: 1.12, shoes: 0x0a0a0a };


export class People {
    constructor(game) {
        this.game = game;
        this.pool = new FigurePool(game.scene);
        this.time = 0;
        this.heat = 0;
        // the player
        const pl = game.player;
        this.playerFig = this.pool.make({ skin: 0xc68c64, shirt: 0x00abeb, pants: 0x1d2a44, hair: 0x1a1410, height: 1, width: 1, build: 1, belly: 1, female: false, hairStyle: 0, sleeves: 0, shorts: false, shoes: 0xe8e8e8 });
        this.playerAnim = new Animator(this.playerFig);
        this.playerM = new THREE.Matrix4();
        game.scene.remove(pl.mesh);
        pl.updateMesh = () => {};
        pl.setVisible = (v) => { pl.visible = v; };
        pl.setGhost = (on) => { this.playerFig.ghost = !!on; pl.mesh.material.colorWrite = !on; };
        pl.figure = this.playerFig;
        pl.playUpperBody = (name, hold) => this.playerAnim.playUpperBody(name, hold);
        const upd = pl.update.bind(pl);
        pl.update = (dt, input, camYaw, vehicles, agents) => {
            if (this.seq.active) { this.seq.updatePlayer(dt, input, camYaw); return; }
            const y0 = pl.vel.y, g0 = pl.onGround;
            upd(dt, input, camYaw, vehicles, agents);
            if (!g0 && pl.onGround && y0 < -4) this.landed = 0.35;
        };
        this.landed = 0; this.knockMax = 0;
        // the townsfolk
        const peds = game.peds;
        peds.mesh.visible = false;
        peds.draw = () => {};
        this.pedFigs = new Map();
        this.drivers = new Map();     // traffic agent or physics car -> { fig, anim }
        this.actors = new Set();
        this.seq = new CarSeq(game, this);
        // benches someone may be sitting on
        this.benches = (game.world.content.props || []).filter((p) => p.type === PROP.BENCH && hash(p.x * 3.3 + p.z) < 0.45);
        this.sitters = new Map();
        // a traffic car that becomes a physics car keeps its driver
        const tr = game.traffic, toPhysics = tr.toPhysics.bind(tr);
        tr.toPhysics = (a, g) => {
            const car = toPhysics(a, g);
            const d = this.drivers.get(a);
            car.hasDriver = true;
            car.driverLook = d ? d.fig.look : null;
            if (d) { this.drivers.delete(a); this.drivers.set(car, d); }
            return car;
        };
        // the police step out of their car to make an arrest
        const pol = game.police, bust = pol.bust.bind(pol);
        pol.bust = (g) => { const near = this.nearestUnit(); bust(g); if (near) this.seq.copOut(near); };
        this.honkTimer = 0;
    }

    nearestUnit() {
        const g = this.game, p = g.playerPos();
        let best = null, bd = 40;
        for (const u of g.police.units) { const d = u.car.group.position.distanceTo(p); if (d < bd) { bd = d; best = u.car; } }
        return best;
    }

    // A figure for a scripted moment. Free it with release().
    actor(look) {
        const fig = this.pool.make(look);
        const a = { fig, anim: new Animator(fig), update: null };
        this.actors.add(a);
        return a;
    }
    release(a) { this.actors.delete(a); a.fig.free(); }

    // An upper-body action on one of the townsfolk for so many seconds (a witness on the
    // phone, hands up, a wallet held out): it is not overridden by their habits meanwhile.
    // Returns false if that person has no figure yet (not seen so far).
    gesture(ped, name, secs = 0.5) {
        const e = this.pedFigs.get(ped);
        if (!e) return false;
        e.anim.playUpperBody(name, secs);
        e.lookAt = this.time + secs;
        return true;
    }
    // What a townsperson's arms are doing (the name of the upper-body action), or null.
    gestureOf(ped) { const e = this.pedFigs.get(ped); return e && e.anim.upper ? e.anim.upper.name : null; }
    // Something for a townsperson to carry in the right hand (null: nothing).
    carry(ped, object) { const e = this.pedFigs.get(ped); if (e) e.fig.held = object || null; return !!e && e.fig.visible; }

    // The player is someone else, or wears something else: a new figure from the pool.
    setPlayerLook(look) {
        const pl = this.game.player, old = this.playerFig;
        const fig = this.pool.make(look);
        fig.pos.copy(old.pos); fig.yaw = old.yaw; fig.visible = old.visible; fig.ghost = old.ghost; fig.held = old.held;
        old.free();
        this.playerFig = fig;
        this.playerAnim = new Animator(fig);
        pl.figure = fig;
        this.seq.who.fig = fig; this.seq.who.anim = this.playerAnim;
        this.gunUp = false; this.toolUp = false;
        return fig;
    }

    // ------------------------------------------------------------------ every frame
    update(dt, game) {
        this.time += dt;
        const sky = game.world.sky, w = game.world.weather;
        // heat: the afternoon sun on a clear day
        const sun = Math.max(0, Math.sin((game.hour - 6) / 12 * Math.PI));
        this.heat = sun * sun * (1 - (w.rain || 0)) * (1 - (w.overcast || 0) * 0.6) * (1 - (sky.dusk || 0));
        const cam = game.camera;
        cam.getWorldDirection(_cf);
        this.pool.begin(this.time);
        this.updatePlayer(dt, game);
        this.updatePeds(dt, game);
        this.updateOfficers(dt, game);
        this.updateDrivers(dt, game);
        this.updateSitters(dt, game);
        for (const a of this.actors) {
            if (a.skip) continue;
            if (a.update) a.update(dt, a);
            if (!this.actors.has(a)) continue;
            a.anim.update(dt);
            this.sweat(a.fig, dt, a.effort || 0);
            a.fig.solve(); a.fig.draw();
        }
        this.seq.update(dt);
        if (this.seq.active) game.ui.hint('');
        this.pool.end();
        // someone leaning on the horn gets a look, or a gesture
        this.honkTimer -= dt;
        const v = game.vehicle;
        if (v && v.horn && this.honkTimer <= 0) { this.honkTimer = 1.5; this.honked(v.group.position); }
    }

    sweat(fig, dt, effort) {
        // effort builds quickly and wears off slowly; heat keeps a sheen on
        fig.exertion += ((effort > fig.exertion ? 0.25 : 0.04) * (effort - fig.exertion)) * dt * 4;
        fig.wet = Math.min(1, fig.exertion * 0.95 + this.heat * 0.4);
    }

    honked(pos) {
        const peds = this.game.peds;
        for (const p of peds.list) {
            if (p.mode === 'down' || p.mode === 'flee') continue;
            const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
            if (d > 144) continue;
            const e = this.pedFigs.get(p);
            if (e) { e.anim.playUpperBody(hash(p.slot + this.time) < 0.5 ? 'angry' : 'wave', 1.6); e.lookAt = this.time + 1.6; }
        }
    }

    updatePlayer(dt, game) {
        const pl = game.player, fig = this.playerFig, an = this.playerAnim;
        if (this.seq.active) return;        // the sequence is moving the player's figure
        if (game.mode === 'drive' && game.vehicle) {
            const v = game.vehicle;
            const seat = this.seatOf(v);
            fig.visible = !!seat;
            if (!seat) return;
            this.seated(fig, an, v, bodyMatrix(v, this.playerM), seat, dt, true);
            if (this.handsHook) this.handsHook(fig, an);      // (hands at work on something: crime/cartheft.js)
            this.sweat(fig, dt, Math.min(0.5, (v.skidAmount || 0) * 0.5));
            fig.solve(); fig.draw();
            return;
        }
        fig.parent = null;
        fig.setIK('handL', null); fig.setIK('handR', null); fig.setIK('footL', null); fig.setIK('footR', null);
        fig.visible = pl.visible;
        fig.pos.copy(pl.pos); fig.yaw = pl.yaw;
        let effort = 0;
        if (pl.knock > 0) {
            // thrown: down, lie, up again
            if (pl.knock > this.knockMax) this.knockMax = pl.knock;
            const since = this.knockMax - pl.knock;
            if (pl.knock < 0.9) an.play('getUp', { u: 1 - pl.knock / 0.9 }, 0.1);
            else an.play('down', { k: since / 0.5, spin: 1.4 }, 0.08);
            effort = 0.6;
        } else {
            this.knockMax = 0;
            if (pl.swimming) { an.play('swim', {}, 0.3); effort = 0.5; }
            else if (!pl.onGround) an.play('air', { vy: pl.vel.y }, 0.12);
            else if (this.landed > 0) { this.landed -= dt; an.play('land', {}, 0.05); }
            else { an.move(pl.speed, dt); effort = Math.min(1, Math.max(0, pl.speed - 2.2) / 3.6); }
            // E on foot: a hand out to push the door of whatever the marker is (a garage, a dealer)
            const e = game.input.down('KeyE');
            if (e && !this.eHeld) an.playUpperBody('push');
            this.eHeld = e;
        }
        this.gunHands(dt, game, pl, fig, an);
        if (this.handsHook) this.handsHook(fig, an);
        an.update(dt);
        this.sweat(fig, dt, effort);
        fig.solve(); fig.draw();
    }

    // Where someone sits in a vehicle, and what their hands hold: null if it has no seat to show.
    seatOf(v) {
        if (v.type === 'car') {
            const m = v.model;
            if (!m || !m.seats || v.glb) return null;      // (a model from a file: its inside is not known)
            return { seat: m.seats[0], steer: m.steer, roof: m.shape.top(m.xMid - m.seats[0].z) };
        }
        if (v.type === 'bike') { v.figureRider = true; return v.seatInfo || { seat: { x: 0, y: 0.8, z: -0.3 }, bars: [0.3, 1.02, 0.46], pegs: [0.17, 0.36, -0.12], bike: true }; }
        return null;
    }

    // Pose a figure at the wheel (or the bars) of a vehicle whose body frame is M.
    seated(fig, an, v, M, info, dt, player) {
        fig.parent = M;
        const s = info.seat;
        fig.pos.set(s.x, s.y, s.z); fig.yaw = 0;
        const steer = v.steerAngle !== undefined ? v.steerAngle : (v.steer || 0);     // left is positive
        const vF = v.forwardSpeed ? v.forwardSpeed() : 0;
        const lat = THREE.MathUtils.clamp((v.angVel ? v.angVel.y : 0) * vF / 9, -1, 1);
        const h = fig.look.height;
        if (info.bike) {
            const stopped = Math.abs(vF) < 1.2 ? 1 : 0;
            fig.footDown = (fig.footDown || 0) + (stopped - (fig.footDown || 0)) * Math.min(1, dt * 6);
            an.play('ride', { lean: 0, steer: steer * 2, footDown: fig.footDown }, 0.2);
            an.update(dt);
            const b = info.bars, st = (v.steer || 0) * 0.5;
            fig.setIK('handL', _v.set(b[0] * Math.cos(st), b[1], b[2] - b[0] * Math.sin(st)).applyMatrix4(M), 1);
            fig.setIK('handR', _v.set(-b[0] * Math.cos(st), b[1], b[2] + b[0] * Math.sin(st)).applyMatrix4(M), 1);
            const pg = info.pegs;
            fig.setIK('footR', _v.set(-pg[0], pg[1], pg[2]).applyMatrix4(M), 1);
            if (fig.footDown > 0.5) {
                _v.set(pg[0] + 0.32, 0.07, pg[2] + 0.1).applyMatrix4(M);
                _v.y = this.game.world.groundAt(_v.x, _v.z, _v.y + 1) + 0.07;
                fig.setIK('footL', _v, fig.footDown);
            } else fig.setIK('footL', _v.set(pg[0], pg[1], pg[2]).applyMatrix4(M), 1);
            return;
        }
        const room = info.roof - s.y - 0.16;
        const recline = Math.min(0.9, Math.max(0.16, Math.acos(Math.min(1, room / (0.84 * h)))));
        const c = v.controls || {};
        an.play('drive', { recline, steer: THREE.MathUtils.clamp(steer * 2.2, -0.6, 0.6), lat, brake: c.brake || 0, throttle: c.throttle || 0, look: player && this.game.rig.lookBack ? 2.2 : 0 }, 0.25);
        an.update(dt);
        // hands on the rim, turning with it
        const w = info.steer, turn = THREE.MathUtils.clamp(-steer * 5, -1.1, 1.1);
        const hand = (name, phi) => {
            const a = phi + turn;
            _v.set(w.x - Math.sin(a) * w.r, w.y + Math.cos(a) * w.r * Math.cos(w.tilt), w.z + Math.cos(a) * w.r * Math.sin(w.tilt) - 0.02).applyMatrix4(M);
            fig.setIK(name, _v, 1);
        };
        hand('handL', -1.15); hand('handR', 1.15);
        fig.setIK('footL', null); fig.setIK('footR', null);
    }

    // A gun in the player's hands (weapons.js places the gun; the arms follow it): the
    // aiming stance, a kick with each shot, the reload, and both hands on the gun itself.
    gunHands(dt, game, pl, fig, an) {
        const w = game.weapons;
        const armed = !!(w && w.armed() && !w.stats.melee && pl.knock <= 0 && !pl.swimming);
        if (!armed) {
            if (this.gunUp) { this.gunUp = false; an.playUpperBody(null); }
            if (w && w.inHand && pl.knock <= 0 && !pl.swimming) {
                // a bat, a knife, a petrol can in the right hand: carried, and swung or used
                // when crime/tools.js says so (swingSeq counts the blows, toolClip is what goes on)
                fig.held = w.gun; this.toolUp = true;
                const cur = an.upper ? an.upper.name : null;
                if (w.swingSeq !== this.swingSeq) { this.swingSeq = w.swingSeq; an.playUpperBody(w.swingClip || 'swing'); }
                else if (w.toolClip) an.playUpperBody(w.toolClip, 0.3);
                else if (cur !== 'swing' && cur !== 'stab' && cur !== 'throw') { if (w.stats.tool === 'pour') { if (cur) an.playUpperBody(null); } else an.playUpperBody('hold'); }
                return;
            }
            if (this.toolUp) { this.toolUp = false; fig.held = null; an.playUpperBody(null); }
            if (w && w.punchT > 0.12 && pl.knock <= 0) an.playUpperBody('push');
            return;
        }
        if (this.toolUp) { this.toolUp = false; fig.held = null; }
        this.gunUp = true;
        const reloading = w.reloadT > 0;
        if (reloading) { if (!this.gunReload) an.playUpperBody('reload'); } else if (w.kickVis > 0.9 && !(this.gunKick > 0.9)) an.playUpperBody('fire');
        else if (!an.upper || an.upperHold < 0 || (an.upper.name !== 'fire' && an.upper.name !== 'reload')) an.playUpperBody('aim');
        this.gunReload = reloading; this.gunKick = w.kickVis;
        if (!w.placed || reloading || game.rig.mode === 1 || w.scopeOn) return;
        // where the gun was put last frame, carried along with the player since
        const g = w.gun, S = w.gunScale || 1, two = w.stats.two;
        _v.copy(pl.pos).sub(w.placePos);
        _v2.set(0, 0, 0).applyMatrix4(g.matrixWorld).add(_v);
        fig.setIK('handR', _v2);
        const sup = two ? Math.max(0.12, (w.spec.support || 0.2) * S) : 0.02;
        _v3.set(two ? 0 : 0.035, two ? (w.spec.muzzle.y * S - 0.035) : -0.03, sup).applyMatrix4(g.matrixWorld).add(_v);
        fig.setIK('handL', _v3);
    }

    // ------------------------------------------------------------------ officers on foot (officers.js)
    updateOfficers(dt, game) {
        const off = game.officers;
        if (!off) return;
        const live = this.officerFigs || (this.officerFigs = new Map());
        if (!this.officersHooked) {
            // the figures here stand in for the plain crowd figures; the pistols stay as they are
            this.officersHooked = true;
            const draw = off.draw.bind(off);
            off.draw = () => { draw(); off.mesh.visible = false; };
        }
        for (const e of live.values()) e.seen = false;
        for (const o of off.list) {
            let e = live.get(o);
            if (!e) {
                const fig = this.pool.make({ skin: [0xf1c8a8, 0xc68c64, 0x9a6a46, 0x6e4a32][o.slot % 4], shirt: 0x1a2b52, pants: 0x10182c, hair: 0x14161c, height: 1.02, width: 1.05, build: 1.1, belly: 1, female: o.slot % 3 === 1, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x101010 });
                e = { fig, anim: new Animator(fig) };
                live.set(o, e);
            }
            e.seen = true;
            const fig = e.fig, an = e.anim;
            fig.visible = true; fig.detail = 1;
            fig.pos.set(o.x, o.y, o.z); fig.yaw = o.yaw;
            fig.setIK('handR', null);
            const armed = o.mode === 'out' || o.mode === 'back';
            if (o.mode === 'dead' || o.mode === 'down') {
                an.playUpperBody(null);
                if (o.mode === 'down' && o.timer <= 0) an.play('getUp', { u: 1 - o.down }, 0.15);
                else an.play('down', { k: o.down, side: o.slot % 2 ? 0.5 : -0.5 }, 0.06);
            } else {
                an.move(o.cur || 0, dt);
                an.playUpperBody(armed ? 'aim' : null);
                if (armed) {
                    // the hand to where officers.js holds the pistol
                    gunHand(o.pitch, false, _v3);
                    const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw);
                    _v2.set(o.x + _v3.x * cy + _v3.z * sy, o.y + _v3.y, o.z - _v3.x * sy + _v3.z * cy);
                    fig.setIK('handR', _v2);
                }
            }
            an.update(dt);
            this.sweat(fig, dt, armed ? 0.5 : 0.1);
            fig.solve(); fig.draw();
        }
        for (const [o, e] of live) if (!e.seen) { e.fig.free(); live.delete(o); }
    }

    // ------------------------------------------------------------------ townsfolk
    updatePeds(dt, game) {
        const peds = game.peds, cam = game.camera.position, live = this.pedFigs;
        for (const e of live.values()) e.seen = false;
        const list = peds.list;
        for (let i = 0; i < list.length; i++) {
            const p = list[i];
            let e = live.get(p);
            if (!e) {
                const fig = this.pool.make({ ...p.look, ...(p.lookExtra || {}) });
                e = { fig, anim: new Animator(fig), habit: hash(p.slot * 7.7 + p.x), partner: null, lookAt: 0 };
                live.set(p, e);
            }
            e.seen = true;
            const fig = e.fig, an = e.anim;
            const dx = p.x - cam.x, dz = p.z - cam.z, d2 = dx * dx + dz * dz;
            // behind the camera and not close: nothing to draw
            if (d2 > 64 && dx * _cf.x + dz * _cf.z < -0.25 * Math.sqrt(d2)) { fig.visible = false; continue; }
            fig.visible = true;
            fig.detail = d2 < 45 * 45 ? 1 : 0;
            fig.pos.set(p.x, p.y, p.z); fig.yaw = p.yaw;
            let effort = 0;
            if (p.mode === 'dead') {
                // shot: falls and stays down
                an.playUpperBody(null);
                an.play('down', { k: p.down, side: e.habit < 0.5 ? 0.8 : -0.8, spin: 0.6 }, 0.05);
            } else if (p.mode === 'stagger') {
                // hit: reels, a hand to the wound
                an.play('down', { k: p.down * 0.6, side: e.habit < 0.5 ? 0.5 : -0.5, spin: 0.3 }, 0.08);
                effort = 1;
            } else if (p.cower) an.play('cower', {}, 0.2);
            else if (p.mode === 'down') {
                if (p.timer > 0) an.play('down', { k: p.down, side: e.habit < 0.5 ? 0.6 : -0.6 }, 0.06);
                else an.play('getUp', { u: 1 - p.down }, 0.15);
                effort = 0.5;
            } else if (p.mode === 'flee' && p.limp) {
                // wounded: away at a limp, bent over, a hand pressed to the side
                an.move(Math.min(2.2, p.cur || 2), dt);
                an.playUpperBody('text');
                effort = 1;
            } else if (p.mode === 'flee') {
                an.move(Math.max(4.6, p.cur || 5.5), dt, true, 0.12);
                an.playUpperBody(p.wave ? 'panic' : null);
                effort = 1;
            } else if (p.mode === 'idle' || p.mode === 'wait') {
                an.move(0, dt);
                this.idleHabit(p, e, list);
            } else {
                an.move(p.cur || 0, dt);
                if (this.time > e.lookAt) an.playUpperBody(e.habit > 0.93 ? 'text' : e.habit > 0.88 ? 'phone' : null);
                effort = (p.cur || 0) > 2.5 ? 0.6 : 0.05;
            }
            an.update(dt);
            this.sweat(fig, dt, effort);
            fig.solve(); fig.draw();
        }
        for (const [p, e] of live) if (!e.seen) { e.fig.free(); live.delete(p); }
    }

    // What someone standing about does: talk to whoever is beside them, phone, look round.
    idleHabit(p, e, list) {
        const an = e.anim;
        if (this.time < e.lookAt) return;
        if (p.wave) { an.playUpperBody('wave'); return; }            // hailing a taxi
        if (p.mode === 'wait') { an.playUpperBody(e.habit > 0.8 ? 'text' : null); return; }
        if (!e.partner || e.partner.mode !== 'idle') {
            e.partner = null;
            for (const q of list) {
                if (q === p || q.mode !== 'idle') continue;
                if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 6.3) { e.partner = q; break; }
            }
        }
        if (e.partner) {
            const q = e.partner;
            e.fig.yaw = Math.atan2(q.x - p.x, q.z - p.z);
            // they take turns
            const mine = Math.floor(this.time / 3.5 + (p.slot < q.slot ? 0 : 1)) % 2 === 0;
            an.playUpperBody(mine ? 'talk' : 'listen');
        } else an.playUpperBody(e.habit < 0.3 ? 'phone' : e.habit < 0.55 ? 'text' : e.habit < 0.65 ? 'listen' : null);
    }

    // ------------------------------------------------------------------ people at the wheel
    updateDrivers(dt, game) {
        const drv = this.drivers;
        for (const d of drv.values()) d.seen = false;
        const put = (key, look) => {
            let d = drv.get(key);
            if (!d) { const fig = this.pool.make(look || {}); fig.look.height = Math.min(fig.look.height, 0.98); d = { fig, anim: new Animator(fig), M: new THREE.Matrix4() }; drv.set(key, d); }
            d.seen = true;
            return d;
        };
        // traffic drawn in full detail
        for (const a of game.traffic.agents) {
            if (a.lod !== 0) continue;
            const sl = game.traffic.inst.slot(a.kind, 0);
            const m = sl && sl.model;
            if (!m || !m.seats) continue;
            const d = put(a, a.kind === 'police' || a.kind === 'policesuv' ? COP : a.driverLook);
            d.M.compose(_v.set(a.x, a.y, a.z), _q.setFromAxisAngle(_yAx, a.yaw), _one);
            const info = { seat: m.seats[0], steer: m.steer, roof: m.shape.top(m.xMid - m.seats[0].z) };
            this.seated(d.fig, d.anim, { steerAngle: a.state === 'turn' ? a.steer : 0, forwardSpeed: () => a.v, controls: { brake: a.brake, throttle: 0.2 } }, d.M, info, dt, false);
            if (a.honking) d.anim.playUpperBody('angry', 0.8);
            d.fig.solve(); d.fig.draw();
        }
        // physics cars that still have someone in them
        for (const v of game.vehicles) {
            // (the car of a running sequence keeps its driver in the seat until he is taken out of it)
            if (v.type !== 'car' || v === game.vehicle || (this.seq.car === v && !v.hasDriver)) continue;
            // (a patrol car whose officers are out on foot, or gone, or whose driver is being walked out, is empty)
            const unit = game.police.units.find((u) => u.car === v), cop = !!unit;
            if (unit ? (unit.hold || unit.empty || v.hasDriver === false) : !v.hasDriver) continue;
            if (v.group.position.distanceToSquared(game.camera.position) > 60 * 60) continue;
            const info = this.seatOf(v);
            if (!info) continue;
            const d = put(v, cop ? COP : v.driverLook);
            this.seated(d.fig, d.anim, v, bodyMatrix(v, d.M), info, dt, false);
            d.fig.solve(); d.fig.draw();
        }
        for (const [k, d] of drv) if (!d.seen) { d.fig.free(); drv.delete(k); }
    }

    // Take the driver's figure out of a car (for the sequence that drags him out).
    takeDriver(car) {
        const d = this.drivers.get(car);
        car.hasDriver = false;
        if (d) { this.drivers.delete(car); const a = { fig: d.fig, anim: d.anim, update: null }; this.actors.add(a); return a; }
        const a = this.actor(car.driverLook || {});
        a.fig.look.height = Math.min(a.fig.look.height, 0.98);
        return a;
    }

    // A driver who has just been thrown out of his car: he lies there, gets up, and either
    // shakes a fist at the thief or simply runs; then he is one of the townsfolk again.
    thrownOut(a, at, car) {
        const peds = this.game.peds, fig = a.fig;
        let t = 0;
        const cross = Math.random() < 0.6;
        a.effort = 1;
        this.seq.log.push(`driver:out:${fig.pos.distanceTo(car.group.position).toFixed(1)}`);
        a.update = (dt) => {
            t += dt;
            fig.parent = null;
            if (t < 1.0) a.anim.play('down', { k: 1, side: 0.4 }, 0.1);
            else if (t < 2.0) a.anim.play('getUp', { u: t - 1.0 }, 0.15);
            else if (cross && t < 3.5) {
                const c = car.group.position;
                fig.yaw += Math.atan2(Math.sin(Math.atan2(c.x - fig.pos.x, c.z - fig.pos.z) - fig.yaw), Math.cos(Math.atan2(c.x - fig.pos.x, c.z - fig.pos.z) - fig.yaw)) * Math.min(1, dt * 8);
                a.anim.play('stand', {}, 0.2); a.anim.playUpperBody('angry');
            } else {
                const nr = peds.plan.nearestRoad(fig.pos.x, fig.pos.z, 60);
                const p = nr ? peds.spawnAt(nr.edge, 1, nr.t * nr.edge.len, 1) : null;
                if (p) {
                    p.x = fig.pos.x; p.z = fig.pos.z; p.y = fig.pos.y; p.look = fig.look; p.yaw = fig.yaw;
                    peds.flee(p, car.group.position.x, car.group.position.z, 9);
                    this.seq.log.push('driver:runs');
                }
                this.release(a);
            }
        };
    }

    // ------------------------------------------------------------------ people on benches
    updateSitters(dt, game) {
        const cam = game.camera.position;
        for (const b of this.benches) {
            const d2 = (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2;
            let s = this.sitters.get(b);
            if (d2 > 70 * 70 || b.broken) { if (s) { s.fig.free(); this.sitters.delete(b); } continue; }
            if (!s) {
                const fig = this.pool.make({});
                s = { fig, anim: new Animator(fig), habit: hash(b.x + b.z * 1.7) };
                const off = (s.habit - 0.5) * 0.9;
                fig.pos.set(b.x + Math.cos(b.rot) * off + Math.sin(b.rot) * -0.04, b.y + 0.47, b.z - Math.sin(b.rot) * off + Math.cos(b.rot) * -0.04);
                fig.yaw = b.rot;
                this.sitters.set(b, s);
            }
            s.anim.play('sit', { recline: 0.14, knee: 1.45, spread: 0.1 });
            s.anim.playUpperBody(s.habit < 0.35 ? 'text' : s.habit < 0.6 ? 'phone' : null);
            s.anim.update(dt);
            this.sweat(s.fig, dt, 0);
            s.fig.detail = d2 < 40 * 40 ? 1 : 0;
            s.fig.solve(); s.fig.draw();
        }
    }
}

// Hook the people into a game (called once the game's systems exist).
export function installPeople(game) {
    const people = new People(game);
    game.people = people;
    game.systems.push(people);
    installCarFx(game);
    return people;
}

void _v2; void _v3; void P;
