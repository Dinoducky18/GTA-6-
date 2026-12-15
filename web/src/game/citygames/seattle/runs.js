// Seattle: a driven time trial and a run on foot, both along the road graph (the quickest-road search Atlanta's series
// uses, ../atlanta/roads.js: by time, with the one-way streets and the freeways' own carriageways kept to).
//
// "Hill Bomb" (sea_hill): from the kerb by the lookout on top of Queen Anne down past the needle tower, the market and
// on to the ferry terminal on the waterfront, about 140 m lower. Gates about every 120 m. Gold at the time of a quick
// driver over the route, silver that and 15 %, bronze that and 35 %; over three times it the run is lost.
// "Fish Run" (sea_fish): on foot from the kerb by the market: four orders of fish to four street corners 150 to 380 m
// off, each in its own quarter round the market (found by rule on the road graph), the nearest first, and back to the
// counter. Gold at a quick runner's pace (5 m/s over the straight legs and a third for the corners), silver and bronze
// 15 % and 35 % slower; over three times it the run is lost. Pay by the medal.

import { gatesThrough, junctionAway } from '../atlanta/roads.js';
import { usd } from '../../prices.js';      // (round 31: 2026 dollars, prices.js): the purses are rewards

const fmt = (s) => `${Math.floor(s / 60)}:${Math.floor(s % 60) < 10 ? '0' : ''}${Math.floor(s % 60)}`;
const wheels = (g) => { const v = g.mode === 'drive' ? g.vehicle : null; return v && (v.type === 'car' || v.type === 'bike') ? v : null; };

