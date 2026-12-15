// Round 31 (sbs-r31-optimize): the glitch watchdog. While the game plays it looks, four times a second, for the
// situations where a player is stuck with no way out, fixes them gently, and writes what it did in a log:
//
//   what                          how it is seen                                             the fix
//   1  in furniture or a wall     on foot, inside a solid thing (pushed out by more than      moved to the nearest free spot
//                                 STUCK_DEPTH) for EMBED_S, or wanting to walk for TRAP_S     (rings round the player, the
//                                 and boxed in: every one of 8 directions 0.6 m away is       closest spot that is clear, on
//                                 inside something too (walking into a wall is not stuck)    ground near the same height)
//   2  stuck in a door animation  the getting-in/out sequence (carseq.js) on one step for     that step is skipped; still on
//                                 SEQ_STEP_S, or running for SEQ_ALL_S                       after SEQ_ALL_S: called off
//   3  fallen under the map       on foot or in a car, more than UNDER_M under the land      put back on the ground there, or
//                                 there, or a position that is not a number                  on the nearest road
//   4  car on its roof or side    the car's up direction under FLIP_UP, slower than 1.5 m/s,  set back on its wheels where it is
//                                 for FLIP_S                                                 (or the nearest free spot)
//   5  car wedged                 the player's car, throttle and reverse both tried within    lifted out to the nearest free spot
//                                 WEDGE_S and it moved under 1 m, or its middle inside a     with the same heading
//                                 solid thing (pushing into a wall in one gear is not stuck)
//   6  controls do nothing        on foot, "hands busy" (player.still) with nothing busy, or  the flag let go, the action
//                                 a shop's action on one step, for STILL_S; no speed;         called off; stood up
//                                 seated and a step or key held SIT_S without getting up
//                                 (a seated player is inside the furniture by design: 1 does not apply then)
//                                 the pause state with no
//                                 pause screen, or a window state with no window, for         back to play
//                                 MENU_S
//   7  traffic cars in each other two traffic cars closer than 1.6 m, both standing, for    one backs away; out of sight
//                                 TRAFFIC_S                                                  after 3 tries: taken away
//   8  a mission with no way      the step's place could not be found for MISSION_S (no      the mission ends as failed: its
//      forward                    marker, no route, nothing to do)                           screen offers Retry or Quit
//
// Everything it does goes in watchdog.log (time, what, where) and in the performance report's notes; a short message
// tells the player ("Freed: you were stuck in a table"). Settings, Gameplay: "Glitch watchdog" (on by default) turns
// the automatic fixes off; the pause menu's "Get unstuck" button does the same fixes at once on demand (and, when
// nothing looks stuck, moves the player to the nearest free spot or the car to the nearest road).
//
// Cost: one look every CHECK seconds (a query of the collision grid round the player and up to 9 small tests), and a
// look at the traffic every TRAFFIC_EVERY seconds. Nothing is allocated in a look that finds nothing.
//
// The part with no browser (freeSpot, embedDepth, boxedIn) is tested in node: web/test/watchdog.test.mjs; the whole of
// it in the game by web/test/r31watchdog.mjs, which makes each situation on purpose.

import { circleVs } from '../world/collision.js';
import { WatchSet, WATCH } from '../core/watch.js';
import { makeDogs } from './dogs.js';

export const WD = {
    CHECK: 0.25, STUCK_DEPTH: 0.12, EMBED_S: 1.0, TRAP_S: 3, PROBE: 0.6,
    SEQ_STEP_S: 6, SEQ_ALL_S: 16, UNDER_M: 3,
    FLIP_UP: 0.35, FLIP_S: 2.5, WEDGE_S: 3.5, STILL_S: 12, SIT_S: 2.5, MENU_S: 3,
    TRAFFIC_EVERY: 1, TRAFFIC_S: 6, MISSION_S: 60, LOG: 60,
};

const _hit = { nx: 0, nz: 0, depth: 0 };
const DIRS = 8;
const COS = new Float32Array(DIRS), SIN = new Float32Array(DIRS);
for (let i = 0; i < DIRS; i++) { COS[i] = Math.cos(i * Math.PI * 2 / DIRS); SIN[i] = Math.sin(i * Math.PI * 2 / DIRS); }

