// San Francisco: "Crooked Street" (sf_crooked), on foot down the crooked street on Russian Hill, bend by bend, and back
// up again to the top. The gates are the street's own bends (the junctions of the map's street of that name, in order
// down the hill: the street only ever goes down, so their heights give the order). Gold at a good runner's pace on a
// steep hill (4.2 m/s over the way), silver and bronze 15 % and 35 % slower; over three times it the run is lost.

import { usd } from '../../prices.js';      // (round 31: 2026 dollars, prices.js): the purse is a reward

const fmt = (s) => `${Math.floor(s / 60)}:${Math.floor(s % 60) < 10 ? '0' : ''}${Math.floor(s % 60)}`;
const PURSE = { GOLD: 900, SILVER: 600, BRONZE: 350, none: 100 };
const NAME = 'Crooked Lombard';

// the gates: the bends from the top down, then back up through them to the top; made once
function layRun(game) {
    const plan = game.world.plan, ids = new Set();
    for (const e of plan.edges) if (e.name === NAME) { ids.add(e.a); ids.add(e.b); }
    const down = [...ids].map((i) => plan.nodes[i]).filter(Boolean).sort((a, b) => b.y - a.y).map((n) => ({ x: n.x, z: n.z }));
    if (down.length < 3) return null;
    const out = [...down, ...down.slice(0, -1).reverse()];
    let len = 0; for (let k = 1; k < out.length; k++) len += Math.hypot(out[k].x - out[k - 1].x, out[k].z - out[k - 1].z);
    out.len = len; out.par = len / 4.2;
    return out;
}

export function crookedRun(CG, game) {
    let gates;
    const route = () => (gates === undefined ? (gates = layRun(game)) : gates);
    return {
        id: 'sf_crooked', name: 'Crooked Street', blurb: 'on foot down the crooked street, every bend, and straight back up to the top', kind: 'foot', color: 0xe86aa0, r: 3, unit: 's',
        at: () => { const G = route(); return G ? { x: G[0].x, z: G[0].z } : null; },
        start(run) {
            const G = route();
            if (!G) { game.ui.message('The crooked street is closed for the flower show', 3); return false; }
            run.s = { i: 1, t: 0, note: '' };
            game.ui.message(`Crooked Street: down every bend and back up, ${Math.round(G.len)} m. Gold in ${fmt(G.par)}.`, 5);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, G = route();
            if (g.mode !== 'foot') return 'fail:On foot for this one';
            s.t += dt;
            if (s.t > G.par * 3) return 'fail:Out of time';
            if (CG.near(G[s.i], 4)) {
                s.i++; s.note = '';
                if (g.audio) g.audio.beep(2);
                if (s.i >= G.length) {
                    const medal = CG.medal(s.t, [G.par, G.par * 1.15, G.par * 1.35], true);
                    run.result = { score: Math.round(s.t * 100) / 100, unit: 's', low: true, pay: usd('reward', PURSE[medal || 'none']), medal, text: `the crooked street down and up in ${fmt(s.t)}` };
                    return 'done';
                }
            }
            if (!s.note) s.note = `bend ${s.i}/${G.length - 1} &middot; gold ${fmt(G.par)}`;
            run.timer = s.t; run.up = true; run.note = s.note;
            CG.route(G[s.i], s.i === G.length - 1 ? 'Finish' : 'Bend');
            CG.gate(G[s.i], G[s.i + 1] || null, G[s.i - 1]);
            return undefined;
        },
        end() { CG.gate(null); },
        auto(run) { CG.tp(route()[run.s.i]); },
    };
}
