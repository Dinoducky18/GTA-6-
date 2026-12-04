// The getaway driver of "The Four" when the driver is one of the AI crew.
//
//   EscapeSearch   the waypoints' own route search (nav.js RouteSearch) with costs of its
//                  own: the time a road takes at its speed limit, much more for a road near
//                  a patrol car the crew knows about or through a road block, a little less
//                  for an alley (a patrol car follows badly) while the police are after them
//   Driver         drives a car along such a route: aims at a point ahead on the right-hand
//                  side of the road, slows for the corner ahead (the speed from the angle
//                  of the turn, braking in time), slows behind a slower car and moves over
//                  for one coming the other way, steps round walls (two probes), backs out
//                  when stuck; city speeds near the limit, faster on the highway
//   Getaway        the job's car: waits with the engine running; moves to a new pick-up if
//                  the police come close and tells the crew; drives the crew there and away;
//                  plans the escape again every few seconds (or at once when a patrol car is
//                  on the route or a road block goes up)
//
// It drives through the car's own controls (car.setControls, the same hook a scene or the
// bags' weight use), so the physics are the game's own.

import { RouteSearch } from '../nav.js';
import { ROAD_BY_ID } from '../../world/plan.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class EscapeSearch extends RouteSearch {
    constructor(plan) { super(plan); this.heat = []; this.blocks = []; this.chased = false; }
    // the cost of a stretch of road, in metres as if driven at 16 m/s
    cost(e) {
        const cls = ROAD_BY_ID[e.cls] || ROAD_BY_ID[1];
        let c = e.len * 16 / Math.max(8, cls.limit);
        if (this.chased && e.cls === 2) c *= 0.6;            // an alley (patrol cars follow badly)
        const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
        const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
        for (const h of this.heat) { const d = Math.hypot(mx - h.x, mz - h.z); if (d < h.r) c += h.w * (1 - d / h.r); }
        for (const b of this.blocks) if (Math.hypot(mx - b.x, mz - b.z) < 45) c += 2500;
        return c;
    }
    // (CREW AI round 12) as RouteSearch.begin, but the end of the car's road that lies behind it
    // costs `behind` metres more (RouteSearch: 90): chased, a U-turn costs seconds with the police
    // on the bumper, so a longer way that starts ahead is better
    begin(sx, sz, tx, tz, driving, hx = 0, hz = 0, sy = NaN) {
        const behind = this.chased ? 320 : 90;
        const plan = this.plan;
        if (plan.nodes.length !== this.n) this.size(plan.nodes.length);
        this.state = 'idle';
        const a = sy === sy ? plan.nearestRoadAt(sx, sz, sy, 700) : plan.nearestRoad(sx, sz, 700), b = plan.nearestRoad(tx, tz, 700);
        if (!a || !b) return false;
        this.gen++; this.hn = 0;
        this.sx = sx; this.sz = sz; this.tx = tx; this.tz = tz;
        this.from = a; this.to = b; this.driving = driving;
        this.direct = false;
        const e = a.edge, ow = driving ? (e.oneway || 0) : 0;
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const facing = ((B.x - A.x) * hx + (B.z - A.z) * hz) / (e.len || 1);
        if (e === b.edge && (ow === 0 || (ow > 0) === (b.t >= a.t)) && (facing === 0 || (facing > 0) === (b.t >= a.t) || Math.abs(b.t - a.t) * e.len < 25)) { this.direct = true; this.state = 'done'; return true; }
        if (ow >= 0) this.relax(e.b, a.dist + (1 - a.t) * e.len + (facing < -0.3 ? behind : 0), -1);
        if (ow <= 0) this.relax(e.a, a.dist + a.t * e.len + (facing > 0.3 ? behind : 0), -1);
        this.state = 'busy';
        return true;
    }
    step(budget) {
        if (this.state !== 'busy') return this.state;
        const plan = this.plan, nodes = plan.nodes, edges = plan.edges, N = this.n;
        const ge = this.to.edge, gow = this.driving ? (ge.oneway || 0) : 0;
        while (budget-- > 0) {
            if (this.hn <= 0) { this.state = 'fail'; return this.state; }
            const cur = this.pop();
            if (cur === N) { this.state = 'done'; return this.state; }
            if (this.shut[cur] === this.gen) continue;
            this.shut[cur] = this.gen;
            const g = this.g[cur];
            if (cur === ge.a && gow >= 0) this.relax(N, g + this.to.t * ge.len + this.to.dist, cur);
            if (cur === ge.b && gow <= 0) this.relax(N, g + (1 - this.to.t) * ge.len + this.to.dist, cur);
            const list = nodes[cur].edges;
            for (let k = 0; k < list.length; k++) {
                const e = edges[list[k]];
                const fwd = e.a === cur, nb = fwd ? e.b : e.a;
                if (this.driving && e.oneway && (e.oneway > 0) !== fwd) continue;
                if (this.shut[nb] === this.gen) continue;
                if (nb === this.came[cur]) continue;          // (no doubling back along the road just driven: a U-turn in a junction)
                if (this.came[cur] === -1 && e === this.from.edge) continue;      // (nor back along the road the car starts on)
                this.relax(nb, g + this.cost(e), cur);
            }
        }
        return this.state;
    }
}