// How deep a body of radius r standing at (x, y, z) is inside the solid things of the collision grid (the deepest one),
// with the same height rule as the player's own collision (player.js: from 0.45 m to 1.8 m above the feet). `what` gets
// the deepest collider.
export function embedDepth(cols, x, y, z, r, what = null, h0 = 0.45, h1 = 1.8) {
    const list = cols.query(x, z, r + 2);
    let best = 0;
    for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.y1 < y + h0 || c.y0 > y + h1) continue;
        if (circleVs(c, x, z, r, _hit) && _hit.depth > best) { best = _hit.depth; if (what) what.c = c; }
    }
    return best;
}

// Boxed in: every one of 8 directions PROBE metres away is inside something as well (a wall in front is not that).
export function boxedIn(cols, x, y, z, r, probe = WD.PROBE) {
    for (let i = 0; i < DIRS; i++) if (embedDepth(cols, x + COS[i] * probe, y, z + SIN[i] * probe, r) < 0.02) return false;
    return true;
}

// The nearest free spot to (x, z): rings of growing radius (step `step`, up to maxR), 12 to 32 points a ring; a spot is
// free when nothing solid overlaps a circle of radius r there, its ground is within maxRise of y (no roof tops, no
// pits) and it is not under water. groundAt(x, z, fromY) and waterAt(x, z) are the world's. Returns { x, y, z, d } or null.
export function freeSpot(cols, groundAt, waterAt, x, y, z, r, opts = {}) {
    const step = opts.step || 0.4, maxR = opts.maxR || 8, maxRise = opts.maxRise ?? 1.3, minR = opts.minR || 0;
    const ok = (px, pz) => {
        const gy = groundAt(px, pz, y + 1.2);
        if (!(Math.abs(gy - y) <= maxRise)) return null;
        if (waterAt && waterAt(px, pz) > gy + 0.6) return null;
        if (embedDepth(cols, px, gy, pz, r) > 0.01) return null;
        return gy;
    };
    if (minR <= 0) { const gy = ok(x, z); if (gy !== null) return { x, y: gy, z, d: 0 }; }
    for (let R = Math.max(step, minR); R <= maxR + 1e-6; R += step) {
        const n = Math.min(32, Math.max(12, Math.round(R * 6)));
        let best = null;
        for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R;
            const gy = ok(px, pz);
            // (on a ring, the spot closest in height wins: the same floor, not the stairs)
            if (gy !== null && (!best || Math.abs(gy - y) < Math.abs(best.y - y))) best = { x: px, y: gy, z: pz, d: R };
        }
        if (best) return best;
    }
    return null;
}

// What a collider is, in a word, for the message and the log.
export function thingName(c) {
    if (!c) return 'something';
    if (c.furniture) return typeof c.furniture === 'string' ? c.furniture : 'furniture';
    if (c.parked) return 'a parked car';
    if (c.tree) return 'a tree';
    if (c.door) return 'a door';
    if (c.prop) return typeof c.prop === 'string' ? c.prop : 'a street prop';
    if (c.bld !== undefined || c.inner) return 'a wall';
    if (c.kind) return String(c.kind);
    return 'something';
}

export class Watchdog {
    constructor(game) {
        this.game = game;
        this.log = [];
        this.counts = { embed: 0, trapped: 0, seq: 0, under: 0, flipped: 0, wedged: 0, still: 0, menu: 0, traffic: 0, mission: 0, manual: 0 };
        this.t = 0; this.acc = 0; this.trafficAcc = 0;
        // the timers of what is being watched
        this.embedT = 0; this.trapT = 0; this.wantT = 0; this.lastX = 0; this.lastZ = 0; this.movedRef = null;
        this.seqRunner = null; this.seqStep = -1; this.seqStepT = 0; this.seqAllT = 0;
        this.flipT = new Map(); this.wedge = { t: 0, fwd: 0, rev: 0, x: 0, z: 0 };
        this.stillT = 0; this.menuT = 0; this.missionT = 0; this.actRef = null; this.actI = 0; this.actT = 0; this.sitT = 0;
        this.pairs = new Map();
        this.what = { c: null };
        this.enabled = true;
    }

