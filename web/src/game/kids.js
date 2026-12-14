// Children (round 29). They walk the streets, parks, beaches and school roads by day, always beside an adult of the
// crowd (their parent or minder): holding the adult's hand when small, beside them when older, at the pace of the
// smallest, and they go home in the evening (none late at night).
//
// SAFETY, by construction (the business rules of docs/reports/REPORT-sbs-r29-children.md):
//   - A child is NOT one of the townsfolk (game.peds.list). Every system that hurts, kills, knocks down, ragdolls, aims
//     at, robs, recruits, carjacks, films, questions or gives a mission to a person finds people in that list (or in the
//     figures people.js keeps for it): a child is in none of them. A child has no health, no ragdoll and no "down" or
//     "dead" state at all: there is nothing in this file that could hurt one.
//   - Cars cannot run a child over. Every frame, every moving vehicle near a child is looked at: a child in its way steps
//     quickly aside (a dodge), and a child that a car's body would touch is put outside the body at once, unhurt (a push).
//     The traffic brakes for children (ai/traffic.js probe), the player's car and every other car included. The player on
//     foot moves them gently aside.
//   - Danger (shots, blasts, crashes, a fight): a child leaves with their adult, at a calm trot (the adult does not run
//     flat out while minding children: ai/peds.js flee). If the adult is caught up in anything (hurt, robbed, in a mission,
//     a fight, a crime, a scene), the children let go and walk calmly away from it, and are gone when out of sight.
//
// game.kids.list: the children now about (their x, y, z, yaw, band, guardian); game.kids.counts: what has happened.
// The figures are drawn by game/people.js (draw(), inside its frame of the figure pool).

import * as THREE from 'three';
import { Animator } from './poses.js';
import { KID_BANDS, kidLook, rosterEntry } from './humanroster.js';
import { animLod, REACH } from '../core/animlod.js';
import { MINI } from '../core/edition.js';

// how many children at most, by quality (Mini: one family)
const KIDS_MAX = { verylow: 3, low: 6, medium: 10, high: 14, ultra: 18 };
// who can be minding children: an adult of these kinds of person (not anyone at work in a uniform, nor a teen)
const MINDERS = { parent: 3, tourist: 2, street: 1.5, pensioner: 1.2, elder: 1, beach: 1.5, office: 0.6, commuter: 0.6, shop: 0.4, jogger: 0, gym: 0.4 };
// how likely children are in each kind of place, by day
const PLACE_K = { beach: 1, hills: 0.95, old: 0.8, forest: 0.35, downtown: 0.45, airfield: 0.3, harbor: 0.12, industry: 0, '': 0.65 };
// the places children gather near (world.content.places: name -> reach in metres and pull)
const NEAR = { school: [260, 1.8], park: [220, 1.5], mall: [200, 1.3], store: [120, 1.2], kl_park: [220, 1.5] };
// someone hurt, or someone a mission, a crime, a fight, a scene or a job is about: the children let go of them
const caught = (p) => p.gone || p.mode === 'down' || p.mode === 'dead' || p.mode === 'stagger' || p.limp || p.mission || p.keeper || p.keeperOfJob || p.witness || p.fighting || p.gunman || p.mugged || p.picked
    || p.cowed || p.fair || p.told || p.finder || p.scene || p.stun || p.stunned || p.hitBy || p.death;
// and not chosen to mind children in the first place: anyone busy with anything (a phone call, filming, a dog, in the water)
const busy = (p) => caught(p) || p.calling || p.streamer || p.filming || p.dog || p.wading;
const _l = new THREE.Vector3(), _pole = new THREE.Vector3();
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const angTo = (a, b, k) => { let d = b - a; d -= Math.round(d / 6.2832) * 6.2832; return a + d * k; };

export class Kids {
    constructor(game) {
        this.game = game;
        this.list = [];
        this.groups = [];
        this.spawnT = 2; this.want = 0; this.wantT = 0; this.tx = 0; this.tz = 0;
        this.setQuality(game.quality ? game.quality.name : 'high');
        this.counts = { spawned: 0, groups: 0, dodges: 0, pushes: 0, playerNudges: 0, letGo: 0, removed: 0, braked: 0 };
        this.perfName = 'children';
    }
    setQuality(name) { this.max = MINI ? 3 : KIDS_MAX[name] ?? 10; }

