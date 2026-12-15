// Chicago: two driven activities, both time trials along the road graph (the quickest-road search Atlanta's series
// uses, ../atlanta/roads.js: by time, with the one-way streets kept to), in the shape of Houston's (../houston/runs.js).
//
// "Lake Shore Run" (chi_lakeshore): from the beach house on the north shore down the lake to the pier, past the
// fountain in the big park and on to the stadium on the museum point: the drive along the water is the quickest way,
// so that is the way the gates go. Gates about every 220 m.
// "River Bridges" (chi_bridges): from the clock tower on the river's north bank, over four of the river's bridges one
// after another, zigzagging from bank to bank and back. The bridges are found by rule: the river crossings of the map
// (plan.bridgeEdges) that run north and south nearest the start, every other one. Gates about every 90 m.
// Both: gold at the time of a quick driver over the route, silver that and 15 %, bronze that and 35 %; over three
// times it the run is lost. Pay by the medal.

import { gatesThrough } from '../atlanta/roads.js';
import { usd } from '../../prices.js';      // (round 31: 2026 dollars, prices.js): the purses are rewards

const fmt = (s) => `${Math.floor(s / 60)}:${Math.floor(s % 60) < 10 ? '0' : ''}${Math.floor(s % 60)}`;
const wheels = (g) => { const v = g.mode === 'drive' ? g.vehicle : null; return v && (v.type === 'car' || v.type === 'bike') ? v : null; };

// the common part of a driven time trial: the count, the gates, the medal
function timeTrial(CG, game, def, lay, purse) {
    let route = null;
    return {
        ...def, kind: 'drive', unit: 's',
        start(run) {
            const g = game, v = wheels(g);
            if (!v) { g.ui.message(`${def.name} is for cars and motorbikes`, 3); return false; }
            const k = CG.kerb(this.p.x, this.p.z, 'lane', 220);
            if (!k || !k.edge) return false;
            if (!route) route = lay(k);
            if (!route) { g.ui.message('The roads for this run are closed today', 3); return false; }
            v.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw);
            v.vel.set(0, 0, 0);
            run.s = { gates: route, i: 0, t: -3, count: 4, start: { x: k.x, z: k.z }, note: '' };
            g.ui.message(`${def.name}: ${(route.len / 1000).toFixed(1)} km, ${route.length} gates. Gold in ${fmt(route.par)}.`, 5);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, v = g.vehicle, G = s.gates;
            if (g.mode !== 'drive' || !v) return 'fail:You left the vehicle';
            s.t += dt;
            if (s.t < 0) {
                if (v.controls) { v.controls.throttle = 0; v.controls.brake = 1; }
                const n = Math.ceil(-s.t);
                if (n !== s.count) { s.count = n; g.ui.big(String(n), 0.9); if (g.audio) g.audio.beep(0); }
            } else {
                if (s.count) { s.count = 0; g.ui.big('GO!', 1); if (g.audio) g.audio.beep(1); }
                if (s.t > G.par * 3) return 'fail:Out of time';
                if (CG.near(G[s.i], 11)) {
                    s.i++;
                    if (g.audio) g.audio.beep(2);
                    if (s.i >= G.length) {
                        const t = s.t, medal = CG.medal(t, [G.par, G.par * 1.15, G.par * 1.35], true);
                        run.result = { score: Math.round(t * 100) / 100, unit: 's', low: true, pay: usd('reward', purse[medal || 'none']), medal, text: `${(G.len / 1000).toFixed(1)} km in ${fmt(t)}` };
                        return 'done';
                    }
                    s.note = '';
                }
            }
            if (!s.note) s.note = `gate ${Math.min(s.i + 1, G.length)}/${G.length} &middot; gold ${fmt(G.par)}`;
            run.timer = Math.max(0, s.t); run.note = s.note; run.up = true;
            const p = G[s.i];
            CG.route(p, s.i === G.length - 1 ? 'Finish' : 'Gate');
            CG.gate(p, G[s.i + 1] || null, s.i > 0 ? G[s.i - 1] : s.start);
            return undefined;
        },
        end() { CG.gate(null); },
        auto(run) { const s = run.s; if (s.t >= 0) CG.tp(s.gates[s.i]); },
    };
}

export function lakeShore(CG, game) {
    const VIA = [{ landmark: 'city_chi_pier' }, { landmark: 'city_chi_fountain' }, { landmark: 'city_chi_stadium' }];
    return timeTrial(CG, game, {
        id: 'chi_lakeshore', name: 'Lake Shore Run', blurb: 'a time trial down the lake: the north beach, the pier, the big park and the stadium', color: 0x3ab0ff, r: 4,
        at: { landmark: 'city_chi_beachhouse' },
    }, (k) => {
        const net = game.net, stops = [k.edge.b];
        VIA.forEach((rule, i) => {
            const p = CG.place(rule, `chi_lakeshore:${i}`); if (!p) return;
            const id = net.nearestNode(p.x, p.z);
            if (id !== stops[stops.length - 1]) stops.push(id);
        });
        return stops.length > 2 ? gatesThrough(net, stops, 220) : null;
    }, { GOLD: 2400, SILVER: 1400, BRONZE: 750, none: 220 });
}

export function riverBridges(CG, game) {
    return timeTrial(CG, game, {
        id: 'chi_bridges', name: 'River Bridges', blurb: 'over four of the river\'s bridges and back, bank to bank, against the clock', color: 0xffc837, r: 4,
        at: { landmark: 'city_chi_clocktower' },
    }, (k) => {
        const net = game.net, plan = game.world.plan, N = plan.nodes;
        // the river's crossings that run north and south, grouped by street (a bridge is several pieces of road)
        const groups = [];
        for (const e of plan.bridgeEdges || []) {
            const A = N[e.a], B = N[e.b];
            if (Math.abs(B.z - A.z) < Math.abs(B.x - A.x) * 2) continue;
            const mx = (A.x + B.x) / 2;
            if (Math.abs(mx - k.x) > 1400 || Math.abs((A.z + B.z) / 2 - k.z) > 400) continue;
            let gr = groups.find((q) => Math.abs(q.x - mx) < 25);
            if (!gr) { gr = { x: mx, n: null, s: null }; groups.push(gr); }
            for (const P of [A, B]) { if (!gr.n || P.z < gr.n.z) gr.n = P; if (!gr.s || P.z > gr.s.z) gr.s = P; }
        }
        if (groups.length < 4) return null;
        // the eight nearest the start, then every other one from east to west
        groups.sort((p, q) => Math.abs(p.x - k.x) - Math.abs(q.x - k.x));
        const four = groups.slice(0, 8).sort((p, q) => q.x - p.x).filter((g, i) => i % 2 === 0).slice(0, 4);
        if (four.length < 4) return null;
        const id = (P) => net.nearestNode(P.x, P.z);
        const stops = [k.edge.b];
        four.forEach((b, i) => { const [p, q] = i % 2 === 0 ? [b.n, b.s] : [b.s, b.n]; for (const P of [p, q]) { const n = id(P); if (n !== stops[stops.length - 1]) stops.push(n); } });
        return gatesThrough(net, stops, 90);
    }, { GOLD: 1600, SILVER: 1000, BRONZE: 550, none: 160 });
}
