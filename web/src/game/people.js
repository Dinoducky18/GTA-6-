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

import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import * as THREE from 'three';
import { FigurePool, P } from './figure.js';
import { Animator, ANIM_EVENTS, ONE_SHOT, IDLE_VARIANTS, DANCES, COWERS, FIGHT_STRIKES, TALKS, noteInterest, interestNear } from './poses.js';
import { pickLook, rosterLook, PEOPLE_WEATHER } from './humanroster.js';
import { Ragdolls, carBox, placeForGetUp, installGetUp } from './ragdolls.js';
import { D, DISTRICTS } from '../world/plan.js';
import { CarSeq, bodyMatrix } from './carseq.js';
import { PROP } from '../world/lots.js';
import { installCarFx } from './carfx.js';
import { gunHand } from './characters.js';
import { animLod, REACH } from '../core/animlod.js';      // (round 16: animation level of detail by distance)
import { LIP_N, lipTrack, lipPose } from './lipsync.js';      // (round 22: mouths that move with what is said)
import { MPACK, loadMocapPack, mpackPick } from './mocappack.js';      // (round 31: the Content pack's motion capture)
import { SAMPLED_LEN } from './poses.js';

// (round 23) every figure of a list marked not yet seen this frame (Map.forEach: no iterator objects)
const unseen = (e) => { e.seen = false; };
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1);
const _cf = new THREE.Vector3(), _yAx = new THREE.Vector3(0, 1, 0);
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
// an officer: one of the roster's police (an old-style look as well, for a build without the people pack)
const copLook = () => ({ skin: 0xc68c64, shirt: 0x1c2a4a, pants: 0x141c30, hair: 0x1a1410, hairStyle: 4, hat: 0x141c30, sleeves: 1, shorts: false, female: false, build: 1.12, shoes: 0x0a0a0a, ...pickLook('officer') });
// the kind of place a district is, for who walks there
// (the districts of the counties and the newer parts of the city, by their kind)
// (round 21) a city's own classes of place by kind of district (data/cities/<id>.js people.where)
const CITY_WHERE = CITYMAP && CITY_DEF.people ? CITY_DEF.people.where || null : null;
const KIND_WHERE = { midtown: 'downtown', blocks: '', foundry: 'industry', suburb: 'hills', village: 'old', golf: 'hills', town: 'old', farm: 'forest', forest: 'forest', woods: 'forest', quarry: 'industry', docks: 'harbor', villas: 'hills', ridge: 'forest' };
// (round 10) the arguments of the newer clips, made once: none, and the two flee runs (poses.js, anim.move's clip)
const NOARG = {}, FLEE_FLAIL = { clip: 'fleeFlail' }, FLEE_LOOK = { clip: 'fleeLook' }, FLEE_CROUCH = { clip: 'crouchRun' };
const WHERE = { [D.DOWNTOWN]: 'downtown', [D.BOARDWALK]: 'beach', [D.OLD_QUARTER]: 'old', [D.HARBORSIDE]: 'harbor', [D.RUSTBELT]: 'industry', [D.SUNSET_HILLS]: 'hills', [D.AIRFIELD]: 'airfield', [D.PINE_RIDGE]: 'forest' };