export function hillBomb(CG, game) {
    const VIA = [{ landmark: 'city_sea_needle' }, { landmark: 'city_sea_market' }, { landmark: 'city_sea_ferrydock' }];
    const PURSE = { GOLD: 2200, SILVER: 1300, BRONZE: 700, none: 200 };
    let route = null;
    const lay = (k) => {
        const net = game.net, stops = [k.edge.b];
        VIA.forEach((rule, i) => {
            const p = CG.place(rule, `sea_hill:${i}`); if (!p) return;
            const id = net.nearestNode(p.x, p.z);
            if (id !== stops[stops.length - 1]) stops.push(id);
        });
        return stops.length > 2 ? gatesThrough(net, stops, 120) : null;
    };
    return {
        id: 'sea_hill', name: 'Hill Bomb', blurb: 'a downhill time trial from the top of Queen Anne to the ferry terminal', kind: 'drive', color: 0x7ad040, r: 4, unit: 's',
        at: (g) => { const p = CG.place({ landmark: 'city_sea_lookout' }, 'sea_hill'); if (!p) return null; const k = CG.kerb(p.x, p.z, 'kerb', 300); return k ? { x: k.x, z: k.z } : null; },
        start(run) {
            const g = game, v = wheels(g);
            if (!v) { g.ui.message('Hill Bomb is for cars and motorbikes', 3); return false; }
            const k = CG.kerb(this.p.x, this.p.z, 'lane', 220);
            if (!k || !k.edge) return false;
            if (!route) route = lay(k);
            if (!route) { g.ui.message('The hill is closed today', 3); return false; }
            v.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw);
            v.vel.set(0, 0, 0);
            run.s = { gates: route, i: 0, t: -3, count: 4, start: { x: k.x, z: k.z }, note: '' };
            g.ui.message(`Hill Bomb: ${(route.len / 1000).toFixed(1)} km downhill, ${route.length} gates. Gold in ${fmt(route.par)}. Mind the brakes.`, 5);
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
                        run.result = { score: Math.round(t * 100) / 100, unit: 's', low: true, pay: usd('reward', PURSE[medal || 'none']), medal, text: `${(G.len / 1000).toFixed(1)} km down the hill in ${fmt(t)}` };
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

export function fishRun(CG, game) {
    const PURSE = { GOLD: 1200, SILVER: 800, BRONZE: 450, none: 120 };
    let n = 0;
    // the four corners and the way back, as points: the nearest first, then the nearest of the rest (made at the start)
    const lay = (home) => {
        const net = game.net, N = net.nodes, h = net.nearestNode(home.x, home.z);
        if (h < 0 || !N[h]) return null;
        const hx = N[h].x, hz = N[h].z, picks = [];
        for (let q = 0; q < 4; q++) {
            const a0 = q * Math.PI / 2 + Math.PI / 4;
            const id = junctionAway(net, h, 150, 380, ((n * 0.618 + q * 0.27) % 1), (nd) => { const a = Math.atan2(nd.z - hz, nd.x - hx); const d = Math.abs(((a - a0) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI); return d < Math.PI / 4 && Math.abs((nd.y || 0) - (N[h].y || 0)) < 60; });
            if (id >= 0) picks.push({ x: N[id].x, z: N[id].z });
        }
        if (picks.length < 3) return null;
        const out = [];
        let cur = { x: hx, z: hz }, len = 0;
        while (picks.length) {
            let bi = 0, bd = 1e18;
            for (let i = 0; i < picks.length; i++) { const d = (picks[i].x - cur.x) ** 2 + (picks[i].z - cur.z) ** 2; if (d < bd) { bd = d; bi = i; } }
            const p = picks.splice(bi, 1)[0]; len += Math.sqrt(bd); out.push(p); cur = p;
        }
        len += Math.hypot(home.x - cur.x, home.z - cur.z);
        out.push({ x: home.x, z: home.z });
        out.len = len; out.par = len * 1.33 / 5;
        return out;
    };
    return {
        id: 'sea_fish', name: 'Fish Run', blurb: 'on foot from the market\'s fish counter: four orders to four corners and back', kind: 'foot', color: 0x5ac8ff, r: 3, unit: 's',
        at: (g) => { const p = CG.place({ landmark: 'city_sea_market' }, 'sea_fish'); if (!p) return null; const k = CG.kerb(p.x, p.z, 'kerb', 300); return k ? { x: k.x, z: k.z } : null; },
        start(run) {
            n++;
            const G = lay(this.p);
            if (!G) { game.ui.message('No orders today: the boats stayed in', 3); return false; }
            run.s = { G, i: 0, t: 0, note: '' };
            game.ui.message(`Fish Run: four orders to deliver and back to the counter, about ${(G.len / 1000).toFixed(1)} km. Gold in ${fmt(G.par)}.`, 5);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, G = s.G;
            if (g.mode !== 'foot') return 'fail:On foot for this one';
            s.t += dt;
            if (s.t > G.par * 3) return 'fail:The fish went warm';
            if (CG.near(G[s.i], 6)) {
                s.i++; s.note = '';
                if (g.audio) g.audio.beep(2);
                if (s.i >= G.length) {
                    const medal = CG.medal(s.t, [G.par, G.par * 1.15, G.par * 1.35], true);
                    run.result = { score: Math.round(s.t * 100) / 100, unit: 's', low: true, pay: usd('reward', PURSE[medal || 'none']), medal, text: `four orders delivered in ${fmt(s.t)}` };
                    return 'done';
                }
            }
            if (!s.note) s.note = s.i < G.length - 1 ? `order ${s.i + 1}/${G.length - 1} &middot; gold ${fmt(G.par)}` : `back to the counter &middot; gold ${fmt(G.par)}`;
            run.timer = s.t; run.up = true; run.note = s.note;
            CG.route(G[s.i], s.i === G.length - 1 ? 'The fish counter' : 'Order');
            CG.gate(G[s.i], G[s.i + 1] || null, G[s.i > 0 ? s.i - 1 : G.length - 1]);
            return undefined;
        },
        end() { CG.gate(null); },
        auto(run) { CG.tp(run.s.G[run.s.i]); },
    };
}
