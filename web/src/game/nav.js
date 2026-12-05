// Waypoints and directions: a destination, the route to it along the roads, how far it
// is, which way to turn next, and what shows it in the world (a beam at the destination,
// chevrons on the road ahead).
//
// The API other code uses (game.nav):
//
//   setWaypoint(x, z, label = 'Waypoint', opts = {})   set the destination; returns the
//        distance by road in metres. opts: objective (true: the target of a mission or
//        an activity, drawn gold, kept apart from the waypoint the player sets on the
//        map), radius (how close counts as arrived, 14 m), beam (false: no beam in the
//        world), quiet (true: no notification), onArrive (called once, on arrival).
//   clear(which)       remove the destination: 'objective', 'player', or both when
//        nothing is named.
//   routeTo(x, z)      the distance by road from the player to a point, in metres. It
//        asks only: nothing is set or drawn.
//   onArrive(cb)       cb({ x, z, label, objective }) every time the player arrives at
//        a destination; returns a function that removes the listener.
//   target, distance, turn, path, index      what is set and where the player is on it.
//
// The player's own waypoint and an objective can both be set; the guidance follows the
// player's waypoint while there is one, and goes back to the objective when it is
// reached or cleared. Arriving clears the destination.
//
// The route is found on the road plan (plan.nodes, plan.edges: the whole map, loaded or
// not) with A*; the search is spread over frames (BUDGET nodes a frame), so a long route
// never costs a frame. An edge with `oneway` (1: only from a to b, -1: only from b to a)
// is respected while driving and ignored on foot.

import * as THREE from 'three';
import { ROAD_BY_ID, DISTRICTS, HIGHWAYS, ROAD } from '../world/plan.js';
import { streetName } from '../data/miami.js';
import { CITYMAP } from '../core/city.js';

const BUDGET = 500;                 // nodes expanded per frame while a route is searched
// Cost per metre by road class (ROAD_BY_ID order: avenue street lane rural highway dirt
// residential): avenues and highways preferred a little, lanes and dirt tracks avoided. None
// below 0.9, the factor of the heuristic in relax(), so A* still finds the shortest route.
const CLASS_COST = [0.9, 1, 1.18, 1.0, 0.9, 1.35, 1.08];
const CHEVRONS = 26, CHEV_GAP = 8;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export function fmtDist(m, mph = false) {
    if (!(m >= 0)) return '';
    if (mph) {
        const ft = m * 3.28084;
        if (ft < 1000) return `${Math.max(50, Math.round(ft / 50) * 50)} ft`;
        const mi = m / 1609.344;
        return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
    }
    if (m < 1000) return `${m < 95 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50} m`;
    return `${m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)} km`;
}