    note(kind, text, x = 0, z = 0, tell = true) {
        const g = this.game;
        this.counts[kind] = (this.counts[kind] || 0) + 1;
        const e = { t: Math.round(this.t * 10) / 10, kind, text, x: Math.round(x), z: Math.round(z) };
        this.log.push(e); if (this.log.length > WD.LOG) this.log.shift();
        if (g.perf && g.perf.note) g.perf.note(`watchdog: ${text}`);
        if (tell && g.ui && g.ui.toast) g.ui.toast(text, { kind: 'info', key: 'watchdog', secs: 3 });
        else if (tell && g.ui && g.ui.message) g.ui.message(text, 3);
    }

    // ---- every frame (a system of game.systems: it runs only while playing; the menu checks run from game.frame)
    // (the node tests: every check of this file, every CHECK seconds; the game runs them as dogs on the scheduler instead)
    update(dt) {
        this.t += dt;
        this.acc += dt;
        if (this.acc < WD.CHECK) return;
        const step = this.acc; this.acc = 0;
        const g = this.game;
        if (!this.enabled || g.state !== 'playing') return;
        this.trackGood();
        if (g.mode === 'foot') this.checkFoot(step); else { this.embedT = 0; this.trapT = 0; this.wantT = 0; }
        this.checkSeq(step);
        this.checkUnder();
        this.checkCars(step);
        this.checkMission(step);
        this.trafficAcc += step;
        if (this.trafficAcc >= WD.TRAFFIC_EVERY) { this.checkTraffic(this.trafficAcc); this.trafficAcc = 0; }
    }

    trackGood() {
        const g = this.game, pp = g.mode === 'drive' && g.vehicle ? g.vehicle.pos : g.player && g.player.pos;      // (the last place that was a number)
        if (pp && Number.isFinite(pp.x) && Number.isFinite(pp.z)) { this.goodX = pp.x; this.goodZ = pp.z; }
    }

    // a screen state with nothing on screen (called from game.frame in every state, cheap)
    menuFrame(dt) {
        const g = this.game;
        if (!this.enabled) return;
        let lost = false;
        if (g.state === 'paused') lost = !g.ui || (!g.ui.current && !(g.ui.stack && g.ui.stack.length));
        else if (g.state === 'modal') lost = !g.modal;      // (a window state whose window is gone: nothing to close it)
        if (!lost) { this.menuT = 0; return; }
        this.menuT += dt;
        if (this.menuT < WD.MENU_S) return;
        this.menuT = 0;
        const was = g.state;
        try { if (was === 'modal' && g.modal && g.modal.close) g.modal.close(); } catch (e) { /* (a window that cannot close itself: below) */ }
        if (g.state === was) { if (was === 'paused' && g.resume) g.resume(); else g.state = 'playing'; }
        if (g.state === was) g.state = 'playing';
        this.note('menu', 'Back in control: a screen had closed but the game was still waiting for it');
    }

    // ---- on foot: four dogs, each with one job (checkFoot runs them in order, for the node tests)
    checkFoot(step) {
        const p = this.game.player;
        this.checkHeld(step);
        if (p && (p.sitting || p.lying)) { this.checkSeat(step); return; }
        this.sitT = 0;
        if (this.checkEmbed(step)) return;
        this.checkTrapped(step);
    }
    footReady() {
        const g = this.game, p = g.player;
        if (g.mode !== 'foot' || !p || !g.world.colliders) return null;
        const seq = g.people && g.people.seq;
        if (seq && seq.active) { this.embedT = 0; this.trapT = 0; this.wantT = 0; return null; }
        return p;
    }
    wantsToWalk() { const s = this.game.input && this.game.input.state; return s ? Math.hypot(s.moveX || 0, s.moveY || 0) > 0.4 : false; }

    // dog 'held': controls do nothing on foot (the hands-busy flag with nothing busy, a shop's action stopped on one step,
    // a walking speed of nothing, a knock-down that never ends)
    checkHeld(step) {
        const g = this.game, p = this.footReady();
        if (!p) return;
        const busy = g.shopping && g.shopping.busy;
        if (p.still && !busy) { this.stillT += step; if (this.stillT > WD.STILL_S) { p.still = false; this.stillT = 0; this.note('still', 'Back in control: you were held in place with nothing to do'); } }
        else this.stillT = 0;
        const A = g.shopping && g.shopping.act;
        if (A) {
            if (A !== this.actRef || A.i !== this.actI) { this.actRef = A; this.actI = A.i; this.actT = 0; }
            else if ((this.actT += step) > WD.STILL_S) { this.actT = 0; this.actRef = null; g.shopping.abort(); p.still = false; this.note('still', 'Back in control: an action at a shop had stopped halfway'); }
        } else this.actRef = null;
        if (p.speedMul === 0) { p.speedMul = 1; this.note('still', 'Back in control: your walking speed had been set to nothing'); }
        if (p.knock > 8) { p.knock = 0.5; this.note('still', 'Back in control: a knock-down that would not end', p.pos.x, p.pos.z, false); }
    }