    // how many children there should be about now: the hour, the weather, the place
    target() {
        const g = this.game, h = g.hour ?? 12;
        const day = h >= 7.5 && h < 19 ? 1 : h >= 6.5 && h < 7.5 ? (h - 6.5) : h >= 19 && h < 21 ? 0.4 * (21 - h) / 2 : 0;
        if (day <= 0) return 0;
        const w = g.world && g.world.weather, rain = w ? w.rain || 0 : 0;
        const P = g.playerPos(), where = g.people && g.people.where ? g.people.where(P.x, P.z) : '';
        let k = PLACE_K[where] ?? 0.6;
        k = Math.min(1.4, k * this.pull(P.x, P.z));
        // (a small allowance, Mini's family, is not rounded away: one child where there would be more than a third of one)
        const v = this.max * day * k * (1 - rain * 0.7) * (g.eff && g.eff.people !== undefined ? Math.min(1, g.eff.people) : 1);
        return v >= 0.35 ? Math.max(1, Math.round(v)) : 0;
    }
    // a school or a park near: more children (and the younger ones)
    pull(x, z) {
        const places = this.game.world && this.game.world.content && this.game.world.content.places;
        let k = 1;
        if (places) for (const q of places) { const n = NEAR[q.name]; if (!n) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < n[0]) k = Math.max(k, 1 + (n[1] - 1) * (1 - d / n[0])); }
        return k;
    }
    schoolNear(x, z) {
        const places = this.game.world && this.game.world.content && this.game.world.content.places;
        if (places) for (const q of places) if (q.name === 'school' && Math.hypot(q.x - x, q.z - z) < NEAR.school[0]) return true;
        return false;
    }

    // ------------------------------------------------------------------ who is minding whom
    // An adult of the crowd who could be minding children: walking, not busy, out of sight or some way off (nobody
    // appears from thin air in front of the camera), in a place where children are.
    findMinder(game) {
        const peds = game.peds;
        if (!peds) return null;
        const P = game.playerPos(), cam = game.camera.position;
        game.camera.getWorldDirection(_l);
        let best = null, bs = 0;
        for (const p of peds.list) {
            if (p.kids || p.mode !== 'walk' || busy(p)) continue;
            const d2 = (p.x - P.x) ** 2 + (p.z - P.z) ** 2;
            if (d2 < 22 * 22 || d2 > 120 * 120) continue;
            const cx = p.x - cam.x, cz = p.z - cam.z, cd = Math.hypot(cx, cz) || 1, inView = (cx * _l.x + cz * _l.z) / cd > 0.35;
            if (inView && cd < 55) continue;
            const e = p.look && p.look.id ? rosterEntry(p.look.id) : null;
            const w = e ? MINDERS[e.job] ?? 0 : 1;
            if (w <= 0) continue;
            const where = game.people && game.people.where ? game.people.where(p.x, p.z) : '';
            const s = w * (PLACE_K[where] ?? 0.6) * this.pull(p.x, p.z) * (0.5 + Math.random());
            if (s > bs) { bs = s; best = p; }
        }
        return best;
    }
    // one, two or three children with an adult: the bands by the place and the hour (school times near a school: school ages)
    // (opts, for the tests and the pictures: { n, bands: [band of each] })
    spawnGroup(game, p, opts = null) {
        const n = Math.min(this.max - this.list.length, opts && opts.n ? opts.n : Math.random() < 0.55 ? 1 : Math.random() < 0.75 ? 2 : 3);
        if (n <= 0) return null;
        const h = game.hour ?? 12, school = this.schoolNear(p.x, p.z) && ((h > 7.5 && h < 9) || (h > 14.5 && h < 16.5));
        const g = { minder: p, kids: [], speed: 1.3, leaving: false, t: 0, holdSide: Math.random() < 0.5 ? 1 : -1, heldBy: null, heldNow: false };
        for (let i = 0; i < n; i++) {
            const r = Math.random(), band = opts && opts.bands ? opts.bands[i % opts.bands.length] : school ? (r < 0.5 ? 0 : 1) : r < 0.4 ? 0 : r < 0.75 ? 1 : 2;
            const B = KID_BANDS[band];
            // places at the adult's side: the first holds the near hand (when small), the others walk beside or just behind
            const side = i === 0 ? g.holdSide : i === 1 ? -g.holdSide : g.holdSide;
            const k = {
                g, band, look: kidLook(band), x: p.x, y: p.y, z: p.z, yaw: p.yaw, vx: 0, vz: 0, cur: 0, speed: B.speed,
                side, ox: side * (i === 2 ? 0.75 : band === 0 && i === 0 ? 0.52 : 0.72), oz: i === 2 ? -0.75 : i === 1 ? -0.15 : 0,
                hold: B.hold && i === 0, mode: 'follow', dodgeT: 0, dx: 0, dz: 0, leaveT: 0, fig: null, anim: null, seen: false, lodI: undefined, eyes: new THREE.Vector3(), habit: Math.random(),
            };
            this.place(k, p, 1);
            g.kids.push(k); this.list.push(k);
            g.speed = Math.min(g.speed, B.speed);
            this.counts.spawned++;
        }
        p.kids = g;
        // the adult keeps to the children's pace
        p.speed = Math.min(p.speed, g.speed);
        this.groups.push(g);
        this.counts.groups++;
        return g;
    }
    // where a child should be beside the adult, in this.tx, this.tz (now: there at once)
    place(k, p, now) {
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), lx = Math.cos(p.yaw), lz = -Math.sin(p.yaw);
        this.tx = p.x + lx * k.ox + fx * k.oz; this.tz = p.z + lz * k.ox + fz * k.oz;
        if (now) { k.x = this.tx; k.z = this.tz; k.y = p.y; k.yaw = p.yaw; }
    }
    // the adult can no longer mind them: the children let go and walk calmly away from wherever that is
    letGo(g, fx, fz) {
        if (g.leaving) return;
        g.leaving = true;
        const p = g.minder;
        if (p && p.kids === g) p.kids = undefined;
        this.releaseHands(g);
        for (const k of g.kids) {
            k.mode = 'leave'; k.leaveT = 0;
            let dx = k.x - (fx ?? (p ? p.x : k.x)), dz = k.z - (fz ?? (p ? p.z : k.z));
            const l = Math.hypot(dx, dz);
            if (l < 0.1) { dx = Math.sin(k.yaw); dz = Math.cos(k.yaw); } else { dx /= l; dz /= l; }
            k.dx = dx; k.dz = dz;
        }
        this.counts.letGo++;
    }
    releaseHands(g) {
        const people = this.game.people, p = g.minder;
        const e = people && p ? people.pedFigs.get(p) : null;
        if (e && g.heldBy) { e.fig.setIK(g.heldBy, null); g.heldBy = null; }
    }
    removeAt(i) {
        const k = this.list[i];
        if (k.fig) { k.fig.free(); k.fig = null; }
        this.list.splice(i, 1);
        const g = k.g, j = g.kids.indexOf(k);
        if (j >= 0) g.kids.splice(j, 1);
        if (!g.kids.length) { this.releaseHands(g); if (g.minder && g.minder.kids === g) g.minder.kids = undefined; const gi = this.groups.indexOf(g); if (gi >= 0) this.groups.splice(gi, 1); }
        this.counts.removed++;
    }

    // ------------------------------------------------------------------ every frame
    update(dt, game) {
        if (!game.peds || dt <= 0) return;
        dt = Math.min(dt, 0.1);
        // (how many are wanted is looked at twice a second: the hour, the weather and the place change slowly)
        this.wantT -= dt;
        if (!(this.wantT > 0)) { this.wantT = 0.5; this.want = this.target(); }
        const want = this.want, P = game.playerPos(), cam = game.camera.position;
        game.camera.getWorldDirection(_l);
        // new children with an adult, now and then
        this.spawnT -= dt;
        if (this.spawnT <= 0) {
            this.spawnT = 0.7 + Math.random() * 0.8;
            if (this.list.length < want) { const p = this.findMinder(game); if (p) this.spawnGroup(game, p); }
        }
        // the groups: the adult still there and free to mind them?
        for (const g of this.groups) {
            const p = g.minder;
            g.t += dt;
            if (g.leaving) continue;
            if (!p || caught(p)) { this.letGo(g, p ? p.fx || p.x : undefined, p ? p.fz || p.z : undefined); continue; }
            // fewer children wanted (night falling, the rain, a place without children): they go home with the adult when out of sight
        }
        const surplus = this.list.length - want;
        // the children
        for (let i = this.list.length - 1; i >= 0; i--) {
            const k = this.list[i], g = k.g, p = g.minder;
            const cx = k.x - cam.x, cz = k.z - cam.z, cd2 = cx * cx + cz * cz, cd = Math.sqrt(cd2);
            const seenNow = cd < 12 || (cd < 150 && (cx * _l.x + cz * _l.z) > 0.2 * cd);      // (in front of the camera and near enough to be made out)
            const pd2 = (k.x - P.x) ** 2 + (k.z - P.z) ** 2;
            // gone: far away, the adult gone (out of the crowd), or walking off and out of sight, or too many about and unseen
            if (pd2 > 180 * 180 || (k.mode === 'leave' && (!seenNow || cd > 60) && k.leaveT > 1.5) || (k.mode === 'leave' && k.leaveT > 40) || (surplus > 0 && ((!seenNow && cd > 40) || cd > 70) && i < surplus)) { this.removeAt(i); continue; }
            if (p && p.gone && !g.leaving) { if (!seenNow || cd > 50) { this.removeAt(i); continue; } this.letGo(g); }
            let tx = k.x, tz = k.z, sp = 0;
            const x0 = k.x, z0 = k.z;
            if (k.mode === 'follow') {
                this.place(k, p, 0);
                tx = this.tx; tz = this.tz;
                // the pace: the adult's, and a little more to catch up
                const ps = Math.hypot(p.vx || 0, p.vz || 0), adult = p.mode === 'flee' ? Math.max(ps, 2.6) : p.mode === 'walk' || p.mode === 'return' ? Math.max(p.cur || 0, 0.6) : (p.cur || 0);
                const dx = tx - k.x, dz = tz - k.z, d = Math.hypot(dx, dz);
                sp = Math.min(p.mode === 'flee' ? 3.4 : 2.6, adult + d * 2.2);
                if (d < 0.04) sp = 0;
                else if (d > 6) { k.x = tx; k.z = tz; k.y = p.y; }      // (left behind by a jump of the adult: beside them again)
                const step = Math.min(d, sp * dt);
                if (d > 1e-4) { k.x += dx / d * step; k.z += dz / d * step; }
                // facing: the way they go, or the way the adult faces when standing
                k.yaw = k.cur > 0.3 ? angTo(k.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6)) : angTo(k.yaw, p.yaw, Math.min(1, dt * 3));
                if (k.cur > 0.3 && Math.abs(angTo(0, p.yaw - k.yaw, 1)) < 0.8) k.yaw = angTo(k.yaw, p.yaw, Math.min(1, dt * 3));
            } else if (k.mode === 'leave') {
                k.leaveT += dt;
                sp = 1.45;
                k.x += k.dx * sp * dt; k.z += k.dz * sp * dt;
                k.yaw = angTo(k.yaw, Math.atan2(k.dx, k.dz), Math.min(1, dt * 5));
            }
            // a quick step aside from a car (a dodge), over whatever else
            if (k.dodgeT > 0) { k.dodgeT -= dt; k.x += k.vx * dt; k.z += k.vz * dt; k.vx *= Math.max(0, 1 - dt * 2); k.vz *= Math.max(0, 1 - dt * 2); }
            this.safety(k, game);
            // (beside the adult they go where the adult goes, as the townsfolk walking the pavement do; stepping aside or
            // walking off on their own, the walls hold them)
            if ((k.mode !== 'follow' || k.dodgeT > 0) && game.peds.collide) game.peds.collide(k);
            k.y = game.world.groundAt(k.x, k.z, k.y + 1);
            // the speed the legs take: how far the child really went (smoothed; a push out of a car's way is not a step)
            const moved = Math.hypot(k.x - x0, k.z - z0) / dt;
            k.cur += (Math.min(moved, 4.5) - k.cur) * Math.min(1, dt * 10);
            if (k.cur < 0.08) k.cur = 0;
        }
    }

    // Cars and the player can never run a child over: a dodge for what is coming, a push out of any car body, unhurt.
    safety(k, game) {
        const vs = game.vehicles;
        for (let j = 0; j < vs.length; j++) {
            const v = vs[j], gp = v.pos || v.group.position;
            const dx = k.x - gp.x, dz = k.z - gp.z;
            if (dx * dx + dz * dz > 900 || Math.abs((k.y || 0) - gp.y) > 3) continue;
            const yaw = typeof v.yaw === 'number' ? v.yaw : v.group.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
            const hl = (v.hl || 2.3) + 0.35, hw = (v.hw || 1) + 0.35;
            const along = dx * fx + dz * fz, across = dx * fz - dz * fx;      // (across: + to the car's left)
            const vx = v.vel ? v.vel.x : fx * (v.speed || 0), vz = v.vel ? v.vel.z : fz * (v.speed || 0), s = Math.hypot(vx, vz);
            // coming: in the car's way within about a second and a half
            if (s > 0.8) {
                const ux = vx / s, uz = vz / s, ah = dx * ux + dz * uz, lat = dx * uz - dz * ux;
                if (ah > -hl && ah < hl + s * 1.5 + 1 && Math.abs(lat) < hw + 1.1) {
                    if (k.dodgeT <= 0.2) {
                        let side = lat >= 0 ? 1 : -1;
                        const ds = Math.max(3.2, Math.min(5.5, s * 0.6));
                        k.vx = uz * side * ds; k.vz = -ux * side * ds;
                        k.dodgeT = 0.7; this.counts.dodges++;
                    }
                }
            }
            // touching: out of the body at once, to the nearer side, unhurt
            if (Math.abs(along) < hl && Math.abs(across) < hw) {
                const out = across >= 0 ? hw + 0.05 : -(hw + 0.05);
                const push = out - across;
                k.x += fz * push; k.z += -fx * push;
                if (k.dodgeT <= 0) { k.vx = fz * Math.sign(out) * 2.5; k.vz = -fx * Math.sign(out) * 2.5; k.dodgeT = 0.5; }
                this.counts.pushes++;
            }
        }
        // the traffic not woken into physics: its cars as boxes too
        const tr = game.traffic;
        if (tr && tr.agents) for (const a of tr.agents) {
            const dx = k.x - a.x, dz = k.z - a.z;
            if (dx * dx + dz * dz > 100 || Math.abs((k.y || 0) - (a.y || 0)) > 3) continue;
            const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), hl = (a.len || 4.6) / 2 + 0.35, hw = 1.3;
            const along = dx * fx + dz * fz, across = dx * fz - dz * fx;
            if (Math.abs(along) < hl && Math.abs(across) < hw) { const out = across >= 0 ? hw + 0.05 : -(hw + 0.05), push = out - across; k.x += fz * push; k.z += -fx * push; this.counts.pushes++; }
        }
        // the player on foot: the child steps out of the way
        if (game.mode === 'foot' && game.player) {
            const pp = game.player.pos, dx = k.x - pp.x, dz = k.z - pp.z, d = Math.hypot(dx, dz);
            if (d < 0.62 && Math.abs((k.y || 0) - pp.y) < 2) { const m = (0.62 - d) / (d || 1); k.x += (d ? dx : 1) * m; k.z += (d ? dz : 0) * m; this.counts.playerNudges++; }
        }
    }

    // ------------------------------------------------------------------ drawing (inside people.js's frame of the pool)
    draw(dt, game, people) {
        const pool = people.pool, cam = game.camera.position;
        game.camera.getWorldDirection(_l);
        for (const g of this.groups) g.heldNow = false;
        for (const k of this.list) {
            if (!k.fig) { k.fig = pool.make(k.look); k.fig.seed = k.habit; k.anim = new Animator(k.fig); }
            const fig = k.fig, an = k.anim;
            const dx = k.x - cam.x, dz = k.z - cam.z, d2 = dx * dx + dz * dz;
            if (d2 > 64 && dx * _l.x + dz * _l.z < -0.25 * Math.sqrt(d2)) { fig.visible = false; continue; }
            fig.visible = true;
            fig.detail = d2 < 45 * 45 ? 1 : 0;
            fig.pos.set(k.x, k.y, k.z); fig.yaw = k.yaw;
            const adt = animLod.step(k, k.x, k.z, dt, REACH.people);
            if (adt < 0) { fig.drawKept(); continue; }
            const g = k.g, p = g.minder, pe = p && !g.leaving ? people.pedFigs.get(p) : null;
            if (k.cur > 0.15) an.move(k.cur, adt);
            else an.move(0, adt);
            // a small one holds the adult's hand: both hands to one point between them (the adult's arm follows next frame)
            let held = false;
            if (k.hold && pe && pe.fig.visible && !g.leaving && p.mode !== 'flee' && k.dodgeT <= 0 && d2 < 60 * 60) {
                const hand = k.side > 0 ? 'handR' : 'handL', mine = k.side > 0 ? 'handL' : 'handR';
                const af = pe.fig, sh = k.side > 0 ? af.f.uaR.p : af.f.uaL.p, ks = k.side > 0 ? fig.f.uaL.p : fig.f.uaR.p;
                if (sh.lengthSq() > 0 && ks.lengthSq() > 0 && Math.hypot(sh.x - ks.x, sh.z - ks.z) < 1.1) {
                    // the meeting point: between the two, a little below the child's hip-high reach
                    const kidArm = (fig.dims.arm[1].upper + fig.dims.arm[1].fore) * 0.92;
                    _pole.set(0, -1, 0);
                    const tgt = k.meet || (k.meet = new THREE.Vector3());
                    tgt.set(sh.x * 0.42 + ks.x * 0.58, Math.min(ks.y - kidArm * 0.86, sh.y - 0.55), sh.z * 0.42 + ks.z * 0.58);
                    fig.setIK(mine, tgt, 1, _pole);
                    af.setIK(hand, tgt, 0.9, _pole);
                    g.heldBy = hand; g.heldNow = true; held = true;
                }
            }
            if (!held && (fig.ik.handL || fig.ik.handR)) { fig.setIK('handL', null); fig.setIK('handR', null); }
            // eyes: on the adult now and then, on the player when close, else about
            if (d2 < 30 * 30) {
                const pp = game.playerPos(), pd = (k.x - pp.x) ** 2 + (k.z - pp.z) ** 2;
                if (pd < 9 && pd > 0.3) an.lookAt(k.eyes.set(pp.x, pp.y + 1.55, pp.z), 0.8);
                else if (p && !g.leaving && Math.sin(people.time * 0.4 + k.habit * 9) > 0.55) an.lookAt(k.eyes.set(p.x, p.y + 1.6, p.z), 0.9);
                else an.lookAt(null);
                an.playFace(k.mode === 'follow' && Math.sin(people.time * 0.3 + k.habit * 5) > 0.2 ? 'smile' : null);
            }
            an.update(adt);
            fig.solve(); fig.draw();
        }
        // a hand let go this frame (the child out of sight, dodging, running): the adult's arm is their own again
        for (const g of this.groups) if (g.heldBy && !g.heldNow) this.releaseHands(g);
    }
}

export function installKids(game) {
    const kids = new Kids(game);
    game.kids = kids;
    game.systems.push(kids);
    const aq = game.applyQuality;
    if (aq) game.applyQuality = (...a) => { const r = aq.apply(game, a); kids.setQuality(game.quality.name); return r; };
    return kids;
}
void c01;
