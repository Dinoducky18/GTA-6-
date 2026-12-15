// San Francisco: two driven activities, both time trials along the road graph (the quickest-road search Atlanta's
// series uses, ../atlanta/roads.js: by time, with the one-way streets kept to), in the shape of Houston's.
//
// "Hill Climb" (sf_hillclimb): from the wharf sign at the foot of the piers up over the hills: to the cable car barn
// on the top of Nob Hill, across to the crooked street on Russian Hill, over to the tower on Telegraph Hill and back
// down to the wharf. The streets go straight over the tops, so the run is all clutch and brakes. Gates about every
// 120 m.
// "Bridge to Bridge" (sf_bridges): from the middle of the red bridge over the strait, along the waterfront to the
// ferry hall, and out to the middle of the bay span. Gates about every 220 m.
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

// the junctions nearest a list of landmarks, in order, after the start (each found by rule, once)
function stopsVia(CG, game, k, via, key, back) {
    const net = game.net, stops = [k.edge.b];
    via.forEach((rule, i) => {
        const p = CG.place(rule, `${key}:${i}`); if (!p) return;
        const id = net.nearestNode(p.x, p.z);
        if (id !== stops[stops.length - 1]) stops.push(id);
    });
    if (back) stops.push(k.edge.a);
    return stops;
}

export function hillClimb(CG, game) {
    const VIA = [{ landmark: 'city_sf_carbarn' }, { landmark: 'city_sf_lombard' }, { landmark: 'city_sf_hilltower' }];
    return timeTrial(CG, game, {
        id: 'sf_hillclimb', name: 'Hill Climb', blurb: 'a time trial straight over the hills: Nob Hill, Russian Hill, Telegraph Hill and back to the wharf', color: 0xff5a3a, r: 4,
        at: { landmark: 'city_sf_wharf' },
    }, (k) => { const stops = stopsVia(CG, game, k, VIA, 'sf_hillclimb', true); return stops.length > 3 ? gatesThrough(game.net, stops, 120) : null; },
    { GOLD: 2000, SILVER: 1200, BRONZE: 650, none: 200 });
}

export function bridgeToBridge(CG, game) {
    // (the marker is at the rotunda by the bridge's south foot, on dry land; the run goes over the red bridge first)
    const VIA = [{ landmark: 'city_sf_redbridge' }, { landmark: 'city_sf_ferry' }, { landmark: 'city_sf_bayspan' }];
    return timeTrial(CG, game, {
        id: 'sf_bridges', name: 'Bridge to Bridge', blurb: 'from the rotunda over the red bridge and back, along the waterfront, out onto the bay span', color: 0xc0402c, r: 4,
        at: { landmark: 'city_sf_rotunda' },
    }, (k) => { const stops = stopsVia(CG, game, k, VIA, 'sf_bridges', false); return stops.length > 2 ? gatesThrough(game.net, stops, 220) : null; },
    { GOLD: 2600, SILVER: 1500, BRONZE: 800, none: 250 });
}