    // dog 'seat': seated or lying (a chair, a sofa, a bed: world/interiors/interact.js; a cinema seat: venues.js), a step or
    // a key held for SIT_S without getting up: stood up (the dog 'embed' then moves him clear of the furniture). A seated
    // player is inside the furniture's box by design: the other foot dogs leave him alone.
    checkSeat(step) {
        const g = this.game, p = this.footReady();
        if (!p || !(p.sitting || p.lying)) { this.sitT = 0; return; }
        this.embedT = 0; this.wantT = 0;
        if (!this.wantsToWalk()) { this.sitT = 0; return; }
        if ((this.sitT += step) < WD.SIT_S) return;
        this.sitT = 0;
        const IA = g.interiors && g.interiors.interact;
        try { if (IA && IA.stand) IA.stand(); } catch (e) { /* (its seat was gone: below) */ }
        if (p.sitting || p.lying) { p.sitting = null; p.lying = false; if (IA) IA.seat = null; }
        this.note('still', 'Back on your feet: you could not get up from the seat');
    }

    // dog 'embed': inside a solid thing (furniture, a wall) for EMBED_S
    checkEmbed(step) {
        const p = this.footReady();
        if (!p || p.sitting || p.lying) { this.embedT = 0; return false; }
        this.what.c = null;
        const depth = embedDepth(this.game.world.colliders, p.pos.x, p.pos.y, p.pos.z, p.radius || 0.35, this.what);
        if (depth > WD.STUCK_DEPTH) this.embedT += step; else this.embedT = 0;
        if (this.embedT >= WD.EMBED_S) { this.free('embed', thingName(this.what.c)); return true; }
        return false;
    }

    // dog 'trapped': wanting to walk for TRAP_S, not moving, and boxed in (every direction blocked: a wall ahead is not that)
    checkTrapped(step) {
        const p = this.footReady(), cols = this.game.world.colliders;
        if (!p || p.sitting || p.lying) { this.wantT = 0; return; }
        if (this.wantsToWalk() && !p.still && !(p.knock > 0)) {
            if (this.wantT === 0) { this.lastX = p.pos.x; this.lastZ = p.pos.z; }
            this.wantT += step;
            if (Math.hypot(p.pos.x - this.lastX, p.pos.z - this.lastZ) > 0.5) { this.wantT = 0; this.trapT = 0; return; }
            if (this.wantT >= WD.TRAP_S) {
                if (boxedIn(cols, p.pos.x, p.pos.y, p.pos.z, p.radius || 0.35)) { this.what.c = null; embedDepth(cols, p.pos.x, p.pos.y, p.pos.z, (p.radius || 0.35) + 0.3, this.what); this.free('trapped', thingName(this.what.c)); }
                this.wantT = 0;
            }
        } else this.wantT = 0;
    }

    // move the player on foot to the nearest free spot (or the nearest pavement of a road)
    free(kind, what, minR = 0) {
        const g = this.game, p = g.player, w = g.world;
        const r = (p.radius || 0.35) + 0.08;
        let s = freeSpot(w.colliders, (x, z, y) => w.groundAt(x, z, y), w.waterLevelAt ? (x, z) => w.waterLevelAt(x, z) : null, p.pos.x, p.pos.y, p.pos.z, r, { minR });
        if (!s) s = freeSpot(w.colliders, (x, z, y) => w.groundAt(x, z, y), null, p.pos.x, p.pos.y, p.pos.z, r, { maxR: 16, step: 0.8, maxRise: 6, minR });
        if (!s) s = this.roadSpot(p.pos.x, p.pos.z);
        if (!s) return false;
        const x0 = p.pos.x, z0 = p.pos.z;
        p.place(s.x, s.y, s.z, p.yaw);
        this.embedT = 0; this.trapT = 0; this.wantT = 0;
        const d = Math.hypot(s.x - x0, s.z - z0);
        this.note(kind, what === 'where you stood' ? `Moved to a free spot ${d.toFixed(1)} m away` : `Freed: you were stuck ${kind === 'trapped' ? 'against' : 'in'} ${what} (moved ${d.toFixed(1)} m)`, s.x, s.z);
        return true;
    }