export class People {
    constructor(game) {
        this.game = game;
        this.pool = new FigurePool(game.scene, 3600, { camera: game.camera, quality: game.quality ? game.quality.name : 'high' });
        this.time = 0;
        this.heat = 0;
        // (round 31) the Content pack's everyday motions, when the pack is there (nothing changes without it)
        loadMocapPack();
        // what the animators need to know of the world: the ground under a foot and what it is
        const world = game.world;
        ANIM_EVENTS.ground = (x, z, y) => world.groundAt(x, z, y);
        ANIM_EVENTS.surface = (x, z) => (world.surfaceAt ? world.surfaceAt(x, z) : world.plan && world.plan.nearestRoad && world.plan.nearestRoad(x, z, 6) ? 'pavement' : 'ground');
        this.where = (x, z) => { if (!world.plan || !world.plan.district) return ''; const d = world.plan.district(x, z); return WHERE[d] || (DISTRICTS[d] && ((CITY_WHERE && CITY_WHERE[DISTRICTS[d].kind]) ?? KIND_WHERE[DISTRICTS[d].kind])) || ''; };
        // the player: Mara Vance (another character's writer calls setLook with his own look)
        const pl = game.player;
        this.playerFig = this.pool.make({ ...rosterLook('mara'), skin: 0xc68c64, shirt: 0x00abeb, pants: 0x1d2a44, hair: 0x1a1410, shoes: 0xe8e8e8 });
        this.playerFig.hero = true;
        this.playerAnim = new Animator(this.playerFig);
        this.lookPt = new THREE.Vector3();
        if (game.applyQuality) { const aq = game.applyQuality.bind(game); game.applyQuality = (...a) => { const r = aq(...a); this.pool.setQuality(game.quality.name); return r; }; }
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
            if (!g0 && pl.onGround && y0 < -4) { this.landV = -y0; this.landed = -y0 > 9.5 ? 0.9 : 0.35; }
        };
        this.landed = 0; this.knockMax = 0;
        // bodies that fall: a few ragdolls shared by whoever is knocked down near the camera
        this.rags = new Ragdolls(game, 10);
        installGetUp();
        this.playerRag = {};
        this.ragCars = [];
        // the townsfolk
        const peds = game.peds;
        peds.mesh.visible = false;
        peds.draw = () => {};
        this.pedFigs = new Map();
        this.drivers = new Map();     // traffic agent or physics car -> { fig, anim }
        this.actors = new Set();
        this.seq = new CarSeq(game, this);
        // benches someone may be sitting on
        // (the benches of the land in full detail round the player: the list changes as chunks come and go)
        this._benchVer = -1; this._benches = [];
        Object.defineProperty(this, 'benches', { get: () => { const c = game.world.city; if (c.benchVer !== this._benchVer) { this._benchVer = c.benchVer; this._benches = c.benches.filter((p) => hash(p.x * 3.3 + p.z) < 0.45); } return this._benches; } });
        this.sitters = new Map();
        // a traffic car that becomes a physics car keeps its driver
        const tr = game.traffic, toPhysics = tr.toPhysics.bind(tr);
        tr.toPhysics = (a, g) => {
            const car = toPhysics(a, g);
            const d = this.drivers.get(a);
            car.hasDriver = true;
            car.driverLook = d ? d.fig.look : (a.driverLook || null);
            if (d) { this.drivers.delete(a); this.drivers.set(car, d); }
            return car;
        };
        // the police step out of their car to make an arrest
        const pol = game.police, bust = pol.bust.bind(pol);
        pol.bust = (g) => { const near = this.nearestUnit(); bust(g); if (near) this.seq.copOut(near); };
        this.honkTimer = 0;
    }

    // a look for someone new at a place
    lookAt(x, z, role = 'ped') { return pickLook(role, this.where(x, z)); }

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

    // ------------------------------------------------------------------ falling bodies (ragdoll.js)
    // e: any record kept for a figure (it gets .rag, .kept, .blend). Returns true if a ragdoll took the figure.
    // opts (ragdolls.js / ragbehave.js): { cause, alive, wound }; a car about to strike or striking the
    // body is found here (it then does the throwing, by its shape), as is a blast or a shot just now.
    ragStart(e, fig, vx, vy, vz, tone = 1, opts = {}) {
        if (e.rag || !this.pool.humans || fig.lod > 1 || fig.parent) return !!e.rag;
        const R = this.rags, now = this.game.realTime || 0;
        // a car at the body, moving
        let hitBy = null;
        for (const c of this.ragCars) {
            if (!c.vel || c.vel.lengthSq() < 4) continue;
            _v.copy(fig.f.pelvis.p).applyMatrix4(c.inv);
            if (Math.abs(_v.x) < c.hw + 0.7 && _v.z > -c.hl && _v.z < c.hl + 1.6 && _v.y < 2.2) { hitBy = c; break; }
        }
        const o = { ...opts };
        if (hitBy) { o.hitBy = hitBy; o.cause = o.cause === 'explosion' ? o.cause : 'car'; vx *= 0.1; vz *= 0.1; vy = 0; }
        // (a blast just now, near enough: whatever the death was called, the blast throws the body)
        const B = R.lastBlast, pp = fig.f.pelvis.p;
        const blast = B && now - B.t < 0.6 && Math.hypot(pp.x - B.x, pp.z - B.z) < B.radius * 1.2;
        if (blast) o.cause = 'explosion';
        if (blast) { vx = 0; vy = 0; vz = 0; }
        const S = R.lastShot, shot = S && S.fig === fig && now - S.t < 2.5 && !hitBy && !blast;
        e.rag = R.take(fig, vx, vy, vz, tone, o);
        if (!e.rag) return false;
        if (blast) e.rag.blast(B.x, B.y, B.z, B.power, R.cover(B.x, B.y, B.z, e.rag.p[3], e.rag.p[4], e.rag.p[5]));
        // shot: the bullet's push at the height it struck, where the body is now
        if (shot) e.rag.hit(e.rag.p[0] - S.dx * 0.1, fig.f.base.p.y + S.h, e.rag.p[2] - S.dz * 0.1, S.dx, 0, S.dz, S.imp * 0.7);
        fig.lieFront = false;
        e.frozen = false;
        return true;
    }
    // one frame of a falling body: returns where its hips are now
    // (asleep once still: no work; frozen to its points when the pool runs short: ragdolls.js)
    ragStep(e, fig, dt) {
        return this.rags.step(e, fig, Math.min(dt, 0.05), this.ragGround, this.ragCars);
    }
    // The player is put somewhere else (the hospital, a new game, a switch): whatever was left
    // of the body lying where he fell goes, with nothing kept to blend from.
    resetPlayerBody() {
        const e = this.playerRag;
        if (e.rag) { this.rags.give(e.rag); e.rag = null; }
        e.kept = null; e.blend = 0;
        this.knockMax = 0;
    }
    // the figure leaves its ragdoll: its bones are kept to blend from, and it faces the way the body lies
    ragEnd(e, fig) {
        const r = e.rag;
        if (!r) return;
        // (a body that is not where the player now is, because he was moved, is not slid across)
        if (e === this.playerRag && Math.hypot(r.p[0] - this.game.player.pos.x, r.p[2] - this.game.player.pos.z) > 3) { this.resetPlayerBody(); return; }
        e.kept = fig.keepBones(e.kept); e.blend = 1;
        // up from the back or the front by how it lies, the clip's first pose laid where the body lies
        placeForGetUp(fig, r.p, this.ragGround, r.frozen ? r.faceUp : r.faceUp());
        this.rags.give(r); e.rag = null;
    }
    // after the clip's solve: what is left of the ragdoll's pose fades out of the bones
    ragBlend(e, fig, dt) {
        if (!(e.blend > 0)) return;
        const k = e.blend * e.blend * (3 - 2 * e.blend);
        fig.blendBones(e.kept, k);
        e.blend -= dt / 0.6;
    }
    // the cars near the camera as boxes, for bodies to land on and roll off
    ragBoxes(game) {
        const list = this.ragCars, cam = game.camera.position;
        let n = 0;
        this.ragGround = this.ragGround || ((x, z, y) => game.world.groundAt(x, z, y));
        if (this.rags.free.length < 10 || this.playerRag.rag) for (const v of game.vehicles) {
            if (v.type !== 'car' || v.group.position.distanceToSquared(cam) > 30 * 30) continue;
            // (the body's frame and side profile: bumper, bonnet, windscreen, roof, boot)
            list[n] = carBox(v, list[n]);
            n++;
        }
        list.length = n;
    }

    // An upper-body action on one of the townsfolk for so many seconds (a witness on the
    // phone, hands up, a wallet held out): it is not overridden by their habits meanwhile.
    // Returns false if that person has no figure yet (not seen so far).
    gesture(ped, name, secs = 0.5) {
        const e = this.pedFigs.get(ped);
        if (!e) return false;
        // (round 10) a punch in a fight is one of the strikes (FIGHT_STRIKES: jab, lead jab, cross, hook, kick),
        // played for its own length, and whoever it is thrown at blocks it or takes it (fightStrike)
        if (name === 'jab' && ped.fighting) { name = this.fightStrike(ped); if (name !== 'jab') secs = ONE_SHOT[name] || 0.8; }
        if (name === 'kick') { e.kickUntil = this.time + secs; e.lookAt = this.time + secs; e.anim.playUpperBody(null); return true; }
        e.anim.playUpperBody(name, secs);
        e.lookAt = this.time + secs;
        return true;
    }
    // (round 10) Which strike a fighter throws, and the answer of the one in front of him (another fighter
    // within 2.5 m): a block, or the blow taken (hitReact a moment later, as it lands). Not every frame: per blow.
    fightStrike(ped) {
        const name = FIGHT_STRIKES[Math.floor(hash(ped.slot * 1.31 + this.time * 7.7) * FIGHT_STRIKES.length) % FIGHT_STRIKES.length];
        for (const q of this.game.peds.list) {
            if (q === ped || !q.fighting || q.mode !== 'idle' || (q.x - ped.x) ** 2 + (q.z - ped.z) ** 2 > 6.25) continue;
            const te = this.pedFigs.get(q);
            if (!te) break;
            if (hash(q.slot + this.time * 3.3) < 0.4) { te.anim.playUpperBody('block'); te.lookAt = this.time + 0.6; } else { te.hitAt = this.time + 0.15; te.hitUntil = te.hitAt + 0.7; }
            break;
        }
        return name;
    }
    // A townsperson says something (audio/speech.js): for secs seconds they turn to the
    // player, talk with their hands and head (mood 'angry': the angry arms), and the mouth
    // moves. Returns false if that person has no figure (the line is still heard).
    // (round 22) text: what is said; the mouth then follows its letters (lipsync.js) and stops when the line does.
    speak(ped, secs = 2, mood = 'talk', text = null) {
        const e = this.pedFigs.get(ped);
        if (!e) return false;
        e.speakUntil = this.time + secs; e.speakMood = mood;
        e.lookAt = this.time + secs;
        if (text) { e.lip = lipTrack(text, e.lip || new Float32Array(LIP_N * 3)); e.lipT0 = this.time; e.lipSecs = Math.max(0.3, secs - 0.3); } else e.lipSecs = 0;
        return true;
    }
    // (round 22) The played character says something: their mouth follows it too.
    speakPlayer(secs = 2, text = null) {
        if (!text) { this.playerLipSecs = 0; return; }
        this.playerLip = lipTrack(text, this.playerLip || new Float32Array(LIP_N * 3)); this.playerLipT0 = this.time; this.playerLipSecs = Math.max(0.3, secs);
    }
    // how loud the voice is now (0 .. 1), where the speech knows it (the neural voice); -1 otherwise
    // (who: the townsperson, or nothing for whoever is speaking)
    loudNow(who) { const A = this.game.audio, sp = A && A.speech; return sp && sp.mouthIsReal && sp.mouthIsReal(who) ? sp.mouthAt(who) : -1; }
    // What a townsperson's arms are doing (the name of the upper-body action), or null.
    gestureOf(ped) { const e = this.pedFigs.get(ped); return e && e.anim.upper ? e.anim.upper.name : null; }
    // Something for a townsperson to carry in the right hand (null: nothing).
    carry(ped, object) { const e = this.pedFigs.get(ped); if (e) e.fig.held = object || null; return !!e && e.fig.visible; }

    // The player is someone else, or wears something else: a new figure from the pool.
    setPlayerLook(look) {
        const pl = this.game.player, old = this.playerFig;
        const fig = this.pool.make(look);
        fig.pos.copy(old.pos); fig.yaw = old.yaw; fig.visible = old.visible; fig.ghost = old.ghost; fig.held = old.held;
        this.resetPlayerBody();
        fig.hero = true;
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
        if (!this.hooked) this.hookInterest(game);
        this.rags.begin();
        this.ragBoxes(game);
        const sky = game.world.sky, w = game.world.weather;
        PEOPLE_WEATHER.rain = w.rain || 0;
        // heat: the afternoon sun on a clear day
        const sun = Math.max(0, Math.sin((game.hour - 6) / 12 * Math.PI));
        this.heat = sun * sun * (1 - (w.rain || 0)) * (1 - (w.overcast || 0) * 0.6) * (1 - (sky.dusk || 0));
        const cam = game.camera;
        cam.getWorldDirection(_cf);
        // the hair blows the way the weather does (the wind in m/s, the way it blows) and gets wet in the rain
        const hr = this.pool.hair;
        if (hr) { const ws = w.windSpeed !== undefined ? w.windSpeed : (w.wind || 0) * 8; hr.wind.set((w.windX !== undefined ? w.windX : 1) * ws, 0, (w.windZ !== undefined ? w.windZ : 0) * ws); hr.rain = w.rain || 0; }
        this.pool.begin(this.time);
        this.updatePlayer(dt, game);
        this.updatePeds(dt, game);
        this.updateOfficers(dt, game);
        this.updateDrivers(dt, game);
        this.updateSitters(dt, game);
        if (game.kids) game.kids.draw(dt, game, this);      // (round 29: the children, game/kids.js)
        for (const a of this.actors) {
            if (a.skip) continue;
            // (round 30: an update that returns true has posed and drawn its figure itself, or hidden it: multiplayer.js)
            if (a.update && a.update(dt, a) === true) continue;
            if (!this.actors.has(a)) continue;
            if (a.rag) { this.ragStep(a, a.fig, dt); a.fig.draw(); continue; }
            a.anim.update(dt);
            this.sweat(a.fig, dt, a.effort || 0);
            a.fig.solve(); this.ragBlend(a, a.fig, dt); a.fig.draw();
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
        const pr = this.playerRag;
        if (pl.knock > 0 && this.deaths && this.deaths.player(pr, pl, fig, an, dt)) return;      // killed (deaths.js)
        if (pl.knock > 0) {
            // thrown: a falling body until it is time to get up again
            if (pl.knock > this.knockMax) this.knockMax = pl.knock;
            const since = this.knockMax - pl.knock;
            if (pl.knock >= 0.9) {
                if (!pr.rag && since < 0.1) { fig.solve(); this.ragStart(pr, fig, pl.vel.x, 1.5 + Math.abs(pl.vel.y) * 0.3, pl.vel.z, 1, { cause: 'down', alive: true }); }
                if (pr.rag) {
                    const p = this.ragStep(pr, fig, dt);
                    pl.pos.x = p[0]; pl.pos.z = p[2];
                    this.sweat(fig, dt, 0.6);
                    fig.draw();
                    return;
                }
                an.play('down', { k: since / 0.5, spin: 1.4 }, 0.08);
            } else {
                if (pr.rag) { this.ragEnd(pr, fig); pl.yaw = fig.yaw; an.name = 'down'; }
                an.play('getUp', { u: 1 - pl.knock / 0.9 }, 0.1);
            }
            effort = 0.6;
        } else {
            if (pr.rag) this.ragEnd(pr, fig);
            this.knockMax = 0;
            // (round 10) in the water: treading it when still, breaststroke when slow, the crawl faster
            if (pl.swimming) { an.play(pl.speed < 0.5 ? 'tread' : pl.speed < 2.4 ? 'breaststroke' : 'swim', NOARG, 0.4); effort = pl.speed < 0.5 ? 0.3 : 0.5; fig.hairWet = 1; }
            else if (pl.sitting) an.play('sit', pl.sitting, 0.25);          // on a chair, a sofa, a bar stool (world/interiors)
            else if (pl.lying) an.play('down', { k: 1, spin: 0 }, 0.3);     // asleep in a bed
            else if (!pl.onGround) an.play(pl.vel.y < -7.5 ? 'fallFlail' : 'air', { vy: pl.vel.y }, 0.12);
            else if (this.landed > 0) { this.landed -= dt; an.play((this.landV || 0) > 9.5 ? 'landHard' : 'land', { v: this.landV || 6 }, 0.05); }
            else if (this.reloads && this.reloads.override(pl, an, dt)) effort = 0.7;      // over a low wall (reloads.js)
            else { an.move(pl.speed, dt, false, 0.2, this.reloads ? this.reloads.moveOpts(pl) : null); effort = Math.min(1, Math.max(0, pl.speed - 2.2) / 3.6); }
            // E on foot: a hand out to push the door of whatever the marker is (a garage, a dealer)
            const e = game.input.down('KeyE');
            if (e && !this.eHeld) an.playUpperBody('push');
            this.eHeld = e;
        }
        this.gunHands(dt, game, pl, fig, an);
        // the head follows where the player looks (the camera), a little
        // (a screen that shows the player, a shop's mirror, says where he looks: game.modal.lookAt)
        if (game.state === 'modal' && game.modal && game.modal.lookAt) this.lookPt.copy(game.modal.lookAt);
        else game.camera.getWorldDirection(this.lookPt).multiplyScalar(12).add(game.camera.position);
        an.lookAt(game.rig && game.rig.mode === 1 ? null : this.lookPt, 0.7);
        if (this.handsHook) this.handsHook(fig, an);
        an.update(dt);
        // (round 22) the played character's mouth follows what they say (speakPlayer)
        if (this.playerLipSecs > 0) { const u = (this.time - this.playerLipT0) / this.playerLipSecs; if (u < 1) lipPose(this.playerLip, u, fig.pose, 1, this.loudNow()); else this.playerLipSecs = 0; }
        this.sweat(fig, dt, effort);
        fig.solve(); this.ragBlend(pr, fig, dt); fig.draw();
    }

    // Where someone sits in a vehicle, and what their hands hold: null if it has no seat to show.
    seatOf(v) {
        if (v.type === 'car') {
            const m = v.model;
            if (!m || !m.seats || (v.glb && !v.glbRig)) return null;      // (a model from a file: its inside is not known; round 29: a game-ready one sits where the generated car's seats are)
            return { seat: m.seats[0], steer: m.steer, roof: m.shape.top(m.xMid - m.seats[0].z) };
        }
        if (v.type === 'bike') { v.figureRider = true; return v.seatInfo || { seat: { x: 0, y: 0.8, z: -0.3 }, bars: [0.3, 1.02, 0.46], pegs: [0.17, 0.36, -0.12], bike: true }; }
        return null;
    }

    // a hand at angle a round the rim of wheel w (in the car's frame M); leaves the point in _v
    handOnWheel(fig, name, a, w, M) {
        _v.set(w.x - Math.sin(a) * w.r, w.y + Math.cos(a) * w.r * Math.cos(w.tilt), w.z + Math.cos(a) * w.r * Math.sin(w.tilt) - 0.02).applyMatrix4(M);
        fig.setIK(name, _v, 1);
    }

    // Pose a figure at the wheel (or the bars) of a vehicle whose body frame is M.
    seated(fig, an, v, M, info, dt, player) {
        fig.parent = M;
        // the air in the cabin: a roofed car shuts the wind out, less so with a window down or a pane broken (the hair feels the rest)
        let shut = 0;
        if (v.type === 'car' && !(v.spec && v.spec.open) && !v.convertible) { let broken = 0; if (v.paneState) for (const k in v.paneState) if (v.paneState[k] >= 2) broken++; shut = 1 - Math.min(1, (v.windowsDown ? 0.7 : 0) + broken * 0.3); }
        fig.hairShelter = shut; fig.hairSeat = v.type === 'car' ? 1 : 0;      // (the seat's back holds the hair)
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
        // the seat is slid forward until the hands reach the wheel (as people set it to their arms)
        const slide = fig.seatSlide || 0;
        fig.pos.z += slide;
        const room = info.roof - s.y - 0.16;
        const recline = Math.min(0.9, Math.max(0.16, Math.acos(Math.min(1, room / (0.84 * h)))));
        const c = v.controls;
        // (one object for the clip's arguments per figure, filled again each frame)
        const da = an.driveArg || (an.driveArg = { recline: 0, steer: 0, lat: 0, brake: 0, throttle: 0, look: 0 });
        da.recline = recline; da.steer = THREE.MathUtils.clamp(steer * 2.2, -0.6, 0.6); da.lat = lat; da.brake = (c && c.brake) || 0; da.throttle = (c && c.throttle) || 0; da.look = player && this.game.rig.lookBack ? 2.2 : 0;
        an.play('drive', da, 0.25);
        an.update(dt);
        // hands on the rim, turning with it
        const w = info.steer, turn = THREE.MathUtils.clamp(-steer * 5, -1.1, 1.1);
        this.handOnWheel(fig, 'handL', -1.15 + turn, w, M); _cf.copy(_v); this.handOnWheel(fig, 'handR', 1.15 + turn, w, M); _cf.add(_v).multiplyScalar(0.5);
        fig.setIK('footL', null); fig.setIK('footR', null);
        // (from the shoulders of the last frame: how much further forward to sit, along the car)
        const F = fig.f;
        if (F.uaL.p.lengthSq() > 0 && F.uaR.p.lengthSq() > 0) {
            const arm = F.uaL.p.distanceTo(F.faL.p) + F.faL.p.distanceTo(F.hL.p) + 0.07, T = arm * 0.9;
            _v2.copy(F.uaL.p).add(F.uaR.p).multiplyScalar(0.5);
            _v3.copy(_cf).sub(_v2);
            const fwd = _v.set(0, 0, 1).transformDirection(M), a = _v3.dot(fwd), perp2 = Math.max(0, _v3.lengthSq() - a * a);
            const dz = perp2 < T * T ? a - Math.sqrt(T * T - perp2) : a;
            const want = THREE.MathUtils.clamp(slide + dz, 0, 0.3);
            fig.seatSlide = slide + (want - slide) * Math.min(1, dt * 10);
        }
    }

    // A gun in the player's hands (weapons.js places the gun; the arms follow it): the
    // aiming stance, a kick with each shot, the reload, and both hands on the gun itself.
    gunHands(dt, game, pl, fig, an) {
        const w = game.weapons;
        // a lock picked, a door forced, a car's wires: the crime's own clip ('pick', 'push')
        // plays and nothing is held up or aimed (weapons.armed() puts the gun away too)
        if (game.crimes && game.crimes.freeze) { this.gunUp = false; this.toolUp = false; fig.held = null; return; }
        // (round 30: a basket, a bag, something to eat in the hands: game/shop/shopping.js places them itself)
        if (game.shopping && game.shopping.handsFull) { if (this.gunUp || this.toolUp) an.playUpperBody(null); this.gunUp = false; this.toolUp = false; fig.held = null; return; }
        // (a screen that shows the player trying things on: nothing in the hands, the arms at rest)
        if (game.state === 'modal' && game.modal && game.modal.handsFree) { if (this.gunUp || this.toolUp) an.playUpperBody(null); this.gunUp = false; this.toolUp = false; fig.held = null; return; }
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
            // (round 10) each punch a strike of its own, in turn: lead jab, cross, hook (it was a push)
            if (w && w.punchT > 0.3 && !(this.punchWas > 0.3) && pl.knock <= 0) { this.punchN = ((this.punchN || 0) + 1) % 3; an.playUpperBody(this.punchN === 1 ? 'leadJab' : this.punchN === 2 ? 'cross' : 'hook'); }
            this.punchWas = w ? w.punchT : 0;
            return;
        }
        if (this.toolUp) { this.toolUp = false; fig.held = null; }
        this.gunUp = true;
        // reloads by kind of gun and the draw from the holster, both hands on the gun (reloads.js)
        if (this.reloads && this.reloads.player(fig, an, w, dt)) { this.gunReload = w.reloadT > 0; this.gunKick = w.kickVis; return; }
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
        live.forEach(unseen);
        for (const o of off.list) {
            let e = live.get(o);
            if (!e) {
                const fig = this.pool.make({ skin: [0xf1c8a8, 0xc68c64, 0x9a6a46, 0x6e4a32][o.slot % 4], shirt: 0x1a2b52, pants: 0x10182c, hair: 0x14161c, height: 1.02, width: 1.05, build: 1.1, belly: 1, female: o.slot % 3 === 1, hairStyle: 0, sleeves: 1, shorts: false, shoes: 0x101010, ...pickLook('officer') });
                e = { fig, anim: new Animator(fig) };
                live.set(o, e);
            }
            e.seen = true;
            const fig = e.fig, an = e.anim;
            fig.visible = true; fig.detail = 1;
            fig.pos.set(o.x, o.y, o.z); fig.yaw = o.yaw;
            fig.setIK('handR', null);
            const armed = o.mode === 'out' || o.mode === 'back';
            if (o.mode === 'dead' && this.deaths && this.deaths.officer(e, o, fig, an, dt)) continue;
            if (this.reloads && armed && this.reloads.officer(e, o, fig, an, dt)) continue;
            let adt = dt;      // (round 16: animation LOD; a fallen officer always animates)
            if (o.mode !== 'dead' && o.mode !== 'down') { adt = animLod.step(e, o.x, o.z, dt, REACH.people); if (adt < 0) { fig.drawKept(); continue; } }
            if (o.mode === 'dead' || o.mode === 'down') {
                an.playUpperBody(null);
                if (o.mode === 'down' && o.timer <= 0) an.play('getUp', { u: 1 - o.down }, 0.15);
                else an.play('down', { k: o.down, side: o.slot % 2 ? 0.5 : -0.5 }, 0.06);
            } else {
                an.move(o.cur || 0, adt);
                an.playUpperBody(armed ? 'aim' : null);
                if (armed) {
                    // the hand to where officers.js holds the pistol
                    gunHand(o.pitch, false, _v3);
                    const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw);
                    _v2.set(o.x + _v3.x * cy + _v3.z * sy, o.y + _v3.y, o.z - _v3.x * sy + _v3.z * cy);
                    fig.setIK('handR', _v2);
                }
            }
            an.update(adt);
            this.sweat(fig, adt, armed ? 0.5 : 0.1);
            fig.solve(); fig.draw();
        }
        live.forEach((e, o) => { if (!e.seen) { e.fig.free(); live.delete(o); } });
    }

    // ------------------------------------------------------------------ townsfolk
    updatePeds(dt, game) {
        const peds = game.peds, cam = game.camera.position, live = this.pedFigs;
        live.forEach(unseen);
        const list = peds.list;
        for (let i = 0; i < list.length; i++) {
            const p = list[i];
            let e = live.get(p);
            if (!e) {
                // (someone who has no place in the roster yet gets one by where he is)
                if (!p.look.id && this.pool.humans) Object.assign(p.look, this.lookAt(p.x, p.z));
                const fig = this.pool.make({ ...p.look, ...(p.lookExtra || {}) });
                // (round 23: every field a townsperson's record ever gets, here at once and in this order, numbers as numbers: fields
                // added later in different orders (a ragdoll, a line said, a fight, the animation schedule's lodI) gave the records a
                // dozen shapes, and every fraction updatePeds() read from one was a new number object)
                e = { fig, anim: new Animator(fig), habit: hash(p.slot * 7.7 + p.x), partner: null, lookAt: 0, eyes: new THREE.Vector3(),
                    seen: false, rag: null, ragTried: false, carry: null, night: false, dancing: false, mbody: null, kickUntil: 0, hitAt: 0, hitUntil: 0,
                    speakUntil: 0, speakMood: '', lip: null, lipT0: 0, lipSecs: 0, lipT: 0, kept: null, blend: 0, frozen: false, dying: null, cover: null,
                    impSum: 0, impT: 0, lodI: undefined, ped: p };      // (ped: the townsperson this record draws, for the loops over the records)
                this.carryFor(p, e);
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
            // killed: a death by its cause, then a falling body (deaths.js)
            if (p.mode === 'dead' && this.deaths && this.deaths.ped(e, p, fig, an, dt)) continue;
            // knocked down or killed near the camera: a falling body (far away, the canned fall)
            const falling = p.mode === 'dead' || (p.mode === 'down' && p.timer > 0);
            if (falling && !e.rag && !e.ragTried) { e.ragTried = true; fig.solve(); this.ragStart(e, fig, p.vx * 1.2, 1.2 + Math.hypot(p.vx, p.vz) * 0.25, p.vz * 1.2, p.mode === 'dead' ? 0.3 : 1, { cause: p.mode === 'dead' ? 'chest' : 'shove', alive: p.mode !== 'dead' }); }
            if (!falling) e.ragTried = false;
            // ROUND 16 (animation LOD): a walker, a stander, a runner further off takes its turn (core/animlod.js); between
            // turns its last pose only moves with it. A falling body, a ragdoll, a hit and a death always animate.
            let adt = dt;
            if (!e.rag && !falling && p.mode !== 'stagger' && p.mode !== 'dead') {
                adt = animLod.step(e, p.x, p.z, dt, REACH.people);
                if (adt < 0) { fig.drawKept(); continue; }
            }
            if (e.rag) {
                if (falling) {
                    const r = this.ragStep(e, fig, adt);
                    p.x = r[0]; p.z = r[2]; p.vx = 0; p.vz = 0;
                    an.playUpperBody(null);
                    this.sweat(fig, adt, 0.5);
                    fig.draw();
                    continue;
                }
                this.ragEnd(e, fig); p.yaw = fig.yaw; an.name = 'down';
            }
            if (p.mode === 'dead') {
                // shot: falls and stays down
                an.playUpperBody(null);
                an.play('down', { k: p.down, side: e.habit < 0.5 ? 0.8 : -0.8, spin: 0.6 }, 0.05);
            } else if (p.mode === 'stagger') {
                // hit: reels, a hand to the wound
                an.playUpperBody(null);
                an.play('stagger', { k: 0.5 + p.down, side: e.habit < 0.5 ? 1 : -1 }, 0.1);
                effort = 1;
            } else if (p.cower) an.play(COWERS[Math.floor(e.habit * COWERS.length) % COWERS.length], NOARG, 0.2);      // (round 10) three ways of cowering
            else if (p.mode === 'down') {
                if (p.timer > 0) an.play('down', { k: p.down, side: e.habit < 0.5 ? 0.6 : -0.6 }, 0.06);
                else an.play('getUp', { u: 1 - p.down }, 0.15);
                effort = 0.5;
            } else if (p.mode === 'flee' && p.limp) {
                // wounded: away at a limp, bent over, a hand pressed to the side
                an.move(Math.min(2.2, p.cur || 2), adt, false, 0.2, { limp: 0.8 });
                an.playUpperBody('text');
                effort = 1;
            } else if (p.mode === 'flee') {
                // (round 10) a fifth flee with the arms flung about, a fifth looking back over the shoulder (poses.js)
                an.move(Math.max(4.6, p.cur || 5.5), adt, true, 0.12, e.habit < 0.2 ? FLEE_FLAIL : e.habit < 0.4 ? FLEE_LOOK : e.habit < 0.5 ? FLEE_CROUCH : null);      // (round 20: a tenth run bent double)
                an.playUpperBody(p.wave ? 'panic' : null);
                effort = 1;
            } else if (p.mode === 'idle' || (p.mode === 'wait' && !(p.cur > 0))) {      // (round 31: stepping into one's place at the kerb is walked)
                // (round 10) standing about: a fighter's stance, a dance, or one of the idle variants (idleBody);
                // turning on the spot still takes anim.move's shuffling steps
                const body = p.mode === 'idle' ? this.idleBody(p, e, game) : null;
                if (body && Math.abs(an.yawRate) < 0.9) an.play(body, NOARG, body === 'kick' || body === 'hitReact' ? 0.1 : 0.4); else an.move(0, adt);
                this.idleHabit(p, e, list);
            } else {
                an.move(p.cur || 0, adt);
                // (an umbrella is held up like a phone: game/weather/wxpeople.js draws it)
                fig.hairCover = p.umbrella ? 1 : 0;
                // (round 10: bags or a box carried, and the newer phone clips for some)
                if (this.time > e.lookAt) an.playUpperBody(p.umbrella ? 'phone' : e.carry ? e.carry : e.habit > 0.965 ? 'phoneText' : e.habit > 0.93 ? 'text' : e.habit > 0.905 ? 'phoneTalk' : e.habit > 0.88 ? 'phone' : null);
                effort = (p.cur || 0) > 2.5 ? 0.6 : 0.05;
            }
            // saying something: to the player, with hands, head and mouth (speak())
            const talking = e.speakUntil > this.time && (p.mode === 'idle' || p.mode === 'walk' || p.mode === 'wait' || p.mode === 'return' || (p.mode === 'down' && p.timer <= 0));
            if (talking) {
                const pp = game.playerPos();
                if (p.mode !== 'walk') { const want = Math.atan2(pp.x - p.x, pp.z - p.z); let dy = want - fig.yaw; dy -= Math.round(dy / 6.2832) * 6.2832; fig.yaw += dy * Math.min(1, adt * 8); p.yaw = fig.yaw; }
                an.playUpperBody(e.speakMood === 'angry' ? 'angry' : this.talkClip(p, e));
            }
            if (this.deaths) this.deaths.cover(e, p, an);        // keeping low after shots (deaths.js)
            // eyes: on whoever they talk to, on the player when he comes close or does something alarming
            if (d2 < 30 * 30) {
                const pp = game.playerPos(), pd = (p.x - pp.x) ** 2 + (p.z - pp.z) ** 2;
                if (e.partner && p.mode === 'idle') an.lookAt(e.eyes.set(e.partner.x, e.partner.y + 1.6, e.partner.z));
                else if (pd < (p.mode === 'flee' || p.cower ? 400 : e.habit < 0.5 ? 20 : 9) && pd > 0.3) an.lookAt(e.eyes.set(pp.x, pp.y + 1.55, pp.z), p.mode === 'walk' ? 0.6 : 1);
                // (round 20) otherwise a shot, a bang or a crash within its reach draws the eyes for a few seconds
                else if (p.mode !== 'dead' && interestNear(p.x, p.z, this.time, e.eyes, e.habit * 0.45)) an.lookAt(e.eyes, 1);
                else if (p.scene && p.scene.look && p.mode === 'idle') an.lookAt(e.eyes.set(p.scene.fx, p.scene.fy, p.scene.fz), 0.8);      // (round 22: what a scene is about)
                else an.lookAt(null);
                if (e.speakUntil > this.time && p.mode !== 'dead') { an.playFace('talk'); if (pd > 0.3) an.lookAt(e.eyes.set(pp.x, pp.y + 1.55, pp.z), 1); }
                else an.playFace(p.mode === 'flee' || p.cower ? 'fear' : p.mode === 'stagger' || p.limp ? 'pain' : e.partner && p.mode === 'idle' ? 'smile' : null);
            }
            an.update(adt);
            // (round 22) the mouth of someone speaking follows the line's letters
            if (e.lipSecs > 0 && e.speakUntil > this.time && p.mode !== 'dead') lipPose(e.lip, (this.time - e.lipT0) / e.lipSecs, fig.pose, e.speakMood === 'angry' ? 1.2 : 1, this.loudNow(p));
            this.sweat(fig, adt, effort);
            fig.solve(); this.ragBlend(e, fig, adt); fig.draw();
        }
        // (round 23: forEach, not for..of with [p, e]: that made a two-element array for every person, every frame)
        live.forEach(this._sweep || (this._sweep = (e, p) => { if (!e.seen) { if (e.rag) { this.rags.give(e.rag); e.rag = null; } e.fig.free(); this.pedFigs.delete(p); } }));
    }

    // (round 20) How someone talks: the plain clip or one with the hands (poses.js TALKS), their own
    // and changing every turn or so
    talkClip(p, e) { return TALKS[Math.floor(e.habit * 7 + this.time / 7) % TALKS.length]; }

    // (round 20) The game's loud moments, noted for the townsfolk to look at (poses.js INTEREST): shots
    // and bangs (crimes.loud), crashes (onCrash), whatever scares people (peds.scare). Wrapped once,
    // as the animals do (world/animals/animals.js), after those exist.
    hookInterest(game) {
        if (!game.crimes || !game.onCrash) return;
        this.hooked = true;
        const self = this;
        if (game.crimes.loud) { const loud = game.crimes.loud.bind(game.crimes); game.crimes.loud = (pos, range, what, mine) => { if (pos) noteInterest(pos.x, (pos.y || 0) + 0.8, pos.z, Math.min(120, Math.max(40, (range || 60) * 0.8)), self.time); return loud(pos, range, what, mine); }; }
        const onCrash = game.onCrash.bind(game);
        game.onCrash = (car, impact, px, py, pz) => { if (impact > 5 && car && car.group) { const q = car.group.position; noteInterest(q.x, q.y + 0.7, q.z, Math.min(60, 18 + impact * 1.5), self.time); } return onCrash(car, impact, px, py, pz); };
        if (game.peds && game.peds.scare) { const scare = game.peds.scare.bind(game.peds); game.peds.scare = (pos, r) => { if (pos) noteInterest(pos.x, (pos.y || 0) + 0.8, pos.z, Math.min(90, (r || 20) * 2), self.time); return scare(pos, r); }; }
    }

    // What someone standing about does: talk to whoever is beside them, phone, look round.
    idleHabit(p, e, list) {
        const an = e.anim;
        if (this.time < e.lookAt) return;
        if (p.wave) { an.playUpperBody('wave'); return; }            // hailing a taxi
        if (p.scene) { e.partner = null; an.playUpperBody(p.cower ? null : p.scene.up); return; }      // (round 22: street life)
        // (round 10) a fighter keeps the guard up (the kick and the blow taken have arms of their own); a dancer's arms dance
        if (p.fighting && p.mode === 'idle') { an.playUpperBody(this.time < e.kickUntil || this.time < e.hitUntil ? null : 'guard'); return; }
        if (e.dancing) { an.playUpperBody(null); return; }
        if (e.mbody && an.name === e.mbody) { an.playUpperBody(null); if (e.partner) e.fig.yaw = Math.atan2(e.partner.x - p.x, e.partner.z - p.z); return; }      // (round 31: a captured whole-body clip has its own arms)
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
            an.playUpperBody(mine ? this.talkClip(p, e) : 'listen');
        } else if (!e.carry && MPACK.on && e.habit >= 0.65 && e.habit < 0.85 && MPACK.gesture.length) {
            // (round 31) the Content pack's captured gestures: a phone call, a drink, a wave, a new one every 20 s
            const g = mpackPick('gesture', hash(p.slot * 2.3 + Math.floor(this.time / 20)));
            an.playUpperBody(g, SAMPLED_LEN[g] || 4);
        } else an.playUpperBody(e.carry || (e.habit < 0.15 ? 'phoneTalk' : e.habit < 0.3 ? 'phone' : e.habit < 0.42 ? 'phoneText' : e.habit < 0.55 ? 'text' : e.habit < 0.65 ? 'listen' : null));      // (round 10: carrying, phoneTalk, phoneText)
    }

    // (round 10) What a townsperson's whole body does while standing about (poses.js): null for the
    // plain stand. A fighter's stance (with a kick or a blow taken: gesture / fightStrike); at night on
    // the nightlife streets (downtown, the beach) some dance; most others take an idle variant, a
    // different one every twenty seconds or so.
    idleBody(p, e, game) {
        e.dancing = false; e.mbody = null;
        if (p.fighting) return this.time < e.kickUntil ? 'kick' : this.time > e.hitAt && this.time < e.hitUntil ? 'hitReact' : 'fightStance';
        if (p.scene) return p.scene.body;                      // (round 22: someone in a scene of street life, streetlife.js)
        if (p.wave || p.mission) return null;
        const h = game.hour;
        // (round 31: with the Content pack, most dancers dance one of its captured dances, a new one every half minute)
        if (e.night && (h >= 21 || h < 4) && e.habit > 0.3 && e.habit < 0.75) {
            e.dancing = true;
            const kd = hash(p.slot * 1.9 + Math.floor((this.time + e.habit * 30) / 30));
            const md = MPACK.on && kd < 0.75 ? mpackPick('dance', kd / 0.75) : null;
            if (md) { e.mbody = md; return md; }
            return DANCES[p.slot % DANCES.length];
        }
        const k = hash(p.slot * 3.1 + Math.floor((this.time + e.habit * 20) / 20));
        // (round 31) with the Content pack: two people talking talk with their whole body half the time (a captured
        // conversation, a laugh, an argument), and a third of those standing alone stand as a captured person waits
        if (MPACK.on) {
            const k2 = hash(p.slot * 7.7 + Math.floor((this.time + e.habit * 20) / 20));
            const m = e.partner && k2 < 0.5 ? mpackPick('talk', k2 * 2) : !e.partner && k < 0.7 && k2 < 0.35 ? mpackPick('idle', k2 / 0.35) : null;
            if (m) { e.mbody = m; return m; }
        }
        return k < 0.7 ? IDLE_VARIANTS[Math.floor(k / 0.7 * IDLE_VARIANTS.length) % IDLE_VARIANTS.length] : null;
    }
    // (round 10) Decided once, when a townsperson's figure is made: shopping bags for some near a store
    // (stores.chainAt: within 60 m), a box for a few in the industrial and harbour streets; and whether
    // these are nightlife streets (for the dancing).
    carryFor(p, e) {
        const st = this.game.stores, h = hash(p.slot * 5.3 + 1.7), w = this.where(p.x, p.z);
        e.carry = h < 0.4 && st && st.chainAt && st.chainAt(p.x, p.z) ? 'carryBags' : (w === 'industry' || w === 'harbor') && h > 0.9 ? 'carryBox' : null;
        e.night = w === 'downtown' || w === 'beach';
        e.kickUntil = 0; e.hitAt = 0; e.hitUntil = 0; e.dancing = false;
    }

    // ------------------------------------------------------------------ people at the wheel
    updateDrivers(dt, game) {
        const drv = this.drivers;
        drv.forEach(unseen);
        // traffic drawn in full detail
        // (each driver keeps the objects it hands to seated(): nothing is made per frame)
        for (const a of game.traffic.agents) {
            if (a.lod !== 0) continue;
            const sl = game.traffic.inst.slot(a.kind, 0);
            const m = sl && sl.model;
            if (!m || !m.seats) continue;
            // (the same person each time the car comes back into full detail: the look is kept on the agent)
            const d = this.putDriver(a, a.kind === 'police' || a.kind === 'policesuv' || a.kind === 'policetahoe' ? (a.copLook || (a.copLook = copLook())) : (a.driverLook || (a.driverLook = pickLook('driver'))));
            d.M.compose(_v.set(a.x, a.y, a.z), _q.setFromAxisAngle(_yAx, a.yaw), _one);
            const info = d.info || (d.info = { seat: null, steer: null, roof: 0, model: null });
            if (info.model !== m) { info.model = m; info.seat = m.seats[0]; info.steer = m.steer; info.roof = m.shape.top(m.xMid - m.seats[0].z); }
            const px = d.proxy || (d.proxy = { steerAngle: 0, agent: null, forwardSpeed() { return this.agent.v; }, controls: { brake: 0, throttle: 0.2 } });
            px.agent = a; px.steerAngle = a.state === 'turn' ? a.steer : 0; px.controls.brake = a.brake;
            // (round 16: animation LOD; the figure rides on d.M, brought up to date above, between its turns)
            const adt = d.fig.parent === d.M ? animLod.step(d, a.x, a.z, dt, REACH.cars) : dt;
            if (adt < 0) { d.fig.drawKept(); continue; }
            this.seated(d.fig, d.anim, px, d.M, info, adt, false);
            if (a.honking) d.anim.playUpperBody('angry', 0.8);
            d.fig.solve(); d.fig.draw();
        }
        // physics cars that still have someone in them
        for (const v of game.vehicles) {
            // (the car of a running sequence keeps its driver in the seat until he is taken out of it)
            if (v.type !== 'car' || v === game.vehicle || (this.seq.car === v && !v.hasDriver)) continue;
            // (a patrol car whose officers are out on foot, or gone, or whose driver is being walked out, is empty)
            let unit = null;
            for (const u of game.police.units) if (u.car === v) { unit = u; break; }
            const cop = !!unit;
            if (unit ? (unit.hold || unit.empty || v.hasDriver === false) : !v.hasDriver) continue;
            if (v.group.position.distanceToSquared(game.camera.position) > 60 * 60) continue;
            const info = this.seatOf(v);
            if (!info) continue;
            const d = this.putDriver(v, cop ? (v.copLook || (v.copLook = copLook())) : v.driverLook);
            bodyMatrix(v, d.M);
            const vp = v.group.position, adt = d.fig.parent === d.M ? animLod.step(d, vp.x, vp.z, dt, REACH.cars) : dt;      // (round 16)
            if (adt < 0) { d.fig.drawKept(); continue; }
            this.seated(d.fig, d.anim, v, d.M, info, adt, false);
            d.fig.solve(); d.fig.draw();
        }
        drv.forEach((d, k) => { if (!d.seen) { d.fig.free(); drv.delete(k); } });
    }

    putDriver(key, look) {
        let d = this.drivers.get(key);
        if (!d) { const fig = this.pool.make(look || pickLook('driver')); fig.look.height = Math.min(fig.look.height, 0.98);
            // (block figures fill the colours a look leaves out at random: the kept look takes them, so the car brings the same person back)
            if (look && !this.pool.humans) Object.assign(look, fig.look);
            d = { fig, anim: new Animator(fig), M: new THREE.Matrix4() }; this.drivers.set(key, d); }
        d.seen = true;
        return d;
    }

    // Take the driver's figure out of a car (for the sequence that drags him out).
    takeDriver(car) {
        const d = this.drivers.get(car);
        car.hasDriver = false;
        if (d) { this.drivers.delete(car); const a = { fig: d.fig, anim: d.anim, update: null }; this.actors.add(a); return a; }
        const a = this.actor(car.driverLook || pickLook('driver'));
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
        // he hits the road as a falling body, thrown away from the car
        fig.parent = null;
        _v.copy(fig.pos).sub(car.group.position).setY(0).normalize();
        fig.solve();
        this.ragStart(a, fig, _v.x * 2.2, 0.6, _v.z * 2.2);
        a.update = (dt) => {
            t += dt;
            fig.parent = null;
            if (t < 1.3 && a.rag) return;
            if (a.rag) { this.ragEnd(a, fig); a.anim.name = 'down'; }
            if (t < 1.3) a.anim.play('down', { k: 1, side: 0.4 }, 0.1);
            else if (t < 2.3) a.anim.play('getUp', { u: t - 1.3 }, 0.15);
            else if (cross && t < 3.8) {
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
                const fig = this.pool.make(this.lookAt(b.x, b.z));
                s = { fig, anim: new Animator(fig), habit: hash(b.x + b.z * 1.7) };
                const off = (s.habit - 0.5) * 0.9;
                fig.pos.set(b.x + Math.cos(b.rot) * off + Math.sin(b.rot) * -0.04, b.y + 0.47, b.z - Math.sin(b.rot) * off + Math.cos(b.rot) * -0.04);
                fig.yaw = b.rot;
                s.seat = fig.pos.clone();      // (round 10: where the figure sits; benchLife stands it in front)
                this.sitters.set(b, s);
            }
            // (round 16: animation LOD)
            const adt = s.anim.t > 0 ? animLod.step(s, b.x, b.z, dt, REACH.people) : dt;
            if (adt < 0) { s.fig.drawKept(); continue; }
            if (s.habit < 0.6) {
                s.anim.play('sit', s.sitArg || (s.sitArg = { recline: 0.14, knee: 1.45, spread: 0.1 }));
                // (round 31: with the Content pack, some fidget as captured people do on a stool: chin in hand, a hand on a knee)
                const sf = MPACK.on && s.habit >= 0.35 && s.habit < 0.5 ? mpackPick('seated', hash(s.habit * 13.1 + Math.floor(this.time / 25))) : null;
                s.anim.playUpperBody(sf || (s.habit < 0.15 ? 'phoneText' : s.habit < 0.35 ? 'text' : 'phone'));      // (round 10: phoneText for some)
            } else this.benchLife(s, b, adt);
            s.anim.update(adt);
            this.sweat(s.fig, adt, 0);
            s.fig.detail = d2 < 40 * 40 ? 1 : 0;
            s.fig.solve(); s.fig.draw();
        }
    }
}