// A* over the plan's junctions that can be stepped a few nodes at a time.
export class RouteSearch {
    constructor(plan) {
        this.plan = plan;
        this.size(plan.nodes.length);
        this.state = 'idle';
    }
    size(n) {
        this.n = n;
        this.g = new Float32Array(n + 1);
        this.came = new Int32Array(n + 1);
        this.mark = new Uint32Array(n + 1);        // generation in which g[] was set
        this.shut = new Uint32Array(n + 1);        // generation in which the node was closed
        this.heapN = new Int32Array(n * 4 + 16);
        this.heapF = new Float32Array(n * 4 + 16);
        this.gen = 0;
    }
    push(node, f) {
        let i = this.hn++;
        if (i >= this.heapN.length) { this.hn--; return; }
        const N = this.heapN, F = this.heapF;
        while (i > 0) {
            const p = (i - 1) >> 1;
            if (F[p] <= f) break;
            N[i] = N[p]; F[i] = F[p]; i = p;
        }
        N[i] = node; F[i] = f;
    }
    pop() {
        const N = this.heapN, F = this.heapF;
        const top = N[0];
        const n = --this.hn;
        if (n > 0) {
            const node = N[n], f = F[n];
            let i = 0;
            for (;;) {
                let c = i * 2 + 1;
                if (c >= n) break;
                if (c + 1 < n && F[c + 1] < F[c]) c++;
                if (F[c] >= f) break;
                N[i] = N[c]; F[i] = F[c]; i = c;
            }
            N[i] = node; F[i] = f;
        }
        return top;
    }
    relax(node, g, from) {
        if (this.mark[node] === this.gen && this.g[node] <= g) return;
        this.mark[node] = this.gen; this.g[node] = g; this.came[node] = from;
        let h = 0;
        if (node < this.n) { const nd = this.plan.nodes[node]; h = Math.hypot(nd.x - this.tx, nd.z - this.tz) * 0.9; }
        this.push(node, g + h);
    }
    // From (sx, sz) to (tx, tz). False when there is no road near one of them.
    // hx, hz: the way a car is facing (a unit vector): the end of its road that lies
    // behind it costs 90 m more, so a car is not turned round for a few metres' gain.
    // (round 22) sy: the height the start is at (the road at that height is where the route starts: a deck, or the street under it)
    begin(sx, sz, tx, tz, driving, hx = 0, hz = 0, sy = NaN) {
        const plan = this.plan;
        if (plan.nodes.length !== this.n) this.size(plan.nodes.length);      // the plan grew
        this.state = 'idle';
        const a = sy === sy ? plan.nearestRoadAt(sx, sz, sy, 700) : plan.nearestRoad(sx, sz, 700), b = plan.nearestRoad(tx, tz, 700);
        if (!a || !b) return false;
        this.gen++; this.hn = 0;
        this.sx = sx; this.sz = sz; this.tx = tx; this.tz = tz;
        this.from = a; this.to = b; this.driving = driving;
        this.direct = false;
        const e = a.edge, ow = driving ? (e.oneway || 0) : 0;
        if (e === b.edge && (ow === 0 || (ow > 0) === (b.t >= a.t))) {
            // both on one stretch of road: straight along it
            this.direct = true; this.state = 'done';
            return true;
        }
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const facing = ((B.x - A.x) * hx + (B.z - A.z) * hz) / (e.len || 1);        // > 0: towards b
        if (ow >= 0) this.relax(e.b, a.dist + (1 - a.t) * e.len + (facing < -0.3 ? 90 : 0), -1);
        if (ow <= 0) this.relax(e.a, a.dist + a.t * e.len + (facing > 0.3 ? 90 : 0), -1);
        this.state = 'busy';
        return true;
    }
    // Expand up to `budget` nodes. Returns 'busy', 'done' or 'fail'.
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
            // the last stretch: along the destination's road to the destination
            if (cur === ge.a && gow >= 0) this.relax(N, g + this.to.t * ge.len + this.to.dist, cur);
            if (cur === ge.b && gow <= 0) this.relax(N, g + (1 - this.to.t) * ge.len + this.to.dist, cur);
            const list = nodes[cur].edges;
            for (let k = 0; k < list.length; k++) {
                const e = edges[list[k]];
                const fwd = e.a === cur, nb = fwd ? e.b : e.a;
                if (this.driving && e.oneway && (e.oneway > 0) !== fwd) continue;
                if (this.shut[nb] === this.gen) continue;
                this.relax(nb, g + e.len * (CLASS_COST[e.cls] ?? 1), cur);
            }
        }
        return this.state;
    }
    // The route as points: where the player meets the road, the junctions where the
    // route turns, the point of the road nearest the destination, the destination.
    points(out = []) {
        out.length = 0;
        const nodes = this.plan.nodes;
        // (round 22: y, the road's height at the point where it is known: a junction of the route; the arrows on the road keep to that level)
        const add = (x, z, y) => {
            const n = out.length;
            if (n && Math.hypot(out[n - 1].x - x, out[n - 1].z - z) < 0.5) return;
            if (n >= 2) {
                // a point in a straight line with the two before it replaces the last
                const a = out[n - 2], b = out[n - 1];
                const ux = b.x - a.x, uz = b.z - a.z, vx = x - b.x, vz = z - b.z;
                const cr = ux * vz - uz * vx, dt = ux * vx + uz * vz;
                if (dt > 0 && Math.abs(cr) < 0.08 * Math.hypot(ux, uz) * Math.hypot(vx, vz)) { b.x = x; b.z = z; b.y = y; return; }
            }
            out.push({ x, z, y });
        };
        add(this.from.x, this.from.z);
        if (!this.direct) {
            const ids = [];
            let c = this.came[this.n];
            while (c >= 0 && ids.length < 5000) { ids.push(c); c = this.came[c]; }
            for (let i = ids.length - 1; i >= 0; i--) add(nodes[ids[i]].x, nodes[ids[i]].z, nodes[ids[i]].y);
        }
        add(this.to.x, this.to.z);
        if (this.to.dist > 6) add(this.tx, this.tz);
        return out;
    }
}

