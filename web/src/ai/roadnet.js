// The road network as the traffic sees it: lanes along each street, the signal phase
// of every junction, paths through junctions, and route finding for the police.

import { ROAD_BY_ID } from '../world/plan.js';

export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// Signal cycle in seconds: north-south green, amber, all red, east-west green, amber, all red.
const CYCLE = [15, 3, 1.5, 15, 3, 1.5];
const CYCLE_LEN = CYCLE.reduce((a, b) => a + b, 0);

export class RoadNet {
    constructor(plan) {
        this.plan = plan;
        this.nodes = plan.nodes;
        this.edges = plan.edges;
        this.time = 0;
        this.pickDir = 1;
    }

    update(dt) { this.time += dt; }

    // 0 red, 1 amber, 2 green for traffic arriving on arm `arm` of node n.
    light(n, arm) {
        if (!n.signal) return 2;
        const t = (this.time + n.phaseOffset * 9.3) % CYCLE_LEN;
        let acc = 0, ph = 0;
        for (; ph < CYCLE.length; ph++) { acc += CYCLE[ph]; if (t < acc) break; }
        const ns = arm === 0 || arm === 2;
        if (ph === 0) return ns ? 2 : 0;
        if (ph === 1) return ns ? 1 : 0;
        if (ph === 3) return ns ? 0 : 2;
        if (ph === 4) return ns ? 0 : 1;
        return 0;
    }
    // Pedestrians may cross arm `arm` when the cars on that arm are held at red.
    walk(n, arm) {
        if (!n.signal) return true;
        return this.light(n, arm) === 0 && this.light(n, (arm + 1) % 4) !== 0;
    }

    armOf(n, edgeId) { for (let k = 0; k < 4; k++) if (n.arms[k] === edgeId) return k; return -1; }

    // Lane geometry of edge e travelled in direction dir (+1 a->b, -1 b->a), lane index.
    // Returns start node, end node, unit direction, right vector and lane offset.
    lane(e, dir, lane) {
        const A = this.nodes[e.a], B = this.nodes[e.b];
        const S = dir > 0 ? A : B, E = dir > 0 ? B : A;
        const dx = (E.x - S.x) / e.len, dz = (E.z - S.z) / e.len;
        const cls = ROAD_BY_ID[e.cls];
        const off = (lane + 0.5) * cls.laneW;
        return { S, E, dx, dz, rx: -dz, rz: dx, off, cls };
    }
    // Where along an edge (from its start node, in travel direction) driving begins and ends.
    span(e, dir) {
        const A = this.nodes[e.a], B = this.nodes[e.b];
        const S = dir > 0 ? A : B, E = dir > 0 ? B : A;
        const hs = S.junction ? (e.ew ? S.hx : S.hz) + 0.6 : 0;
        const he = E.junction ? (e.ew ? E.hx : E.hz) + 0.6 : 0;
        return [hs, e.len - he];
    }
    // the same as span(e, dir)[0] and [1], without making an array (the traffic asks every frame)
    spanStart(e, dir) { const S = this.nodes[dir > 0 ? e.a : e.b]; return S.junction ? (e.ew ? S.hx : S.hz) + 0.6 : 0; }
    spanEnd(e, dir) { const E = this.nodes[dir > 0 ? e.b : e.a]; return e.len - (E.junction ? (e.ew ? E.hx : E.hz) + 0.6 : 0); }
    // (no object made: this runs for every car every frame)
    pointOn(e, dir, lane, s, out) {
        const A = this.nodes[e.a], B = this.nodes[e.b];
        const S = dir > 0 ? A : B, E = dir > 0 ? B : A;
        const dx = (E.x - S.x) / e.len, dz = (E.z - S.z) / e.len;
        const off = (lane + 0.5) * ROAD_BY_ID[e.cls].laneW;
        out.x = S.x + dx * s - dz * off;
        out.z = S.z + dz * s + dx * off;
        out.y = this.plan.edgeHeight(e, dir > 0 ? s / e.len : 1 - s / e.len);
        out.yaw = Math.atan2(dx, dz);
        return out;
    }
    laneOff(e, lane) { return (lane + 0.5) * ROAD_BY_ID[e.cls].laneW; }

