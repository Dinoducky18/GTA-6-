// Houston: two driven activities, both time trials along the road graph (the quickest-road search Atlanta's
// series uses, ../atlanta/roads.js: by time, with the one-way streets and the freeways' own carriageways kept to).
//
// "Loop Run" (hou_loop): from the freeway signs by Downtown out to the Galleria tower in Uptown, round to the old
// dome in the stadium park, back past the Medical Center to the start. Gates about every 220 m.
// "Barrel Pattern" (hou_barrels): the rodeo's cloverleaf, driven. Three "barrels" are three junctions round the
// grounds of the old dome, found by rule (a few hundred metres off, each in its own direction); the run goes round
// each and back to the line. Gates about every 70 m.
// Both: gold at the time of a quick driver over the route, silver that and 15 %, bronze that and 35 %; over three
// times it the run is lost. Pay by the medal.

import { gatesThrough, junctionAway } from '../atlanta/roads.js';
import { usd } from '../../prices.js';      // (round 31: 2026 dollars, prices.js): the purses are rewards

const fmt = (s) => `${Math.floor(s / 60)}:${Math.floor(s % 60) < 10 ? '0' : ''}${Math.floor(s % 60)}`;
const wheels = (g) => { const v = g.mode === 'drive' ? g.vehicle : null; return v && (v.type === 'car' || v.type === 'bike') ? v : null; };

// the common part of a driven time trial: the count, the gates, the medal
function timeTrial(CG, game, def, lay, purse, gap) {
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

export function loopRun(CG, game) {
    const VIA = [{ landmark: 'city_hou_galtower' }, { landmark: 'city_hou_olddome' }, { landmark: 'city_hou_hospital' }];
    return timeTrial(CG, game, {
        id: 'hou_loop', name: 'Loop Run', blurb: 'a time trial on the freeways: Downtown, Uptown, the old dome and back', color: 0xff8a1a, r: 4,
        at: { landmark: 'city_hou_loopsigns' },
    }, (k) => {
        const net = game.net, stops = [k.edge.b];
        VIA.forEach((rule, i) => {
            const p = CG.place(rule, `hou_loop:${i}`); if (!p) return;
            const id = net.nearestNode(p.x, p.z);
            if (id !== stops[stops.length - 1]) stops.push(id);
        });
        stops.push(k.edge.a);
        return stops.length > 3 ? gatesThrough(net, stops, 220) : null;
    }, { GOLD: 2600, SILVER: 1500, BRONZE: 800, none: 250 }, 220);
}

export function barrelPattern(CG, game) {
    return timeTrial(CG, game, {
        id: 'hou_barrels', name: 'Barrel Pattern', blurb: 'the rodeo\'s cloverleaf, driven: round three barrels by the old dome and back', color: 0xffc837, r: 4,
        at: (g) => { const p = CG.place({ landmark: 'city_hou_olddome' }, 'hou_barrels'); if (!p) return null; const k = CG.kerb(p.x, p.z, 'kerb', 400); return k ? { x: k.x, z: k.z } : null; },
    }, (k) => {
        const net = game.net, home = k.edge.b, N = net.nodes, h = N[home];
        // three barrels: junctions 140 to 320 m off, each a third of the way round from the last
        const stops = [home];
        for (let b = 0; b < 3; b++) {
            const a0 = b * Math.PI * 2 / 3;
            const id = junctionAway(net, home, 140, 320, (b + 0.5) / 3, (n) => { const a = Math.atan2(n.z - h.z, n.x - h.x); let d = Math.abs(((a - a0) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI); return d < 0.9; });
            if (id < 0) return null;
            stops.push(id, home);
        }
        stops.push(k.edge.a);
        return gatesThrough(net, stops, 70);
    }, { GOLD: 1400, SILVER: 900, BRONZE: 500, none: 150 }, 70);
}
