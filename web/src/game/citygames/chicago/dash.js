// Chicago: "Beat the Train" (chi_platform), on foot under the elevated loop: from one station to the next but one,
// along the pavement inside the loop under the tracks, gate to gate, while the train goes round over your head. The
// gates follow the line by rule: the pavement points the loop's builder left (world/cities/chicago/elevated.js,
// CHI_SITES.LOOP.walk), every second one (about 48 m), from the first station of the loop to the third. Gold at a good
// runner's pace (5.2 m/s over the way), silver and bronze 15 % and 35 % slower; over three times it the run is lost.

import { CHI_SITES } from '../../../world/cities/chicago/sites.js';
import { usd } from '../../prices.js';      // (round 31: 2026 dollars, prices.js): the purse is a reward

const fmt = (s) => `${Math.floor(s / 60)}:${Math.floor(s % 60) < 10 ? '0' : ''}${Math.floor(s % 60)}`;
const PURSE = { GOLD: 1100, SILVER: 750, BRONZE: 420, none: 110 };

// the gates along the pavement, made once
function layDash() {
    const L = CHI_SITES.LOOP;
    if (!L || !L.walk || L.walk.length < 10 || !L.stops || L.stops.length < 3) return null;
    const from = L.stops[0], to = L.stops[2], W = L.walk, out = [];
    let len = 0, last = null;
    for (let i = 0; i < W.length; i++) {
        const w = W[i];
        if (w.d < from - 12 || w.d > to + 12) continue;
        if (out.length && i % 2 && w.d < to - 12) continue;
        const p = { x: w.x, z: w.z };
        if (last) len += Math.hypot(p.x - last.x, p.z - last.z);
        last = p; out.push(p);
    }
    if (out.length < 8) return null;
    out.len = len; out.par = len / 5.2;
    return out;
}

export function platformDash(CG, game) {
    let gates;
    const route = () => (gates === undefined || gates === null ? (gates = layDash()) : gates);
    return {
        id: 'chi_platform', name: 'Beat the Train', blurb: 'on foot under the elevated, two stations round the loop, gate to gate', kind: 'foot', color: 0xff6a3d, r: 3, unit: 's',
        at: () => { const G = route(); return G ? { x: G[0].x, z: G[0].z } : null; },
        start(run) {
            const G = route();
            if (!G) { game.ui.message('The elevated is closed for repairs today', 3); return false; }
            run.s = { i: 1, t: 0, note: '' };
            game.ui.message(`Beat the Train: ${(G.len / 1000).toFixed(1)} km under the tracks, two stations. Gold in ${fmt(G.par)}.`, 5);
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
                    run.result = { score: Math.round(s.t * 100) / 100, unit: 's', low: true, pay: usd('reward', PURSE[medal || 'none']), medal, text: `${(G.len / 1000).toFixed(1)} km under the elevated in ${fmt(s.t)}` };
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