    roadSpot(x, z) {
        const w = this.game.world, P = w.plan;
        const nr = P && P.nearestRoad ? P.nearestRoad(x, z, 400) : null;
        if (!nr) return null;
        return { x: nr.x, y: w.groundAt(nr.x, nr.z, 1e4), z: nr.z, d: nr.dist || 0, yaw: nr.edge && P.nodes ? Math.atan2(P.nodes[nr.edge.b].x - P.nodes[nr.edge.a].x, P.nodes[nr.edge.b].z - P.nodes[nr.edge.a].z) : 0 };
    }

    // ---- 2: the door animation
    checkSeq(step) {
        const g = this.game, seq = g.people && g.people.seq, r = seq && seq.player;
        if (!r || r.over) { this.seqRunner = null; return; }
        if (r !== this.seqRunner) { this.seqRunner = r; this.seqStep = r.i; this.seqStepT = 0; this.seqAllT = 0; }
        this.seqAllT += step;
        if (r.i !== this.seqStep) { this.seqStep = r.i; this.seqStepT = 0; }
        this.seqStepT += step;
        if (this.seqAllT > WD.SEQ_ALL_S) { r.finish(true); if (seq.player === r) seq.player = null; this.seqRunner = null; this.note('seq', 'Back in control: getting in or out of the car had stopped halfway'); return; }
        if (this.seqStepT > WD.SEQ_STEP_S) {
            const st = r.steps[r.i];
            try { if (st && st.exit) st.exit(r); } catch (e) { /* (the step's own tidying up failed: go on) */ }
            r.next();
            this.seqStepT = 0;
            this.note('seq', 'Unstuck: a step of getting in or out of the car was skipped', r.pos ? r.pos.x : 0, r.pos ? r.pos.z : 0, false);
        }
    }