// ---------------------------------------------------------------------- driving
// CREW AI (round 12): the driver reworked. What changed from round 9:
//   speed      chased, a road's limit times 1.5 to 2.1 by skill (the patrol cars reach 39 m/s,
//              so the cap is 46 m/s on a straight), calm or not chased as before
//   corners    every turn within 140 m ahead is looked at (not only the first); the speed for
//              a turn comes from its angle (a tighter turn, a smaller radius, the car's grip),
//              and the brakes come on in time for the slowest one (stronger with skill)
//   line       chased, the car uses the whole road: wide before a turn, the inside at it
//   traffic    chased, a slower or stopped car ahead is passed on the side with room (two
//              side probes), not queued behind; calm, the old behaviour (queue, then overtake)
//   stuck      judged by progress, not by the throttle: wanting to move and not moving for
//              0.9 s (behind a stopped car, pinned by a patrol car, against a wall) backs out
//              with the wheels turned away from the obstacle; blocked behind as well, it
//              drives forward on full lock to the open side instead
//   skill      the crew member's driving skill (crew4/skills.js) sets the speed, the grip used
//              in corners, the braking, and how soon it reacts when stuck
export class Driver {
    constructor(game, skill = 0.8) {
        this.game = game;
        this.skill = clamp(skill, 0, 1);
        this.pts = null; this.wp = 0;
        this.rev = 0; this.stuckT = 0; this.fwdT = 0; this.fwdSteer = 0;
        this.stats = { dist: 0, maxSpeed: 0, hits: 0, damage0: 0, revs: 0, passes: 0, kturns: 0, overtakes: 0 };
    }
    setRoute(pts) {
        this.pts = pts; this.wp = pts.length > 1 ? 1 : 0;
        this.arrived = false;
    }
    // the point `L` metres ahead along the route from the car's place, and the turns ahead
    ahead(c, L) {
        const pts = this.pts;
        while (this.wp < pts.length - 1) {
            const a = pts[this.wp - 1] || pts[0], b = pts[this.wp];
            const vx = b.x - a.x, vz = b.z - a.z, l2 = vx * vx + vz * vz || 1;
            const t = ((c.x - a.x) * vx + (c.z - a.z) * vz) / l2;
            if (t > 1 || Math.hypot(b.x - c.x, b.z - c.z) < 3.5) this.wp++; else break;
        }
        let i = this.wp, px, pz;
        { const a = pts[Math.max(0, i - 1)], b = pts[i]; const vx = b.x - a.x, vz = b.z - a.z, l2 = vx * vx + vz * vz || 1; const t = clamp(((c.x - a.x) * vx + (c.z - a.z) * vz) / l2, 0, 1); px = a.x + vx * t; pz = a.z + vz * t; }
        let dirx = 0, dirz = 1, left = L;
        while (i < pts.length) {
            const b = pts[i], d = Math.hypot(b.x - px, b.z - pz);
            if (d > 1e-3) { dirx = (b.x - px) / d; dirz = (b.z - pz) / d; }
            if (d >= left) { px += dirx * left; pz += dirz * left; left = 0; break; }
            left -= d; px = b.x; pz = b.z; i++;
        }
        // the turns: each route point within 140 m where the way bends by more than 0.3 rad
        const turns = this._turns || (this._turns = []);
        turns.length = 0;
        let acc = Math.hypot(pts[this.wp].x - c.x, pts[this.wp].z - c.z);
        for (let k = this.wp; k < pts.length - 1 && acc < 140 && turns.length < 4; k++) {
            const a = pts[k - 1] || { x: c.x, z: c.z }, b = pts[k], n = pts[k + 1];
            const a1 = Math.atan2(b.x - a.x, b.z - a.z), a2 = Math.atan2(n.x - b.x, n.z - b.z);
            const th = wrap(a2 - a1);
            if (Math.abs(th) > 0.3) turns.push({ th, d: acc });
            acc += Math.hypot(n.x - b.x, n.z - b.z);
        }
        const t0 = turns[0];
        return { x: px, z: pz, dx: dirx, dz: dirz, turn: t0 ? Math.abs(t0.th) : 0, turnSide: t0 ? Math.sign(t0.th) : 0, turnD: t0 ? t0.d : 1e9, turns, end: i >= pts.length };
    }
    // the speed for a turn of `th` radians: the radius a car cuts through a junction with that
    // angle, and the sideways grip the car can use (more with skill)
    turnSpeed(th) {
        const R = 12.5 / Math.max(0.12, Math.tan(Math.min(Math.abs(th), 2.9) / 2));
        const grip = 6.5 + 3 * this.skill;
        return clamp(Math.sqrt(grip * R), 5, 44);
    }
    // One frame at the wheel (writes car.controls). Returns 'arrived' at the end of the route.
    drive(car, dt, o = {}) {
        const g = this.game, ctl = car.controls, c = car.group.position;
        if (!this.pts || !this.pts.length) { ctl.throttle = 0; ctl.brake = 1; ctl.handbrake = 1; return null; }
        const v = car.forwardSpeed ? car.forwardSpeed() : car.speed;
        const sk = this.skill;
        this.stats.maxSpeed = Math.max(this.stats.maxSpeed, v);
        this.stats.dist += Math.abs(v) * dt;
        const last = this.pts[this.pts.length - 1];
        const stopR = o.stopR || 8;
        const dEnd = Math.hypot(last.x - c.x, last.z - c.z);
        if (dEnd < stopR) { this.arrived = true; ctl.throttle = 0; ctl.brake = v > 0.5 ? 1 : 0; ctl.handbrake = Math.abs(v) < 2 ? 1 : 0; ctl.steer = 0; this.rev = 0; return 'arrived'; }
        const nr = g.world.plan.nearestRoadAt(c.x, c.z, c.y, 40);
        const cls = nr ? ROAD_BY_ID[nr.edge.cls] : ROAD_BY_ID[1];
        const chase = !!o.chased, calm = !!o.calm;
        const L = 6 + Math.max(0, v) * (chase ? 0.5 : 0.6);
        const A = this.ahead(c, L);
        // where to be across the road: calm, a lane's width right of the middle; chased, the
        // racing line (the middle, wide of a turn coming up, the inside at it)
        let keep = 0;
        if (!chase && cls && cls.lanes > 0 && nr && nr.edge.cls !== 2) keep = cls.laneW * (cls.lanes > 1 ? 1.0 : 0.55);
        if (chase && A.turn > 0.5 && cls && nr && nr.edge.cls !== 2) {
            const half = Math.max(0, (cls.width || 8) / 2 - 2.2);
            if (A.turnD > 8 && A.turnD < 45) keep = A.turnSide * half * 0.7;          // wide: the outside of the turn
        }
        // (the road net's lanes lie at (-dz, dx) times the offset from the middle: roadnet.js lane())
        let tx = A.x + (-A.dz) * keep, tz = A.z + A.dx * keep;
        // speed: the road's, the turns ahead, the end of the route
        const mult = chase ? 1.5 + 0.6 * sk : 1.15 * (0.8 + 0.25 * sk);
        let vMax = Math.min(o.max || (chase ? 48 : 36), cls.limit * mult * (chase && nr && nr.edge.cls === 2 ? 1.25 : 1));
        if (chase && nr && nr.edge.cls !== 2 && cls.limit >= 11) vMax = Math.max(vMax, 32 + 14 * sk);          // (open road: flat out; the patrol cars reach 39 m/s)
        vMax = Math.min(vMax, o.max || 48);
        const decel = 4.8 + 2.2 * sk;
        for (const t of A.turns) vMax = Math.min(vMax, Math.sqrt(this.turnSpeed(t.th) ** 2 + 2 * decel * Math.max(0, t.d - 7)));
        vMax = Math.min(vMax, Math.sqrt(4 + 2 * 5 * Math.max(0, dEnd - stopR)));
        // traffic and other cars ahead
        const yaw = car.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
        let lat = 0, blocked = false, passSide = 0;
        if (this.overT > 0 && !calm) { this.overT -= dt; lat -= keep * 2 + 1; }
        const cols = g.world.colliders;
        const sideRoom = (s) => cols.raycast(c.x, c.y + 0.6, c.z, c.x + fz * s * 4 + fx * 10, c.y + 0.6, c.z - fx * s * 4 + fz * 10, 1.0);
        const look = (x, z, vx2, vz2, hd, police) => {
            const rx = x - c.x, rz = z - c.z;
            const fwd = rx * fx + rz * fz, side = rx * fz - rz * fx;
            const reach = 14 + Math.max(0, v) * 1.2;
            if (fwd < 1 || fwd > reach || Math.abs(side) > 3.4) return;
            const theirs = vx2 * fx + vz2 * fz;
            const oncoming = Math.cos(hd - yaw) < -0.5 && theirs < -1;
            if (oncoming) { if (Math.abs(side) < 2.8) { lat += side > 0 ? 2.0 : -2.0; if (!chase) vMax = Math.min(vMax, Math.max(7, fwd * 0.6)); } return; }
            if (Math.abs(side) > 2.4) return;
            if (chase) {
                // pass it: on the side with room (or away from it), slowing only if it is close and both sides are shut
                if (!passSide) { const l = sideRoom(-1), r = sideRoom(1); passSide = (l > r + 0.1) ? -1 : (r > l + 0.1) ? 1 : (side > 0 ? -1 : 1); if (Math.max(l, r) < 0.5 && fwd < 12) { vMax = Math.min(vMax, Math.max(0, theirs + (fwd - 6) * 0.8)); if (vMax < 4) blocked = true; } }
                lat += passSide * (3.0 - Math.abs(side) * 0.5) * (police ? 1.2 : 1);
                vMax = Math.min(vMax, Math.max(theirs + 8, 12 + fwd * 0.4));
                this.stats.passes += fwd < 8 ? dt : 0;
                return;
            }
            if (police && fwd < 25) { lat += side > 0 ? 2.4 : -2.4; vMax = Math.min(vMax, Math.max(8, fwd * 0.8)); return; }
            if (!(this.overT > 0 && fwd > 6)) { const lim = Math.max(0, theirs + (fwd - 7) * 0.9); if (lim < vMax) { vMax = lim; if (lim < 6) blocked = true; } }
        };
        const units = g.police ? g.police.units : null;
        if (g.traffic) for (const a of g.traffic.agents) { if ((a.x - c.x) ** 2 + (a.z - c.z) ** 2 < 3600) look(a.x, a.z, Math.sin(a.yaw) * (a.speed || 0), Math.cos(a.yaw) * (a.speed || 0), a.yaw, a.kind === 'police'); }
        for (const w of g.vehicles) { if (w === car || w.type !== 'car') continue; const p = w.group.position; if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < 3600) look(p.x, p.z, w.vel ? w.vel.x : 0, w.vel ? w.vel.z : 0, w.yaw || 0, !!(units && units.some((u) => u.car === w))); }
        // a patrol car alongside (within 10 m, not behind): away from it
        if (units) for (const u of units) {
            const p = u.car.group.position, rx = p.x - c.x, rz = p.z - c.z;
            if (rx * rx + rz * rz > 100 || rx * fx + rz * fz < -3) continue;
            lat += (rx * fz - rz * fx) > 0 ? 1.4 : -1.4;
        }
        if (blocked && Math.abs(v) < 4 && !calm && !chase) { this.heldT = (this.heldT || 0) + dt; if (this.heldT > 1.1) { this.overT = 3; this.heldT = 0; this.stats.overtakes++; } } else this.heldT = 0;
        lat = clamp(lat, -4.5, 4.5);
        if (lat) { tx += -fz * lat; tz += fx * lat; }
        let err = wrap(Math.atan2(tx - c.x, tz - c.z) - yaw);
        // walls: a probe ahead and two to the sides of it
        const pl = 8 + Math.max(0, v) * 0.45;
        const probe = (ang) => cols.raycast(c.x, c.y + 0.6, c.z, c.x + Math.sin(yaw + ang) * pl, c.y + 0.6, c.z + Math.cos(yaw + ang) * pl, 1.0);
        const f0 = probe(0);
        let wallSide = 0;
        if (f0 < 1) { const l = probe(0.4), r = probe(-0.4); wallSide = l > r ? 1 : -1; err += wallSide * 0.5; vMax = Math.min(vMax, 4 + f0 * pl * 0.8); }
        this.vMax = vMax;          // (for tests and traces)
        // backing out of something
        if (this.rev > 0) {
            this.rev -= dt;
            this.revT = (this.revT || 0) + dt;
            ctl.throttle = 0; ctl.brake = 1; ctl.handbrake = 0;
            ctl.steer = clamp(err * 1.8, -1, 1);
            // blocked behind too (no speed after 0.7 s of backing): forward on full lock to the open side
            if (this.revT > 0.7 && Math.abs(v) < 0.4) { this.rev = 0; this.fwdT = 1.2; this.fwdSteer = err > 0 ? -1 : 1; }
            return null;
        }
        if (this.fwdT > 0) {
            this.fwdT -= dt;
            ctl.throttle = 0.8; ctl.brake = 0; ctl.handbrake = 0; ctl.steer = this.fwdSteer;
            return null;
        }
        // the way to go is behind and the car is slow. On a narrow road (a lane, an alley, a
        // track) or after a turn that is not working: back along the road, the tail aimed at the
        // route, until there is room (a junction) to point the right way. Elsewhere a
        // three-point turn whose moves change on what the probes see, not on a timer
        this.backCool = Math.max(0, (this.backCool || 0) - dt);
        if (Math.abs(err) > 1.9 && (Math.abs(v) < 6 || this.backT > 0)) {
            const narrow = (cls.width || 10) < 10 || (this.kT || 0) > 3.5;
            if (((narrow && Math.abs(err) > 2.2) || this.backT > 0) && this.backCool <= 0) {
                // (until the tail is at the junction where the route turns: then forward)
                const atTurn = A.turnD < 5 || Math.abs(err) < 2.0;
                this.backT = atTurn ? 0 : Math.max(this.backT || 0, 0.3) - dt;
                if (atTurn) { this.backCool = 3; this.backS = 0; this.kT = 0; }
                const errR = wrap(err - Math.PI);
                ctl.throttle = 0; ctl.handbrake = 0;
                const vr = 6 + 4 * sk * (Math.abs(errR) < 0.25 ? 1 : 0.3);          // (straight back: faster with skill)
                ctl.brake = atTurn || v < -vr ? 0 : v < -vr + 1.5 ? 0.3 : 0.9;          // (in reverse gear the brake pedal drives)
                ctl.steer = clamp(errR * 1.8, -1, 1);
                this.backS = (this.backS || 0) + dt;
                if (Math.abs(v) < 0.4 && this.backS > 1.0) { this.backT = 0; this.backS = 0; this.kT = 0.01; this.kPh = 1; this.kPhT = 0; this.backCool = 4; }      // (blocked behind: a forward move of the turn)
                this.stats.backs = (this.stats.backs || 0) + (this.backS < dt * 1.5 ? 1 : 0);
                return null;
            }
            this.backS = 0;
            this.kT = (this.kT || 0) + dt;
            if (this.kT < dt * 1.5) { this.kPh = 0; this.kPhT = 0; this.stats.kturns++; }
            this.kPhT = (this.kPhT || 0) + dt;
            const rear = this.kPh === 0;
            if (rear) { ctl.throttle = 0; ctl.brake = 1; ctl.steer = err > 0 ? 1 : -1; if ((this.kPhT > 0.5 && Math.abs(v) < 0.3) || this.kPhT > 1.4) { this.kPh = 1; this.kPhT = 0; } }
            else { ctl.brake = 0; ctl.throttle = 0.8; ctl.steer = err > 0 ? -1 : 1; if ((f0 * pl < 3.2 && this.kPhT > 0.3) || (this.kPhT > 0.6 && Math.abs(v) < 0.3) || this.kPhT > 1.8) { this.kPh = 0; this.kPhT = 0; } }
            ctl.handbrake = 0;
            return null;
        }
        this.backT = 0; this.backS = 0;
        this.kT = 0;
        ctl.steer = clamp(-err * (chase ? 2.3 : 2.1), -1, 1);
        vMax *= 1 - Math.min(Math.abs(err), 1.2) / (chase ? 2.6 : 2.2);
        if (Math.abs(err) > 0.12) vMax = Math.min(vMax, this.turnSpeed(Math.abs(err) * 2));          // (still in a turn: the turn's speed)
        ctl.throttle = v < vMax - 0.5 ? clamp((vMax - v) / 3, 0.4, 1) : 0;
        ctl.brake = v > vMax + 0.4 ? clamp((v - vMax) / 4, 0.3, 1) : 0;
        // a sharp turn at speed: a touch of handbrake (a skilled driver only)
        ctl.handbrake = chase && sk > 0.6 && Math.abs(err) > 0.9 && v > 14 ? 1 : 0;
        this.progress(v, dt, Math.max(vMax, ctl.throttle > 0 ? 3 : 0), sk, wallSide);
        return null;
    }
    // wanting to move (`want` m/s) and not moving: back out (turned away from the obstacle)
    progress(v, dt, want, sk, wallSide = 0) {
        if (want > 2 && Math.abs(v) < 1.0) {
            this.stuckT += dt;
            if (this.stuckT > 1.2 - 0.4 * sk) {
                this.stuckT = 0; this.revT = 0;
                this.rev = 1.1 + 0.4 * (this.stats.revs % 2);
                this.stats.revs++;
                void wallSide;
            }
        } else this.stuckT = Math.max(0, this.stuckT - dt * 0.5);
    }
}

