// Houston: "Bayou Trail Run" (hou_trail), on foot along the trail on the south bank of Buffalo Bayou, from the west
// end of the park to the edge of Downtown. The gates follow the water's edge by rule, as the trail itself does
// (world/cities/houston/landmarks.js bayoutrail): every 45 m or so, a point a set distance south of the first dry
// ground south of the water, on the stretch the trail's hook names (its two ends). Gold at a good runner's pace
// (5.2 m/s over the way), silver and bronze 15 % and 35 % slower; over three times it the run is lost.

import { toGame } from '../../../world/miami/consts.js';
import { CITY_DEF } from '../../../data/cities/index.js';
import { usd } from '../../prices.js';      // (round 31: 2026 dollars, prices.js): the purse is a reward

const fmt = (s) => `${Math.floor(s / 60)}:${Math.floor(s % 60) < 10 ? '0' : ''}${Math.floor(s % 60)}`;
const PURSE = { GOLD: 1200, SILVER: 800, BRONZE: 450, none: 120 };

// the gates along the bank, made once
function layTrail(game) {
    const L = (CITY_DEF.landmarks || []).find((l) => l.id === 'hou_cistern');
    if (!L || !L.path) return null;
    const plan = game.world.plan, wet = (x, z) => plan.heightAt(x, z) < -0.4;
    const a = toGame(L.path[0][0], L.path[0][1]), b = toGame(L.path[L.path.length - 1][0], L.path[L.path.length - 1][1]);
    const out = [];
    let len = 0, last = null;
    for (let x = a[0] + 20; x < b[0] - 20; x += 45) {
        const z0 = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
        let bank = null;
        for (let dz = -260; dz <= 260 && bank === null; dz += 4) if (wet(x, z0 + dz) && !wet(x, z0 + dz + 4)) { let k = dz + 4; while (k < dz + 60 && wet(x, z0 + k)) k += 2; bank = z0 + k; }
        if (bank === null) continue;
        const z = bank + 16;
        if (wet(x, z)) continue;
        if (last) len += Math.hypot(x - last.x, z - last.z);
        last = { x, z };
        out.push(last);
    }
    if (out.length < 8) return null;
    out.len = len; out.par = len / 5.2;
    return out;
}

export function trailRun(CG, game) {
    let gates;
    const route = () => (gates === undefined ? (gates = layTrail(game)) : gates);
    return {
        id: 'hou_trail', name: 'Bayou Trail Run', blurb: 'on foot along the bayou trail, gate to gate, from the park to Downtown', kind: 'foot', color: 0x7dff9a, r: 3, unit: 's',
        at: () => { const G = route(); return G ? { x: G[0].x, z: G[0].z } : null; },
        start(run) {
            const G = route();
            if (!G) { game.ui.message('The trail is under water today', 3); return false; }
            run.s = { i: 1, t: 0, note: '' };
            game.ui.message(`Bayou Trail Run: ${(G.len / 1000).toFixed(1)} km along the water. Gold in ${fmt(G.par)}.`, 5);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, G = route();
            if (g.mode !== 'foot') return 'fail:On foot for this one';
            s.t += dt;
            if (s.t > G.par * 3) return 'fail:Out of time';
            if (CG.near(G[s.i], 6)) {
                s.i++; s.note = '';
                if (g.audio) g.audio.beep(2);
                if (s.i >= G.length) {
                    const medal = CG.medal(s.t, [G.par, G.par * 1.15, G.par * 1.35], true);
                    run.result = { score: Math.round(s.t * 100) / 100, unit: 's', low: true, pay: usd('reward', PURSE[medal || 'none']), medal, text: `${(G.len / 1000).toFixed(1)} km along the bayou in ${fmt(s.t)}` };
                    return 'done';
                }
            }
            if (!s.note) s.note = `gate ${s.i}/${G.length - 1} &middot; gold ${fmt(G.par)}`;
            run.timer = s.t; run.up = true; run.note = s.note;
            CG.route(G[s.i], s.i === G.length - 1 ? 'Finish' : 'Gate');
            CG.gate(G[s.i], G[s.i + 1] || null, G[s.i - 1]);
            return undefined;
        },
        end() { CG.gate(null); },
        auto(run) { CG.tp(route()[run.s.i]); },
    };
}