export class Nav {
    constructor(game) {
        this.game = game;
        this.plan = game.world.plan;
        this.search = new RouteSearch(this.plan);
        this.query = new RouteSearch(this.plan);      // routeTo(): asked and answered at once
        this.waypoint = null;        // the player's (or a script's) destination
        this.objective = null;       // a mission's or an activity's
        this.target = null;          // the one the guidance follows
        this.path = [];              // points of the route, the first where the player met the road
        this.cum = [];               // metres from each point to the end
        this.index = 0;              // the stretch of the path the player is on
        this.distance = 0;           // metres left by road (straight-line until a route is found)
        this.total = 0;
        this.turn = { dir: 'none', dist: 0, text: '' };
        this.off = 0; this.wrong = 0; this.since = 99; this.pending = false; this.searching = false;
        this.version = 0;            // changes whenever the path does (the maps redraw their line)
        this.listeners = [];
        this.sx = 0; this.sz = 0;
        this.makeVisuals();
        this.warm();
    }

    // Run the search a few times behind the loading screen: the first searches of a page
    // run in the browser's slow first tier and cost a long frame (measured: 5-10 ms for the
    // first three, 0.1-0.2 ms after), so the player's first waypoint would hitch.
    warm() {
        const nodes = this.plan.nodes, q = this.query;
        if (!nodes || nodes.length < 2) return;
        const pts = [];
        for (let k = 0; k < 6; k++) {
            const a = nodes[(k * 7919) % nodes.length], b = nodes[(k * 104729 + nodes.length >> 1) % nodes.length];
            try { if (q.begin(a.x + 3, a.z + 3, b.x, b.z, k % 2 === 0, 1, 0) && q.step(60000) === 'done') q.points(pts); } catch (e) { return; }
        }
        q.state = 'idle';
    }

    // ------------------------------------------------------------------ the API
    setWaypoint(x, z, label = 'Waypoint', opts = {}) {
        const t = { x, z, label: label || 'Waypoint', objective: !!opts.objective, radius: opts.radius || 14, beam: opts.beam !== false, onArrive: opts.onArrive || null, color: opts.color || null };
        if (t.objective) this.objective = t; else this.waypoint = t;
        this.pick();
        const g = this.game;
        if (!opts.quiet && g.ui && g.ui.toast && this.target === t) g.ui.toast(`Route set: ${t.label}`, { kind: 'nav', icon: 'pin', key: 'nav', secs: 2.5 });
        return this.target === t ? this.distance : this.routeTo(x, z);
    }
    clear(which) {
        if (!which || which === 'player' || which === 'waypoint') this.waypoint = null;
        if (!which || which === 'objective') this.objective = null;
        this.pick();
    }
    routeTo(x, z) {
        const p = this.game.playerPos(), q = this.query;
        const straight = Math.hypot(x - p.x, z - p.z);
        if (!q.begin(p.x, p.z, x, z, this.driving(), 0, 0, p.y)) return straight;
        // (bounded: a route across the whole map is a few thousand junctions)
        if (q.step(60000) !== 'done') return straight * 1.3;
        return length(q.points(this._qp || (this._qp = [])));
    }
    // Go on with a search while update() is not called (the game is paused and the big map
    // is open): true when the route was found just now.
    pump(budget = BUDGET) {
        if (!this.searching || !this.target) return false;
        if (this.search.step(budget) === 'busy') return false;
        this.finish();
        return true;
    }
    onArrive(cb) {
        this.listeners.push(cb);
        return () => { const i = this.listeners.indexOf(cb); if (i >= 0) this.listeners.splice(i, 1); };
    }