    // ---- 3: under the map. The ground the world gives at a body's height (world.js groundAt: the land, and the decks,
    // floors and platforms under that height) more than UNDER_M above the body means it has gone through the land itself
    // (a tunnel's road is the land's own height there: no false alarm; a bridge deck above is not counted). A position
    // that is not a number at all (a physics blow-up) counts too.
    checkUnder() {
        const g = this.game, w = g.world;
        if (g.mode === 'foot') {
            const p = g.player.pos;
            const bad = !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z);
            if (!bad && !(p.y < w.groundAt(p.x, p.z, p.y + 0.5) - WD.UNDER_M)) return;
            const x = bad ? (this.goodX || 0) : p.x, z = bad ? (this.goodZ || 0) : p.z, top = w.groundAt(x, z, 1e4);
            const s = freeSpot(w.colliders, (xx, zz, y) => w.groundAt(xx, zz, y), null, x, w.groundAt(x, z, bad ? top : p.y + 0.5), z, 0.45, { maxR: 12, maxRise: 2 }) || this.roadSpot(x, z);
            if (!s) return;
            g.player.place(s.x, s.y, s.z, Number.isFinite(g.player.yaw) ? g.player.yaw : 0);
            this.note('under', 'Back on the ground: you had fallen under the map', s.x, s.z);
        } else if (g.vehicle && g.vehicle.pos && g.vehicle.type !== 'plane' && g.vehicle.type !== 'heli' && g.vehicle.type !== 'boat') {
            const v = g.vehicle, p = v.pos;
            const bad = !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z);
            if (!bad && !(p.y < w.groundAt(p.x, p.z, p.y + 0.5) - WD.UNDER_M - 1)) return;
            const s = this.roadSpot(bad ? (this.goodX || 0) : p.x, bad ? (this.goodZ || 0) : p.z);
            if (!s) return;
            v.place(s.x, s.y, s.z, Number.isFinite(s.yaw) ? s.yaw : 0);
            if (v.vel) v.vel.set(0, 0, 0);
            if (v.angVel) v.angVel.set(0, 0, 0);
            this.note('under', 'Back on the road: your car had fallen under the map', s.x, s.z);
        }
    }

    // ---- 4 and 5: cars on their roof (dog 'flipped'), the player's car wedged (dog 'wedged')
    checkCars(step) { this.checkFlipped(step); this.checkWedged(step); }
    checkFlipped(step) {
        const g = this.game, vs = g.vehicles;
        if (!vs) return;
        const P = g.playerPos ? g.playerPos() : g.player.pos;
        for (let i = 0; i < vs.length; i++) {
            const v = vs[i];
            if (v.type !== 'car' || !v.quat || !v.pos) continue;
            // (only near the player: a car far away on its roof troubles nobody)
            if ((v.pos.x - P.x) ** 2 + (v.pos.z - P.z) ** 2 > 60 * 60) { this.flipT.delete(v); continue; }
            const q = v.quat, upY = 1 - 2 * (q.x * q.x + q.z * q.z);
            if (upY < WD.FLIP_UP && v.speed < 1.5) {
                const t = (this.flipT.get(v) || 0) + step;
                if (t >= WD.FLIP_S) { this.flipT.delete(v); this.rightCar(v, 'flipped', v === g.vehicle); }
                else this.flipT.set(v, t);
            } else if (this.flipT.size) this.flipT.delete(v);
        }
    }
    // the player's car: throttle AND reverse both tried, and it moved under 1 m (a car inside a wall is the dog 'tunnel')
    checkWedged(step) {
        const g = this.game, v = g.vehicle, W = this.wedge;
        if (!v || v.type !== 'car' || g.mode !== 'drive') { W.t = 0; return; }
        const c = v.controls || {};
        const fwd = (c.throttle || 0) > 0.5 && v.gear > 0, rev = (c.brake || 0) > 0.5 && v.gear < 0;      // (a brake held at a red light is neither)
        if (!fwd && !rev) { W.t = 0; W.fwd = 0; W.rev = 0; return; }
        if (W.t === 0) { W.x = v.pos.x; W.z = v.pos.z; }
        W.t += step; if (fwd) W.fwd += step; if (rev) W.rev += step;
        if (Math.hypot(v.pos.x - W.x, v.pos.z - W.z) > 1) { W.t = 0; W.fwd = 0; W.rev = 0; return; }
        if (W.t < WD.WEDGE_S) return;
        if (W.fwd > 1 && W.rev > 1) { W.t = 0; W.fwd = 0; W.rev = 0; this.rightCar(v, 'wedged', true, 1.2); }
    }

    // set a car on its wheels at the nearest free spot, its heading kept
    rightCar(v, kind, tell, minR = 0) {
        const w = this.game.world, hl = (v.hl || 2.2), r = Math.max(v.hw || 0.9, 1) + 0.3;
        const y0 = w.groundAt(v.pos.x, v.pos.z, v.pos.y + 1);
        let s = freeSpot(w.colliders, (x, z, y) => w.groundAt(x, z, y), w.waterLevelAt ? (x, z) => w.waterLevelAt(x, z) : null, v.pos.x, y0, v.pos.z, Math.min(hl, r + 0.6), { maxR: 14, step: 0.6, minR, maxRise: 1.5 });
        if (!s) s = this.roadSpot(v.pos.x, v.pos.z);
        if (!s) return false;
        const yaw = v.yaw;
        v.place(s.x, s.y, s.z, Number.isFinite(yaw) ? yaw : 0);
        if (v.vel) v.vel.set(0, 0, 0);
        if (v.angVel) v.angVel.set(0, 0, 0);
        this.note(kind, kind === 'flipped' ? (tell ? 'Your car was put back on its wheels' : 'A car on its roof was put back on its wheels') : 'Your car was stuck: lifted out to a free spot', s.x, s.z, tell);
        return true;
    }

    // ---- 7: traffic cars in each other
    checkTraffic(step) {
        const T = this.game.traffic, A = T && T.agents;
        if (!A || A.length < 2) { this.pairs.clear(); return; }
        const seen = this._seen || (this._seen = new Set());
        seen.clear();
        const P = this.game.player.pos;
        for (let i = 0; i < A.length; i++) {
            const a = A[i];
            if (a.v > 0.5 || (a.x - P.x) ** 2 + (a.z - P.z) ** 2 > 150 * 150) continue;
            for (let j = i + 1; j < A.length; j++) {
                const b = A[j];
                if (b.v > 0.5) continue;
                const dx = a.x - b.x, dz = a.z - b.z;
                if (dx * dx + dz * dz > 1.6 * 1.6) continue;
                seen.add(a);
                const e = this.pairs.get(a) || { t: 0, tries: 0, b };
                e.b = b; e.t += step;
                if (e.t >= WD.TRAFFIC_S) {
                    e.t = 0; e.tries++;
                    if (e.tries <= 3 && T.backUp) { T.backUp(a); a.stuck = 0; }
                    else { a.leave = true; }
                    this.note('traffic', e.tries <= 3 ? 'Two traffic cars stuck in each other: one backed away' : 'Two traffic cars stuck in each other: one taken away', a.x, a.z, false);
                }
                this.pairs.set(a, e);
                break;
            }
        }
        for (const k of this.pairs.keys()) if (!seen.has(k)) this.pairs.delete(k);
    }

    // ---- 8: a mission with no way forward: the step's place could not be found for MISSION_S (missions.js tries again
    // every second; a place that never comes leaves no marker, no route and nothing to do). The mission is ended as
    // failed, so its result screen offers Retry from the last checkpoint or Quit. (A mission's car that is lost already
    // fails the mission by its own rule: missions/steps.js.)
    checkMission(step) {
        const g = this.game, M = g.missions, m = M && M.current;
        if (!m || m.failed || !m.o || !m.o.def) { this.missionT = 0; return; }
        const d = m.o.def;
        const lost = d.at && !m.o.p && !['scene', 'switch', 'follow', 'chase', 'kill', 'escape'].includes(d.type);
        if (!lost) { this.missionT = 0; return; }
        this.missionT += step;
        if (this.missionT < WD.MISSION_S) return;
        this.missionT = 0;
        if (M.fail) { M.fail('The way forward could not be found'); this.note('mission', 'Mission stuck: its next place could not be found, so you can retry or quit'); }
    }

    // ---- the pause menu's "Get unstuck": every fix at once; when nothing looks stuck, a short move to free ground
    unstuck() {
        const g = this.game, w = g.world;
        const seq = g.people && g.people.seq;
        if (seq && seq.player) { seq.player.finish(true); seq.player = null; }
        if (g.player) { g.player.still = false; if (g.player.speedMul === 0) g.player.speedMul = 1; g.player.knock = 0; }
        if (g.player && (g.player.sitting || g.player.lying)) { const IA = g.interiors && g.interiors.interact; try { if (IA && IA.stand) IA.stand(); } catch (e) { /* below */ } g.player.sitting = null; g.player.lying = false; if (IA) IA.seat = null; }
        if (g.shopping && g.shopping.act && g.shopping.abort) g.shopping.abort();
        if (g.slowmo && g.slowmo.on && g.slowmo.end) g.slowmo.end();
        if (g.mode === 'drive' && g.vehicle && g.vehicle.type === 'car') {
            const v = g.vehicle, nr = this.roadSpot(v.pos.x, v.pos.z);
            if (nr && nr.d < 60) { v.place(nr.x, nr.y, nr.z, nr.yaw ?? v.yaw); this.note('manual', 'Get unstuck: your car was put on the nearest road', nr.x, nr.z); }
            else this.rightCar(v, 'wedged', true, 1.2);
        } else if (g.mode === 'foot' && g.player) {
            const p = g.player;
            const deep = embedDepth(w.colliders, p.pos.x, p.pos.y, p.pos.z, p.radius || 0.35, this.what);
            if (!this.free('manual', deep > 0.02 ? thingName(this.what.c) : 'where you stood', deep > 0.02 ? 0 : 1.2)) this.note('manual', 'Get unstuck: no free spot found near you');
        }
        // (a mission waiting for a place that never came: ended now, with Retry and Quit)
        const M = g.missions, m = M && M.current;
        if (m && !m.failed && m.o && m.o.def && m.o.def.at && !m.o.p && m.o.t > 10 && M.fail) M.fail('The way forward could not be found');
        return this.log[this.log.length - 1] || null;
    }

    state() { return { enabled: this.enabled, counts: { ...this.counts }, log: this.log.slice(-10) }; }
}

