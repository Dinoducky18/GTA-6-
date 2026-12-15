// New York: "Midtown Courier", six drops through Midtown on foot or on two wheels.
//
// The run starts at Grand Central. Each drop is found by rule from the one before: a kerb 220 to 380 m on, in
// a district of the Midtown kinds ('towers', 'midtown'), not where an earlier drop was. Every drop has a time
// limit sized for running (the straight distance x 1.35 at 4.5 m/s, plus 20 s); a drop pays a fee and a bonus
// for the time left, and a drop missed ends the run. No cars: on foot, or on a bicycle or a motorbike.
// The score is the time of the whole run (lower is better); the medals are set by the length of the run.

import { DISTRICTS } from '../../../world/plan.js';
import { usd, rate } from '../../prices.js';

const DROPS = 6, KINDS = ['towers', 'midtown'];
const FEE = usd('job', 80), PER_S = rate('job', 2), BONUS_MAX = usd('job', 60);      // (round 31: 2026 dollars, prices.js: courier pay is legal job pay)
const PACE = [6.0, 5.0, 4.2];              // gold, silver, bronze: metres a second over the run's length
const R_FOOT = 4.5, R_BIKE = 6.5;

export function midtownCourier(CG, game) {
    const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
    const twoWheels = (v) => !!v && v.type === 'bike';
    const kindAt = (x, z) => { const d = DISTRICTS[game.world.plan.district(x, z)]; return d && !d.off ? d.kind : ''; };

    // the drops of a run, chained from the start (n: which run this is, so that the next run is another round)
    const chain = (start, n) => {
        const out = [], plan = game.world.plan;
        let prev = start;
        for (let i = 0; i < DROPS; i++) {
            // (a spare outside Midtown is used only when no try lands in it: the one nearest the start, back toward Midtown)
            let pick = null, spare = null, sd = Infinity;
            for (let a = 0; a < 40 && !pick; a++) {
                const p = CG.place({ from: 'prev', dist: [220, 380] }, `ny_courier:${n}:${i}:${a}`, { points: {}, prev });
                if (!p || (p.edge && p.edge.bridge) || plan.heightAt(p.x, p.z) < 0.3) continue;
                const d = Math.hypot(p.x - prev.x, p.z - prev.z), home = Math.hypot(p.x - start.x, p.z - start.z);
                if (d < 150 || d > 520 || home < 120 || out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 150)) continue;
                if (KINDS.includes(kindAt(p.x, p.z))) pick = p; else if (home < sd) { sd = home; spare = p; }
            }
            pick = pick || spare;
            if (!pick) break;
            const q = { x: pick.x, z: pick.z, d: Math.hypot(pick.x - prev.x, pick.z - prev.z), where: game.world.districtName(pick.x, pick.z) || 'Midtown' };
            out.push(q); prev = q;
        }
        return out;
    };
    const setNote = (s) => { const p = s.drops[s.i]; s.note = `Drop ${s.i + 1}/${s.drops.length}: ${p.where} &middot; ${money(s.pay)}`; };

    return {
        id: 'ny_courier', name: 'Midtown Courier', blurb: 'six drops through Midtown, on foot or on two wheels', kind: 'any',
        color: 0xff4fa0, r: 3, unit: 's',
        at: { landmark: 'city_grandcentral' },
        start(run) {
            const g = game;
            if (g.mode === 'drive' && !twoWheels(g.vehicle)) { g.ui.message('Couriers do not sit in traffic: on foot or on two wheels', 3); return false; }
            const P = g.playerPos(), drops = chain({ x: P.x, z: P.z }, CG.rec('ny_courier').n % 5);
            if (drops.length < 3) { g.ui.message('No drops to run today', 3); return false; }
            let len = 0;
            for (const d of drops) len += d.d;
            const s = run.s = { drops, i: 0, left: 0, pay: 0, len: len * 1.35, note: '', out: 0 };
            s.left = drops[0].d * 1.35 / 4.5 + 20;
            setNote(s);
            g.ui.message(`${drops.length} envelopes, ${Math.round(len)} m of Midtown. Go.`, 4);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, p = s.drops[s.i];
            if (g.mode === 'drive' && !twoWheels(g.vehicle)) return 'fail:No cars on a courier run';
            s.left -= dt;
            if (s.left <= 0) return 'fail:Too slow: the office had closed';
            if (CG.near(p, g.mode === 'drive' ? R_BIKE : R_FOOT)) {
                const bonus = Math.min(BONUS_MAX, Math.round(s.left * PER_S));
                s.pay += FEE + bonus; s.i++;
                if (g.audio) g.audio.beep(2);
                if (s.i >= s.drops.length) {
                    const t = run.t;
                    run.result = { score: t, unit: 's', low: true, pay: s.pay, medal: CG.medal(t, [s.len / PACE[0], s.len / PACE[1], s.len / PACE[2]], true), text: `${s.drops.length} drops in ${Math.floor(t / 60)}:${Math.floor(t % 60) < 10 ? '0' : ''}${Math.floor(t % 60)}, ${money(s.pay)}` };
                    return 'done';
                }
                g.ui.message(`Signed for: ${money(FEE + bonus)}`, 2);
                s.left = s.drops[s.i].d * 1.35 / 4.5 + 20;
                setNote(s);
                return undefined;
            }
            run.timer = s.left; run.note = s.note;
            CG.route(p, 'Drop');
            CG.gate(p, null);
            return undefined;
        },
        end() { CG.gate(null); },
        auto(run) { const s = run.s; CG.tp(s.drops[s.i]); },
    };
}