    // ------------------------------------------------------------------ inside
    driving() { const g = this.game; return g.mode === 'drive' && !!g.vehicle && g.vehicle.type !== 'plane' && g.vehicle.type !== 'heli' && g.vehicle.type !== 'boat'; }

    // Which destination is followed changed: start again from here.
    pick() {
        const t = this.waypoint || this.objective;
        if (t === this.target) return;
        this.target = t;
        this.path.length = 0; this.cum.length = 0; this.index = 0; this.version++;
        this.turn.dir = 'none'; this.turn.text = ''; this.turn.dist = 0;
        this.searching = false;
        if (!t) { this.distance = 0; this.hideVisuals(); return; }
        const p = this.game.playerPos();
        this.distance = Math.hypot(t.x - p.x, t.z - p.z);
        // a short route is found at once (so setWaypoint can return its length), a long
        // one over the next frames
        this.start();
        if (this.searching && this.search.step(1500) !== 'busy') this.finish();
    }

    start() {
        const t = this.target, p = this.game.playerPos();
        this.since = 0; this.pending = false; this.off = 0; this.wrong = 0;
        this.sx = p.x; this.sz = p.z;
        const plane = this.game.vehicle && (this.game.vehicle.type === 'plane' || this.game.vehicle.type === 'heli' || this.game.vehicle.type === 'boat') && this.game.mode === 'drive';
        const drv = this.driving(), yaw = drv ? this.game.vehicle.yaw : 0;
        if (plane || !this.search.begin(p.x, p.z, t.x, t.z, drv, drv ? Math.sin(yaw) : 0, drv ? Math.cos(yaw) : 0, p.y)) {
            // no road (at sea, in the air): as the crow flies
            this.searching = false;
            this.setPath([{ x: p.x, z: p.z }, { x: t.x, z: t.z }]);
            return;
        }
        this.searching = true;
    }
    finish() {
        this.searching = false;
        const st = this.search.state;
        if (st === 'done') this.setPath(this.search.points([]));
        else { const p = this.game.playerPos(), t = this.target; this.setPath([{ x: p.x, z: p.z }, { x: t.x, z: t.z }]); }
    }
    setPath(pts) {
        this.path = pts;
        const n = pts.length;
        this.cum.length = n;
        this.cum[n - 1] = 0;
        for (let i = n - 2; i >= 0; i--) this.cum[i] = this.cum[i + 1] + Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
        this.total = this.cum[0] || 0;
        this.index = 0;
        this.version++;
        this.chevAt = -1e9;
        this.follow(this.game.playerPos());
    }