// ---------------------------------------------------------------------- the job's car
export class Getaway {
    constructor(game, squad) {
        this.game = game;
        this.squad = squad;
        this.search = new EscapeSearch(game.world.plan);
        this.driver = new Driver(game, 0.8);
        this.car = null;
        this.mode = 'idle';          // idle, wait, move, pickup, escape
        this.goal = null;
        this.replanT = 0;
        this.searching = false;
        this.stats = { relocations: 0, replans: 0, routeHeat: 0, damage0: 0 };
    }
    get ai() { return !!this.car && this.aiDrives; }
    attach(car, skill) {
        this.car = car;
        this.driver = new Driver(this.game, skill ?? 0.8);
        this.stats.damage0 = car.damage || 0;
        car.mission = car.mission || 'four';
        car.engineOn = true;
        this.hook();
    }
    // the car's controls are ours while the AI drives (the player may be aboard as a passenger)
    hook() {
        const car = this.car;
        if (!car) return;
        car.setControls = (s) => {
            if (!this.aiDrives) { const c = car.controls; c.throttle = s.throttle; c.brake = s.brake; c.steer = s.steer; c.handbrake = s.handbrake; return; }
            this.drive(this.dt || 1 / 30);
        };
    }
    release() {
        if (this.car && this.car.setControls) delete this.car.setControls;
        this.car = null; this.mode = 'idle'; this.searching = false; this.aiDrives = false;
    }
    // Plan a route to (x, z) with the police's known positions and the road blocks in the costs.
    plan(x, z, why) {
        const g = this.game, car = this.car;
        if (!car) return false;
        const c = car.group.position;
        this.goal = { x, z, why };
        const S = this.search;
        S.heat.length = 0; S.blocks.length = 0;
        const pol = g.police;
        S.chased = !!(pol && pol.wanted > 0);
        // (CREW AI round 12: a patrol car within 45 m is on the bumper, not on a road ahead: no cost from it)
        if (pol) for (const u of pol.units) { const p = u.car.group.position; if (p.distanceTo(c) > 45) S.heat.push({ x: p.x, z: p.z, r: 110, w: 900 }); }
        const R = g.crimes && g.crimes.response;
        if (R && R.blocks) for (const b of R.blocks) S.blocks.push({ x: b.x, z: b.z });
        if (R && R.heli && R.heli.active) { /* the helicopter sees everything: no road is hidden from it */ }
        this.stats.routeHeat = S.heat.length;
        // (the way the car is going: its motion when it moves, else the way it points)
        let hx = Math.sin(car.yaw), hz = Math.cos(car.yaw);
        const vv = car.vel ? Math.hypot(car.vel.x, car.vel.z) : 0;
        if (vv > 3) { hx = car.vel.x / vv; hz = car.vel.z / vv; }
        this.heading = { x: hx, z: hz, v: vv };
        const ok = S.begin(c.x, c.z, x, z, true, hx, hz, c.y);
        this.searching = ok;
        this.stats.replans++;
        return ok;
    }
    update(dt) {
        const g = this.game, car = this.car;
        this.dt = dt;
        if (!car) return;
        if (!g.vehicles.includes(car)) { this.car = null; return; }
        if (this.searching) {
            const st = this.search.step(900);
            if (st !== 'busy') {
                this.searching = false;
                const pts = st === 'done' ? this.search.points([]) : [{ x: this.goal.x, z: this.goal.z }];
                // (CREW AI round 12) a new route that turns the car round while it is moving along
                // a route to the same goal that still works is not taken (the U-turn costs more
                // than the police near the old one): only a fresh goal or a stopped car turns round
                const D = this.driver, h = this.heading, old = D.pts;
                let keep = false;
                if (old && D.goalWhy === this.goal.why && D.goalAt && Math.hypot(D.goalAt.x - this.goal.x, D.goalAt.z - this.goal.z) < 30 && h && h.v > 5 && pts.length > 1 && !D.arrived) {
                    const a = pts[0], b = pts[1], c = car.group.position;
                    let k = 1; while (k < pts.length - 1 && Math.hypot(pts[k].x - c.x, pts[k].z - c.z) < 8) k++;
                    const dx = pts[k].x - c.x, dz = pts[k].z - c.z, l = Math.hypot(dx, dz) || 1;
                    void a; void b;
                    if ((dx * h.x + dz * h.z) / l < -0.3) { keep = true; this.stats.uturnsRefused = (this.stats.uturnsRefused || 0) + 1; }
                }
                if (!keep) { D.setRoute(pts); D.goalWhy = this.goal.why; D.goalAt = { x: this.goal.x, z: this.goal.z }; }
            }
        }
        // the car is driven here when the player is not aboard (setControls runs only for the player's car)
        if (this.aiDrives && g.vehicle !== car) this.drive(dt);
        // police close to a waiting car: move it, and tell the crew
        if (this.mode === 'wait') {
            const c = car.group.position, pol = g.police;
            let near = false;
            if (pol) for (const u of pol.units) if (u.car.group.position.distanceTo(c) < 40) near = true;
            if (near && g.realTime - (this.movedT || -99) > 20) this.relocate();
        }
        // the escape: plan again every few seconds, at once if a patrol car sits on the route
        if (this.mode === 'escape' && this.goal) {
            this.replanT -= dt;
            let onRoute = false;
            const pol = g.police, pts = this.driver.pts;
            if (pol && pts) for (const u of pol.units) {
                const p = u.car.group.position;
                for (let k = this.driver.wp; k < Math.min(pts.length, this.driver.wp + 4); k++) if (Math.hypot(pts[k].x - p.x, pts[k].z - p.z) < 25) onRoute = true;
            }
            const now = g.realTime;
            // a road block put up ahead (spikes across the road): round it at once
            const R = g.crimes && g.crimes.response, nb = R && R.blocks ? R.blocks.length : 0;
            if (nb > (this.blocksSeen || 0) && pts) {
                for (const b of R.blocks.slice(this.blocksSeen || 0)) for (let k = this.driver.wp; k < Math.min(pts.length, this.driver.wp + 6); k++) if (Math.hypot(pts[k].x - b.x, pts[k].z - b.z) < 60) onRoute = true;
                if (onRoute) { this.onRouteT = -99; this.stats.blocksAvoided = (this.stats.blocksAvoided || 0) + 1; }
            }
            this.blocksSeen = nb;
            if (onRoute && now - (this.onRouteT || -99) < 3) onRoute = false;          // (at most every 3 s for a patrol car on the route)
            const busy = this.driver.rev > 0 || this.driver.backT > 0 || this.driver.kT > 0 || this.driver.fwdT > 0;      // (not in the middle of backing out or a turn)
            if ((this.replanT <= 0 || onRoute) && !this.searching && !busy) { if (onRoute) this.onRouteT = now; this.replanT = onRoute ? 6 : 4; this.plan(this.goal.x, this.goal.z, this.goal.why); if (onRoute) this.say('driveBlock'); }
            // backed out twice and still stuck: a new route from the way the car now points
            if (this.driver.stats.revs >= (this.revsAt || 0) + 2 && !this.searching) { this.revsAt = this.driver.stats.revs; this.plan(this.goal.x, this.goal.z, this.goal.why); }
        }
    }
    drive(dt) {
        const car = this.car;
        if (!car) return;
        const pol = this.game.police;
        if (this.mode === 'wait' || this.mode === 'idle') { const c = car.controls; c.throttle = 0; c.brake = 1; c.handbrake = 1; c.steer = 0; return; }
        // (calm: in the switch car, unrecognised: at the limit, no overtaking, nothing to draw an eye)
        const r = this.driver.drive(car, dt, { chased: !!(pol && pol.wanted > 0) && !this.calm, calm: !!this.calm, stopR: this.mode === 'escape' ? 10 : 6 });
        if (r === 'arrived') { this.arrived = true; if (this.mode === 'move' || this.mode === 'pickup') this.mode = 'wait'; }
    }
    // A new pick-up away from the police (a kerb on a road 100 to 170 m off, the furthest from them).
    relocate() {
        const g = this.game, car = this.car, c = car.group.position, pol = g.police;
        const plan = g.world.plan;
        let best = null, bs = -1e9;
        for (let k = 0; k < 10; k++) {
            const a = k / 10 * Math.PI * 2, r = 100 + (k % 3) * 35;
            const nr = plan.nearestRoad(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, 60);
            if (!nr) continue;
            let s = 0;
            if (pol) for (const u of pol.units) { const q = u.car.group.position; s += Math.min(200, Math.hypot(q.x - nr.x, q.z - nr.z)); }
            const crew = this.squad.centroid();
            s -= Math.hypot(crew.x - nr.x, crew.z - nr.z) * 0.6;
            if (s > bs) { bs = s; best = { x: nr.x, z: nr.z }; }
        }
        if (!best) return false;
        this.movedT = g.realTime;
        this.stats.relocations++;
        this.mode = 'move';
        this.pickup = best;
        this.plan(best.x, best.z, 'pickup');
        this.say('carMoving');
        if (this.onMove) this.onMove(best);
        return true;
    }
    say(ev) { const m = this.squad.holder('driver'); if (m && m !== 'player') this.squad.say(m, ev, 1); }
    damage() { return this.car ? (this.car.damage || 0) - this.stats.damage0 : 0; }
}