// (round 10) A sitter with nothing in the hands (People.updateSitters): sits a while (benchSit), gets up
// (benchStandUp), stands in front of the bench for one stretch (idleStretch, eight seconds), sits down
// again (benchSitDown). The bench clips are posed from the seat; standing, the figure is put on the
// ground in front of it, and each change is cut, not faded, since the clips meet exactly there.
People.prototype.benchLife = function (s, b, dt) {
    const an = s.anim, fig = s.fig;
    // (a sit lasts whole loops of benchSit, ten seconds, so it ends on the pose benchStandUp begins from)
    if (!s.st) { s.st = 'sit'; s.t = 0; s.sitFor = 10 * (1 + Math.floor(s.habit * 4)); }
    s.t += dt;
    const next = s.st === 'sit' ? (s.t >= s.sitFor ? 'up' : null) : s.st === 'up' ? (s.t > 1.0 ? 'stand' : null) : s.st === 'stand' ? (s.t > 8 ? 'down' : null) : s.t > 1.15 ? 'sit' : null;
    if (next) { s.st = next; s.t = 0; if (next === 'sit') s.sitFor = 50; }
    const up = s.st === 'stand';
    fig.pos.copy(s.seat);
    if (up) { fig.pos.x += Math.sin(b.rot) * 0.25; fig.pos.z += Math.cos(b.rot) * 0.25; fig.pos.y = s.seat.y - 0.47; }
    an.play(s.st === 'up' ? 'benchStandUp' : s.st === 'down' ? 'benchSitDown' : up ? 'idleStretch' : 'benchSit', NOARG, 0);
    an.playUpperBody(null);
};

// Hook the people into a game (called once the game's systems exist).
export function installPeople(game) {
    const people = new People(game);
    game.people = people;
    game.systems.push(people);
    installCarFx(game);
    return people;
}

void _v2; void _v3; void P;
