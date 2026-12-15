// Atlanta: "Picture Car", a driving job on a film set in the old warehouse district.
//
// A (made-up) production, "Red Clay Run", is shooting a chase on the streets of a foundry or industry district
// and needs a driver for the hero car. A take is a run of marks along the road from the start mark ("one"),
// laid by rule along the road graph (./roads.js: a junction so many metres away, and the quickest way to it).
// Each mark has a time window counted from "action", set by the pace the director wants: the car must be on
// the mark while its window is open (early: hold on it until the cue; late: the take is spoiled), and must
// stop on the last one. Too much new damage to the car spoils the take as well.
// Three takes, each longer, faster and tighter than the one before; every good take pays, and the car goes
// back to one between takes. Come on foot and the production lends its own car.
// The score is the dollars earned; gold for three good takes, silver for two, bronze for one; none is a fail.

import { hash } from '../../missions/where.js';
import { gatesThrough, junctionAway } from './roads.js';
import { usd } from '../../prices.js';      // (round 31: 2026 dollars, prices.js: a take's pay is film-set work, legal job pay)

const TAKES = [
    { len: [220, 300], pace: 10, tol: 6, dent: 0.3, pay: usd('job', 400) },
    { len: [320, 420], pace: 13, tol: 4.5, dent: 0.22, pay: usd('job', 700) },
    { len: [420, 540], pace: 16, tol: 3.5, dent: 0.15, pay: usd('job', 1100) },
];
const LEAD = 3;                 // seconds from "action" before the first window could open (the car starts from rest)
const PAUSE = 3;                // seconds between takes, back at one
const R_MARK = 7;
const PAINT = 0x7a1620;
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

