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
export class Driver {
    constructor(game, skill = 0.8) {
        this.game = game;
        this.skill = skill;
        this.pts = null; this.wp = 0;
        this.rev = 0; this.stuckT = 0;
        this.stats = { dist: 0, maxSpeed: 0, hits: 0, damage0: 0, revs: 0 };
    }
    setRoute(pts) {
        // keep going from the point of the new route nearest the car
        this.pts = pts; this.wp = pts.length > 1 ? 1 : 0;
        this.arrived = false;
    }
    // the point `L` metres ahead along the route from the car's place, and the angle of the next turn
    ahead(c, L) {
        const pts = this.pts;
        // move the index on past points behind the car
        while (this.wp < pts.length - 1) {
            const a = pts[this.wp - 1] || pts[0], b = pts[this.wp];
            const vx = b.x - a.x, vz = b.z - a.z, l2 = vx * vx + vz * vz || 1;
            const t = ((c.x - a.x) * vx + (c.z - a.z) * vz) / l2;
            if (t > 1 || Math.hypot(b.x - c.x, b.z - c.z) < 7) this.wp++; else break;
        }
        let px = c.x, pz = c.z, left = L, i = this.wp;
        let ox = pts[Math.max(0, i - 1)].x, oz = pts[Math.max(0, i - 1)].z;
        // the projection of the car on the current stretch
        { const a = pts[Math.max(0, i - 1)], b = pts[i]; const vx = b.x - a.x, vz = b.z - a.z, l2 = vx * vx + vz * vz || 1; const t = clamp(((c.x - a.x) * vx + (c.z - a.z) * vz) / l2, 0, 1); px = a.x + vx * t; pz = a.z + vz * t; ox = a.x; oz = a.z; }
        let dirx = 0, dirz = 1;
        while (i < pts.length) {
            const b = pts[i], d = Math.hypot(b.x - px, b.z - pz);
            if (d > 1e-3) { dirx = (b.x - px) / d; dirz = (b.z - pz) / d; }
            if (d >= left) { px += dirx * left; pz += dirz * left; left = 0; break; }
            left -= d; px = b.x; pz = b.z; i++;
        }
        void ox; void oz;
        // the next turn: the angle at the next route point within 70 m, and how far it is
        let turn = 0, turnD = 1e9;
        {
            let acc = Math.hypot(pts[this.wp].x - c.x, pts[this.wp].z - c.z);
            for (let k = this.wp; k < pts.length - 1 && acc < 80; k++) {
                const a = pts[k - 1] || { x: c.x, z: c.z }, b = pts[k], n = pts[k + 1];
                const a1 = Math.atan2(b.x - a.x, b.z - a.z), a2 = Math.atan2(n.x - b.x, n.z - b.z);
                const th = Math.abs(wrap(a2 - a1));
                if (th > 0.35) { turn = th; turnD = acc; break; }
                acc += Math.hypot(n.x - b.x, n.z - b.z);
            }
        }
        return { x: px, z: pz, dx: dirx, dz: dirz, turn, turnD, end: i >= pts.length };
    }
    // One frame at the wheel (writes car.controls). Returns 'arrived' at the end of the route.
    drive(car, dt, o = {}) {
        const g = this.game, ctl = car.controls, c = car.group.position;
        if (!this.pts || !this.pts.length) { ctl.throttle = 0; ctl.brake = 1; ctl.handbrake = 1; return null; }
        const v = car.forwardSpeed ? car.forwardSpeed() : car.speed;
        this.stats.maxSpeed = Math.max(this.stats.maxSpeed, v);
        this.stats.dist += Math.abs(v) * dt;
        const last = this.pts[this.pts.length - 1];
        const dEnd = Math.hypot(last.x - c.x, last.z - c.z);
        if (dEnd < (o.stopR || 8)) { this.arrived = true; ctl.throttle = 0; ctl.brake = 1; ctl.handbrake = Math.abs(v) < 2 ? 1 : 0; ctl.steer = 0; return 'arrived'; }
        const nr = g.world.plan.nearestRoad(c.x, c.z, 40);
        const cls = nr ? ROAD_BY_ID[nr.edge.cls] : ROAD_BY_ID[1];
        const L = 7 + Math.max(0, v) * 0.6;
        const A = this.ahead(c, L);
        // keep right: a lane's width to the right of the way the road goes (not in a lane, an alley)
        const keep = cls && cls.lanes > 0 && nr && nr.edge.cls !== 2 ? cls.laneW * (cls.lanes > 1 ? 1.0 : 0.55) : 0;
        // (the road net's lanes lie at (-dz, dx) times the offset from the middle: roadnet.js lane())
        let tx = A.x + (-A.dz) * keep, tz = A.z + A.dx * keep;
        // speed: the road's, a corner ahead, the end of the route
        const chase = !!o.chased;
        let vMax = Math.min(o.max || 36, cls.limit * (chase ? 1.7 : 1.15) * (0.8 + 0.25 * this.skill));
        if (A.turn > 0) {
            const vTurn = clamp(5 + 22 * Math.pow(1 - A.turn / Math.PI, 2.2), 5, vMax);
            vMax = Math.min(vMax, Math.sqrt(vTurn * vTurn + 2 * 6.5 * Math.max(0, A.turnD - 6)));
        }
        vMax = Math.min(vMax, Math.sqrt(4 + 2 * 5 * Math.max(0, dEnd - (o.stopR || 8))));
        // traffic and other cars ahead: slow behind, move over for one coming the other way
        const yaw = car.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
        let lat = 0, blocked = false;
        // overtaking: a few seconds on the other side of the road after being held up
        if (this.overT > 0 && !o.calm) { this.overT -= dt; lat -= keep * 2 + 1; }
        const look = (x, z, vx2, vz2, hd, police) => {
            const rx = x - c.x, rz = z - c.z;
            const fwd = rx * fx + rz * fz, side = rx * fz - rz * fx;
            if (fwd < 1 || fwd > 34 || Math.abs(side) > 3.2) return;
            const oncoming = Math.cos(hd - yaw) < -0.5;
            if (oncoming) { if (Math.abs(side) < 2.6) { lat += side > 0 ? 1.6 : -1.6; vMax = Math.min(vMax, Math.max(7, fwd * 0.6)); } }
            else if (police && fwd < 25 && Math.abs(side) < 2.4) { lat += side > 0 ? 2.4 : -2.4; vMax = Math.min(vMax, Math.max(8, fwd * 0.8)); }        // (round a patrol car, not behind it)
            else if (Math.abs(side) < 2.0 && !(this.overT > 0 && fwd > 6)) { const theirs = vx2 * fx + vz2 * fz; const lim = Math.max(0, theirs + (fwd - 7) * 0.9); if (lim < vMax) { vMax = lim; if (lim < 6) blocked = true; } }
        };
        const units = g.police ? g.police.units : null;
        if (g.traffic) for (const a of g.traffic.agents) { if ((a.x - c.x) ** 2 + (a.z - c.z) ** 2 < 1300) look(a.x, a.z, Math.sin(a.yaw) * (a.speed || 0), Math.cos(a.yaw) * (a.speed || 0), a.yaw, a.kind === 'police'); }
        for (const w of g.vehicles) { if (w === car || w.type !== 'car') continue; const p = w.group.position; if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < 1300) look(p.x, p.z, w.vel ? w.vel.x : 0, w.vel ? w.vel.z : 0, w.yaw || 0, !!(units && units.some((u) => u.car === w))); }
        // a patrol car alongside or closing in (within 12 m): away from it
        if (units) for (const u of units) {
            const p = u.car.group.position, rx = p.x - c.x, rz = p.z - c.z;
            if (rx * rx + rz * rz > 144) continue;
            const side = rx * fz - rz * fx;
            lat += side > 0 ? 1.4 : -1.4;
        }
        if (blocked && Math.abs(v) < 4 && !o.calm) { this.heldT = (this.heldT || 0) + dt; if (this.heldT > 1.1) { this.overT = 3; this.heldT = 0; this.stats.overtakes = (this.stats.overtakes || 0) + 1; } } else this.heldT = 0;
        if (lat) { tx += -fz * lat; tz += fx * lat; }
        let err = wrap(Math.atan2(tx - c.x, tz - c.z) - yaw);
        // walls: two probes
        const cols = g.world.colliders, pl = 8 + Math.max(0, v) * 0.45;
        const probe = (ang) => cols.raycast(c.x, c.y + 0.6, c.z, c.x + Math.sin(yaw + ang) * pl, c.y + 0.6, c.z + Math.cos(yaw + ang) * pl, 1.0);
        const f0 = probe(0);
        if (f0 < 1) { const l = probe(0.4), r = probe(-0.4); err += l > r ? 0.5 : -0.5; vMax = Math.min(vMax, 4 + f0 * pl * 0.8); }
        if (this.rev > 0) {
            this.rev -= dt;
            ctl.throttle = 0; ctl.brake = 1; ctl.handbrake = 0; ctl.steer = clamp(err * 1.6, -1, 1);
            return null;
        }
        // the way to go is well behind and the car is slow: a three-point turn (back with the
        // wheels one way, forward with them the other), not a full-lock grind against a kerb
        if (Math.abs(err) > 1.9 && Math.abs(v) < 5) {
            this.kT = (this.kT || 0) + dt;
            const ph = Math.floor(this.kT / 1.4) % 2;
            if (ph === 0) { ctl.throttle = 0; ctl.brake = 1; ctl.steer = err > 0 ? 1 : -1; }
            else { ctl.brake = 0; ctl.throttle = 0.7; ctl.steer = err > 0 ? -1 : 1; }
            ctl.handbrake = 0;
            this.stats.kturns = (this.stats.kturns || 0) + (this.kT < dt * 1.5 ? 1 : 0);
            return null;
        }
        this.kT = 0;
        ctl.steer = clamp(-err * 2.1, -1, 1);
        vMax *= 1 - Math.min(Math.abs(err), 1.2) / 2.2;
        ctl.throttle = v < vMax - 0.5 ? clamp((vMax - v) / 4, 0.35, 1) : 0;
        ctl.brake = v > vMax + 1.5 ? clamp((v - vMax) / 6, 0.2, 1) : 0;
        ctl.handbrake = 0;
        // stuck against something: back out, turning the other way
        if (Math.abs(v) < 0.8 && ctl.throttle > 0) { this.stuckT += dt; if (this.stuckT > 1.4) { this.stuckT = 0; this.rev = 1.6 + 0.4 * (this.stats.revs % 2); this.stats.revs++; } } else this.stuckT = 0;
        return null;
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
        if (pol) for (const u of pol.units) { const p = u.car.group.position; S.heat.push({ x: p.x, z: p.z, r: 110, w: 900 }); }
        const R = g.crimes && g.crimes.response;
        if (R && R.blocks) for (const b of R.blocks) S.blocks.push({ x: b.x, z: b.z });
        if (R && R.heli && R.heli.active) { /* the helicopter sees everything: no road is hidden from it */ }
        this.stats.routeHeat = S.heat.length;
        const ok = S.begin(c.x, c.z, x, z, true, Math.sin(car.yaw), Math.cos(car.yaw));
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
                this.driver.setRoute(st === 'done' ? this.search.points([]) : [{ x: this.goal.x, z: this.goal.z }]);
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
            if ((this.replanT <= 0 || onRoute) && !this.searching) { if (onRoute) this.onRouteT = now; this.replanT = onRoute ? 6 : 4; this.plan(this.goal.x, this.goal.z, this.goal.why); if (onRoute) this.say('driveBlock'); }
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