// The dogs of this file, one job each, for the scheduler (core/watch.js). every: seconds between looks.
Watchdog.prototype.dogs = function () {
    const W = this, M = (fn) => fn.bind(W);
    return [
        { id: 'embed', job: 'player inside furniture or a wall', every: 0.25, run: M(W.checkEmbed) },
        { id: 'trapped', job: 'player boxed in between objects', every: 0.25, run: M(W.checkTrapped) },
        { id: 'seat', job: 'player cannot get up from a seat', every: 0.25, run: M(W.checkSeat) },
        { id: 'held', job: 'controls do nothing on foot (held still, a stuck shop action)', every: 0.5, run: M(W.checkHeld) },
        { id: 'cardoor', job: 'getting in or out of a car stuck', every: 0.25, run: M(W.checkSeq) },
        { id: 'undermap', job: 'player or car under the map', every: 0.5, run: () => { W.trackGood(); W.checkUnder(); } },
        { id: 'flipped', job: 'a car on its roof or side', every: 0.5, run: M(W.checkFlipped) },
        { id: 'wedged', job: 'the player\'s car wedged', every: 0.25, run: M(W.checkWedged) },
        { id: 'screen', job: 'a screen state with no screen', every: 0.5, when: 'any', run: (s) => { if (W.game.state !== 'playing') W.menuFrame(s); else W.menuT = 0; } },
        { id: 'jam', job: 'traffic cars stuck in each other', every: 1, run: M(W.checkTraffic) },
        { id: 'mission', job: 'a mission with no way forward', every: 1, run: M(W.checkMission) },
    ];
};