    // Choose where to go at the end node: returns {edge, dir} (never straight back unless dead end).
    nextEdge(e, dir, rnd) {
        const E = this.nodes[dir > 0 ? e.b : e.a];
        const opts = [];
        for (const ei of E.edges) {
            if (ei === e.id) continue;
            const ne = this.edges[ei];
            opts.push({ edge: ne, dir: ne.a === E.id ? 1 : -1 });
        }
        if (!opts.length) return { edge: e, dir: -dir };
        // one-way streets (the Miami quarter's: oneway 1 only from a to b, -1 only from b to a)
        // are not entered against their way, unless there is no other way out
        if (opts.some((o) => o.edge.oneway)) {
            const ok = opts.filter((o) => !o.edge.oneway || (o.edge.oneway > 0) === (o.dir > 0));
            if (ok.length) opts.length = 0, opts.push(...ok);
        }
        // prefer going straight on a little
        const arrive = this.armOf(E, e.id);
        let pick = opts[Math.floor(rnd * opts.length) % opts.length];
        if (rnd < 0.45) {
            const straight = opts.find((o) => this.armOf(E, o.edge.id) === (arrive + 2) % 4);
            if (straight) pick = straight;
        }
        return pick;
    }

    // (round 20) The same choice as nextEdge(), with nothing made: the edge's id is returned and its direction left in
    // this.pickDir (the traffic asks at every junction a car comes to). An edge not to take (avoid) is skipped when
    // there is another.
    pickNext(e, dir, rnd, avoid = -1) {
        const E = this.nodes[dir > 0 ? e.b : e.a], es = E.edges, edges = this.edges;
        // one-way streets are not entered against their way, unless there is no other way out
        let n = 0, nOk = 0;
        for (let k = 0; k < es.length; k++) { const ei = es[k]; if (ei === e.id) continue; n++; const ne = edges[ei]; if (!ne.oneway || (ne.oneway > 0) === (ne.a === E.id)) nOk++; }
        if (!n) { this.pickDir = -dir; return e.id; }
        const strict = nOk > 0 && nOk < n, count = strict ? nOk : n;
        const arrive = this.armOf(E, e.id);
        let pick = -1, straight = -1, alt = -1, want = Math.floor(rnd * count) % count, i = 0;
        for (let k = 0; k < es.length; k++) {
            const ei = es[k]; if (ei === e.id) continue;
            const ne = edges[ei];
            if (strict && ne.oneway && (ne.oneway > 0) !== (ne.a === E.id)) continue;
            if (i === want) pick = ei;
            if (ei !== avoid && alt < 0) alt = ei;
            if (straight < 0 && this.armOf(E, ei) === (arrive + 2) % 4) straight = ei;
            i++;
        }
        // prefer going straight on a little
        if (rnd < 0.45 && straight >= 0) pick = straight;
        if (pick === avoid && alt >= 0) pick = alt;
        this.pickDir = edges[pick].a === E.id ? 1 : -1;
        return pick;
    }

    // A* over the junctions from node a to node b; returns a list of node ids.
    route(a, b, maxNodes = 4000) {
        if (a === b) return [a];
        const nodes = this.nodes;
        const open = new Map([[a, 0]]);
        const g = new Map([[a, 0]]);
        const came = new Map();
        const h = (i) => Math.abs(nodes[i].x - nodes[b].x) + Math.abs(nodes[i].z - nodes[b].z);
        const f = new Map([[a, h(a)]]);
        let n = 0;
        while (open.size && n++ < maxNodes) {
            let cur = -1, best = Infinity;
            for (const [k] of open) { const fv = f.get(k); if (fv < best) { best = fv; cur = k; } }
            if (cur === b) {
                const path = [cur];
                while (came.has(cur)) { cur = came.get(cur); path.push(cur); }
                return path.reverse();
            }
            open.delete(cur);
            for (const ei of nodes[cur].edges) {
                const e = this.edges[ei];
                const nb = e.a === cur ? e.b : e.a;
                const ng = g.get(cur) + e.len;
                if (ng < (g.get(nb) ?? Infinity)) {
                    came.set(nb, cur); g.set(nb, ng); f.set(nb, ng + h(nb)); open.set(nb, 1);
                }
            }
        }
        return null;
    }

    nearestNode(x, z) {
        const nr = this.plan.nearestRoad(x, z, 600);
        if (!nr) return 0;
        const e = nr.edge;
        return nr.t < 0.5 ? e.a : e.b;
    }
}