export function pictureCar(CG, game) {
    // the marks of a take: [{ x, z, open, close }, ...] or null
    const marks = (i, one, n) => {
        const net = game.net, T = TAKES[i];
        for (let a = 0; a < 8; a++) {
            const to = junctionAway(net, one.edge.b, T.len[0], T.len[1], hash(`atl_filmset:${n}:${i}:${a}`));
            if (to < 0) continue;
            const G = gatesThrough(net, [one.edge.b, to], 75);
            // (a way round the houses is no use for a chase)
            if (!G || G.length < 2 || G.len > T.len[1] * 1.25) continue;
            let cum = Math.hypot(G[0].x - one.x, G[0].z - one.z), px = G[0].x, pz = G[0].z;
            for (let k = 0; k < G.length; k++) {
                const m = G[k];
                cum += Math.hypot(m.x - px, m.z - pz); px = m.x; pz = m.z;
                const at = LEAD + cum / T.pace;
                m.open = Math.max(0, at - T.tol); m.close = at + T.tol + (k === G.length - 1 ? 3 : 0);
            }
            return G;
        }
        return null;
    };
    const setNote = (s) => {
        const M = s.marks;
        s.note = s.wait > 0 ? `Back to one &middot; take ${s.take + 1}/${TAKES.length} next &middot; ${s.good} good`
            : `Take ${s.take + 1}/${TAKES.length}: mark ${s.i + 1}/${M.length} &middot; ${s.early ? 'hold for the cue' : s.i === M.length - 1 ? 'stop on it' : 'hit it now'}`;
    };
    // the car back at one, and the next take's count
    const toOne = (s, v) => {
        v.place(s.one.x, game.world.groundAt(s.one.x, s.one.z), s.one.z, s.one.yaw);
        v.vel.set(0, 0, 0);
        s.wait = PAUSE; s.t = 0; s.i = 0; s.early = true;
        s.marks = s.all[s.take];
        setNote(s);
    };
    const cut = (s, v, good, why) => {
        const g = game;
        if (good) { s.good++; s.pay += TAKES[s.take].pay; g.ui.big('CUT! PRINT IT', 2); g.ui.message(`Take ${s.take + 1} is in the can: ${money(TAKES[s.take].pay)}`, 3); if (g.audio && g.audio.cash) g.audio.cash(); }
        else { g.ui.big('CUT!', 2); g.ui.message(`Take ${s.take + 1} spoiled: ${why}`, 3); if (g.audio) g.audio.beep(3); }
        s.take++;
        if (s.take < TAKES.length) toOne(s, v);
    };

    return {
        id: 'atl_filmset', name: 'Picture Car', blurb: 'drive the hero car for a film crew: hit every mark on its cue, three takes', kind: 'any',
        color: 0xb07cff, r: 3.5, unit: '$',
        at: { district: ['foundry', 'industry'] },
        start(run) {
            const g = game, def = this;
            const one = CG.kerb(def.p.x, def.p.z, 'lane', 200);
            if (!one || !one.edge) return false;
            const n = CG.rec('atl_filmset').n % 4, all = [];
            for (let i = 0; i < TAKES.length; i++) { const M = marks(i, one, n); if (!M) { g.ui.message('The street is not closed for filming today', 3); return false; } all.push(M); }
            const s = run.s = { car: null, own: false, one: { x: one.x, z: one.z, yaw: one.yaw }, all, marks: all[0], take: 0, i: 0, t: 0, wait: 0, early: true, good: 0, pay: 0, dent0: 0, note: '' };
            if (g.mode === 'drive' && g.vehicle) {
                if (g.vehicle.type !== 'car') { g.ui.message('The script says a car: come on foot or by car', 3); return false; }
                s.car = g.vehicle;
            } else {
                s.car = g.spawnCar('muscle', one.x, one.z, one.yaw, { paint: PAINT });
                s.own = true;
                g.enterVehicle(s.car, true);
            }
            toOne(s, s.car);
            g.ui.message('"Red Clay Run", scene 12: be on each mark on its cue, stop on the last, and do not scratch the car.', 6);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, v = g.vehicle;
            if (g.mode !== 'drive' || v !== s.car) return 'fail:You left the picture car';
            if (s.wait > 0) {
                // back at one: held until the director calls it
                s.wait -= dt;
                if (v.controls) { v.controls.throttle = 0; v.controls.brake = 1; }
                if (s.wait <= 0) { s.dent0 = v.damage || 0; s.t = 0; setNote(s); g.ui.big('ACTION!', 1); if (g.audio) g.audio.beep(1); }
                run.note = s.note;
                CG.gate(s.marks[0], s.marks[1], s.one);
                return undefined;
            }
            s.t += dt;
            const M = s.marks, m = M[s.i], last = s.i === M.length - 1;
            let spoiled = null;
            if ((v.damage || 0) - s.dent0 > TAKES[s.take].dent) spoiled = 'the car is too beaten up to match the last shot';
            else if (s.t > m.close) spoiled = 'late on the mark';
            else if (s.t >= m.open) {
                if (s.early) { s.early = false; setNote(s); }
                if (CG.near(m, R_MARK) && (!last || Math.abs(v.speed) < 1.2)) {
                    if (g.audio) g.audio.beep(2);
                    if (last) { cut(s, v, true); if (s.take >= TAKES.length) return this.wrap(run); return undefined; }
                    s.i++; s.early = s.t < M[s.i].open; setNote(s);
                }
            }
            if (spoiled) { cut(s, v, false, spoiled); if (s.take >= TAKES.length) return this.wrap(run); return undefined; }
            const cur = M[s.i];
            run.timer = s.early ? cur.open - s.t : cur.close - s.t; run.note = s.note;
            CG.route(cur, s.i === M.length - 1 ? 'Last mark' : 'Mark');
            CG.gate(cur, M[s.i + 1] || null, s.i > 0 ? M[s.i - 1] : s.one);
            return undefined;
        },
        // that's a wrap: what the day paid
        wrap(run) {
            const s = run.s;
            if (!s.good) return 'fail:Not one usable take';
            run.result = { score: s.pay, unit: '$', low: false, pay: s.pay, medal: s.good >= 3 ? 'GOLD' : s.good === 2 ? 'SILVER' : 'BRONZE', text: `${s.good} of ${TAKES.length} takes printed, ${money(s.pay)}` };
            return 'done';
        },
        end(run) {
            const g = game, s = run.s;
            CG.gate(null);
            // (the production's car goes back to the trailer once the driver has left it)
            if (s && s.own && s.car && g.vehicle !== s.car && g.vehicles.includes(s.car)) g.removeVehicle(s.car);
        },
        auto(run) { const s = run.s; if (s.wait <= 0 && game.vehicle === s.car) CG.tp(s.marks[s.i]); },
    };
}