    // Where the player is along the path: the stretch, how far off it, what is left.
    follow(p) {
        const pts = this.path, n = pts.length;
        if (n < 2) { this.offDist = 0; return; }
        let best = 1e18, bi = this.index, bt = 0;
        const i0 = Math.max(0, this.index - 1), i1 = Math.min(n - 2, this.index + 3);
        for (let i = i0; i <= i1; i++) {
            const a = pts[i], b = pts[i + 1];
            const ux = b.x - a.x, uz = b.z - a.z, l2 = ux * ux + uz * uz;
            let t = l2 > 1e-6 ? ((p.x - a.x) * ux + (p.z - a.z) * uz) / l2 : 0;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const dx = a.x + ux * t - p.x, dz = a.z + uz * t - p.z, d = dx * dx + dz * dz;
            if (d < best - 0.01) { best = d; bi = i; bt = t; }
        }
        this.index = bi; this.along = bt;
        this.offDist = Math.sqrt(best);
        const a = pts[bi], b = pts[bi + 1];
        const seg = Math.hypot(b.x - a.x, b.z - a.z);
        this.distance = this.cum[bi + 1] + seg * (1 - bt) + (n === 2 && this.offDist > 10 ? 0 : this.offDist);
        // the next turn: the first corner ahead that is more than a bend
        const turn = this.turn;
        let d = seg * (1 - bt), dir = 'arrive';
        for (let i = bi + 1; i < n - 1; i++) {
            const c = pts[i + 1], m = pts[i], o = pts[i - 1];
            const ux = m.x - o.x, uz = m.z - o.z, vx = c.x - m.x, vz = c.z - m.z;
            const ang = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);     // positive: to the right
            if (Math.abs(ang) > 0.45) { dir = Math.abs(ang) > 2.6 ? 'uturn' : ang > 0 ? 'right' : 'left'; break; }
            d += Math.hypot(vx, vz);
        }
        turn.dir = dir; turn.dist = d;
        // facing the wrong way on the first stretch: turn round
        this.heading = Math.atan2(b.x - a.x, b.z - a.z);
    }

    update(dt, game) {
        const t = this.target;
        if (!t) return;
        const p = game.playerPos();
        // arrived?
        const dx = t.x - p.x, dz = t.z - p.z;
        if (dx * dx + dz * dz < t.radius * t.radius) { this.arrive(t); return; }
        this.since += dt;
        if (this.searching) { if (this.search.step(BUDGET) !== 'busy') this.finish(); }
        else {
            this.follow(p);
            // off the route, or driving away from it: a new one from here (not more often
            // than every second and a half)
            const drv = this.driving();
            this.off = this.offDist > (drv ? 32 : 45) ? this.off + dt : 0;
            let away = false;
            if (drv && this.path.length > 1 && game.vehicle.speed > 4) {
                const v = game.vehicle;
                away = Math.cos(v.yaw - this.heading) < -0.5;
            }
            this.wrong = away ? this.wrong + dt : 0;
            const modeChanged = this.wasDriving !== undefined && this.wasDriving !== drv;
            this.wasDriving = drv;
            if ((this.off > 0.8 || this.wrong > 2.5 || modeChanged || this.pending) && this.since > 1.5) this.start();
        }
        this.updateText(game);
        this.updateVisuals(game, p);
    }

    updateText(game) {
        const turn = this.turn, mph = !!game.settings.mph;
        // (the text changes only when the rounded distance does)
        const d = turn.dist;
        const step = d < 95 ? 10 : d < 1000 ? 50 : 100;
        const key = turn.dir + Math.round(d / step) * step + (this.wrong > 1 ? 'w' : '') + (mph ? 'i' : '');
        if (key === this.turnKey) return;
        this.turnKey = key;
        const far = fmtDist(d, mph);
        if (this.wrong > 1 && this.driving()) { turn.icon = 'uturn'; turn.text = 'Turn round when you can'; }
        else if (turn.dir === 'left') { turn.icon = 'left'; turn.text = d < 25 ? 'Turn left now' : `Turn left in ${far}`; }
        else if (turn.dir === 'right') { turn.icon = 'right'; turn.text = d < 25 ? 'Turn right now' : `Turn right in ${far}`; }
        else if (turn.dir === 'uturn') { turn.icon = 'uturn'; turn.text = `Turn round in ${far}`; }
        else if (turn.dir === 'arrive') { turn.icon = d < 60 ? 'flag' : 'straight'; turn.text = d < 60 ? 'Destination ahead' : `Continue ${far}`; }
        else { turn.icon = 'straight'; turn.text = ''; }
    }

    arrive(t) {
        const g = this.game;
        if (t === this.waypoint) this.waypoint = null;
        if (t === this.objective) this.objective = null;
        const info = { x: t.x, z: t.z, label: t.label, objective: t.objective };
        // the HUD says "Arrived" for a few seconds (ui.setNav reads these)
        this.arrivedLabel = t.label; this.arrivedUntil = performance.now() + 3000;
        this.pick();
        if (t.onArrive) { try { t.onArrive(info); } catch (e) { console.error(e); } }
        for (const cb of this.listeners.slice()) { try { cb(info); } catch (e) { console.error(e); } }
        if (!t.objective && g.ui && g.ui.toast) { g.ui.toast(`Arrived: ${t.label}`, { kind: 'good', icon: 'flag', key: 'nav', secs: 3 }); if (g.audio) g.audio.beep(2); }
    }

    // ------------------------------------------------------------------ in the world
    makeVisuals() {
        const scene = this.game.scene;
        // the beam: a tall soft column that can be seen from far, and fades close up
        this.beamMat = new THREE.ShaderMaterial({
            uniforms: { uColor: { value: new THREE.Color(0xff4fa3) }, uK: { value: 0.5 }, uTime: { value: 0 } },
            vertexShader: 'varying float vH; varying float vD; void main(){ vH = position.y / 420.0; vec4 wp = modelMatrix * vec4(position, 1.0); vD = distance(wp.xz, cameraPosition.xz); gl_Position = projectionMatrix * viewMatrix * wp; }',
            fragmentShader: 'uniform vec3 uColor; uniform float uK; uniform float uTime; varying float vH; varying float vD; void main(){ float a = (1.0 - vH) * (0.55 + 0.45 * (1.0 - vH)) * smoothstep(10.0, 45.0, vD) * uK * (0.85 + 0.15 * sin(uTime * 3.0 - vH * 40.0)); gl_FragColor = vec4(uColor * a, 1.0); }',
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
        });
        this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 420, 16, 1, true).translate(0, 210, 0), this.beamMat);
        this.beam.visible = false; this.beam.frustumCulled = false; this.beam.renderOrder = 3;
        scene.add(this.beam);
        this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 6, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4fa3, toneMapped: false, transparent: true, opacity: 0.9, fog: false }));
        this.ring.visible = false;
        scene.add(this.ring);
        // chevrons on the road ahead: one instanced mesh, placed again every few metres
        const s = new THREE.Shape();
        s.moveTo(0, 0.9); s.lineTo(0.95, -0.25); s.lineTo(0.95, -0.9); s.lineTo(0, 0.25); s.lineTo(-0.95, -0.9); s.lineTo(-0.95, -0.25); s.closePath();
        const geo = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI);      // flat, pointing along +z
        this.chevMat = new THREE.MeshBasicMaterial({ color: 0x3fe0d0, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
        this.chev = new THREE.InstancedMesh(geo, this.chevMat, CHEVRONS);
        this.chev.frustumCulled = false; this.chev.visible = false; this.chev.renderOrder = 2;
        this.chev.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < CHEVRONS; i++) this.chev.setMatrixAt(i, ZERO);
        scene.add(this.chev);
        this.chevAt = -1e9;
    }
    hideVisuals() { this.beam.visible = false; this.ring.visible = false; this.chev.visible = false; }

    updateVisuals(game, p) {
        const t = this.target, world = game.world;
        const show = t.beam;
        this.beam.visible = show; this.ring.visible = show;
        if (show) {
            if (this.beamFor !== t) {
                this.beamFor = t;
                const y = Math.max(world.groundAt(t.x, t.z, 1e9), world.waterLevelAt ? world.waterLevelAt(t.x, t.z) : 0);
                this.beam.position.set(t.x, y, t.z); this.ring.position.set(t.x, y + 0.25, t.z);
                const col = t.color || (t.objective ? 0xffc23a : 0xff4fa3);
                this.beamMat.uniforms.uColor.value.set(col); this.ring.material.color.set(col);
            }
            // wider with distance, so it is still a line on the horizon a kilometre away
            const d = Math.hypot(t.x - p.x, t.z - p.z);
            const r = Math.min(9, Math.max(1.1, d * 0.006));
            this.beam.scale.set(r, 1, r);
            this.ring.scale.setScalar(Math.max(t.radius * 0.5, 2.5) * (0.92 + 0.08 * Math.sin(game.realTime * 4)));
            this.beamMat.uniforms.uTime.value = game.realTime;
            this.beamMat.uniforms.uK.value = 0.55 - 0.25 * (world.sky ? world.sky.dusk || 0 : 0);
        }
        // chevrons: only when driving a route along roads, and only moved when the
        // player has covered a few metres of it
        const on = game.settings.navChevrons !== false && this.driving() && this.path.length > 1 && !this.searching;
        if (!on) { this.chev.visible = false; this.chevAt = -1e9; return; }
        const done = this.total - this.distance;
        if (Math.abs(done - this.chevAt) < 3 && this.chev.visible) return;
        this.chevAt = done;
        this.placeChevrons(game);
    }

    placeChevrons(game) {
        const pts = this.path, n = pts.length, world = game.world, wp = game.weapons;
        let i = this.index, a = pts[i], b = pts[i + 1];
        let seg = Math.hypot(b.x - a.x, b.z - a.z);
        let s = seg * this.along + 9;            // metres along the current stretch
        let k = 0;
        for (; k < CHEVRONS; k++) {
            while (s > seg && i < n - 2) { s -= seg; i++; a = pts[i]; b = pts[i + 1]; seg = Math.hypot(b.x - a.x, b.z - a.z); }
            if (s > seg) break;
            const ux = (b.x - a.x) / (seg || 1), uz = (b.z - a.z) / (seg || 1);
            // in the right-hand lane
            const x = a.x + ux * s - uz * 1.7, z = a.z + uz * s + ux * 1.7;
            // (round 22: on the route's own level where a deck passes over it; elsewhere as before)
            const hy = CITYMAP && a.y !== undefined && b.y !== undefined ? a.y + (b.y - a.y) * (s / (seg || 1)) + 1.5 : 1e9;
            const y = (hy < 1e8 ? world.groundAt(x, z, hy) : wp && wp.surfaceY ? wp.surfaceY(x, z, 1e9) : world.groundAt(x, z, 1e9)) + 0.06;
            _q.setFromAxisAngle(_up, Math.atan2(ux, uz));
            const sc = 0.62 * (1 - k / (CHEVRONS * 1.6));
            _m.compose(_p.set(x, y, z), _q, _s.set(sc, 1, sc));
            this.chev.setMatrixAt(k, _m);
            s += CHEV_GAP;
        }
        for (let j = k; j < CHEVRONS; j++) this.chev.setMatrixAt(j, ZERO);
        this.chev.instanceMatrix.needsUpdate = true;
        this.chev.visible = k > 0;
    }

    // The name of the street at a point ('' off the roads). The plan has no names of
    // its own: east-west streets are numbered, north-south ones are named.
    streetAt(x, z) {
        const nr = this.plan.nearestRoad(x, z, 40);
        if (!nr) return '';
        const e = nr.edge, A = this.plan.nodes[e.a];
        if (e === this._se) return this._sn;
        this._se = e;
        if (e.miami) return (this._sn = e.name || '');        // (the Miami quarter's streets have their real names)
        // (Miami's names: I-95, Florida's Turnpike, Miracle Mile, Miami's numbered grid ...: data/miami.js)
        try { this._sn = streetName(this.plan, e, DISTRICTS, HIGHWAYS, ROAD); } catch (err) { this._sn = ''; }
        if (!this._sn) {
            if (e.ew) { const n = A.gj + 1, t = n % 100, o = t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th', 'th'][n % 10]; this._sn = `${n}${o} Street`; }
            else this._sn = `${STREET_A[A.gi % STREET_A.length]} ${STREET_B[Math.floor(A.gi / STREET_A.length) % STREET_B.length]}`;
        }
        return this._sn;
    }

    // ------------------------------------------------------------------ for the maps
    blips(out) {
        const w = this.waypoint, o = this.objective;
        if (w) out.push({ x: w.x, z: w.z, color: '#ff4fa3', size: 6, edge: true, cat: 'waypoint', icon: 'pin', label: w.label, kind: w.objective ? 'objective' : 'your waypoint', nav: true });
        if (o && o.beam) out.push({ x: o.x, z: o.z, color: '#ffc23a', size: 6, edge: true, cat: 'objective', icon: 'flag', label: o.label, kind: 'objective', nav: true });
    }
    // The nearest of a list of places ({x, z}) by straight line.
    nearest(list) {
        const p = this.game.playerPos();
        let best = null, bd = 1e18;
        for (const s of list || []) { const d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2; if (d < bd) { bd = d; best = s; } }
        return best;
    }
}

function length(pts) {
    let d = 0;
    for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    return d;
}
const STREET_A = ['Meridian', 'Harbor', 'Pier', 'Sunset', 'Ridge', 'Mill', 'Dock', 'Coral', 'Palm', 'Anchor', 'Gull', 'Tide', 'Lantern'];
const STREET_B = ['Avenue', 'Way', 'Drive', 'Row', 'Parade', 'Road', 'Boulevard'];
void ROAD_BY_ID;