// (for the in-game test: web/test/r31watchdog.mjs)
Watchdog.lib = { embedDepth, freeSpot, boxedIn };

// Into the game: the system, the setting, the pause menu's button (game.js calls this once, in every edition).
export function installWatchdog(game, env = {}) {
    const W = new Watchdog(game);
    const s = game.settings;
    if (s.watchdog === undefined) s.watchdog = true;
    W.enabled = s.watchdog !== false;
    game.watchdog = W;
    // (round 31: the dogs, one job each, on the scheduler: staggered over the frames and the idle time, on a time budget)
    const mini = !!env.mini;
    const set = W.set = new WatchSet({ budget: mini ? WATCH.BUDGET_MINI : WATCH.BUDGET, mini });
    const wrap = (d) => { const run = d.run; d.run = function (step) { W.enabled = s.watchdog !== false; if (W.enabled) run.call(this, step); }; return d; };
    for (const d of W.dogs()) set.add(wrap(d));
    for (const d of makeDogs(W, { loadGame: env.loadGame })) set.add(wrap(d));
    game.watchSet = set;
    // the time the watchdog keeps (for the logs' times): every frame of play
    game.systems.push({ perfName: 'watchdog clock', update: (dt) => { W.t += dt; } });
    if (typeof requestIdleCallback === 'function') {
        const idle = (dl) => { if (!game.stopped) set.idle(() => dl.timeRemaining(), game.state === 'playing'); requestIdleCallback(idle, { timeout: 2000 }); };
        requestIdleCallback(idle, { timeout: 2000 });
    }
    if (game.ui && game.ui.addSettings) game.ui.addSettings(({ row, toggle }) => {
        row('Glitch watchdog', toggle('watchdog'), `${set.dogs.length} small watchdogs, each with one job: you stuck (in furniture or a wall, on a seat, in a car door, under the map), a car on its roof, wedged or through a wall, controls or keys that do nothing, a menu with nothing focused, traffic stuck together, a mission with no way forward, physics or people gone wrong, missing ground, the sound stopped, a save that does not read back; they fix it gently and log it (Performance report). The pause menu's "Get unstuck" does the fixes at once.`);
    });
    if (game.ui && game.ui.on) game.ui.on('unstuck', () => { game.resume(); W.unstuck(); });
    const menu = typeof document !== 'undefined' && document.getElementById('pausemenu');
    if (menu && !menu.querySelector('button[data-act="unstuck"]')) {
        const b = document.createElement('button');
        b.setAttribute('data-act', 'unstuck'); b.textContent = 'Get unstuck';
        b.title = 'Moves you to the nearest free spot (or your car to the nearest road) and resets anything holding you';
        const perf = menu.querySelector('button[data-act="perf"]');
        menu.insertBefore(b, perf || null);
    }
    return W;
}
