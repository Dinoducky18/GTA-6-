// The kinds of objective the city stories add to the missions' (missions/steps.js STEPS). Each is
// { start, update, end, auto } as there.
//
//   dash     get to a place before the time runs out (by car, on foot or by boat, as a goto says);
//            { secs } or { pace } metres a second over the straight distance; { late } is what failing says
//   table    play at a casino table (Las Vegas: game.casino, world/cities/lasvegas/casino.js): walk up to the
//            nearest table of the kind asked for ({ game: 'blackjack' | 'roulette' | 'slots' }) and play { n }
//            rounds, for the game's own money. A city without casino floors skips it.

import { STEPS } from '../../missions/steps.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const CITY_STEPS = {
    dash: {
        start(M, m, o) {
            STEPS.goto.start(M, m, o);
            const P = M.game.playerPos();
            o.limit = o.def.secs || (o.p ? Math.max(45, Math.round(dist(P, o.p) * 1.5 / (o.def.pace || 14)) + 20) : 120);
        },
        update(M, m, o) {
            const left = o.limit - o.t;
            M.timer(left);
            if (left <= 0) return `fail:${o.def.late || 'Too late'}`;
            return STEPS.goto.update(M, m, o);
        },
        auto(M, m, o) { STEPS.goto.auto(M, m, o); },
    },

    table: {
        start(M, m, o) {
            const g = M.game, C = g.casino, kind = o.def.game || 'blackjack';
            o.n0 = C ? C.stats.played : 0; o.p = null;
            if (!C) return;
            const a = m.prev || g.playerPos();
            let bd = 1e18;
            for (const t of C.tables) { if (t.kind !== kind) continue; const d = (t.x - a.x) ** 2 + (t.z - a.z) ** 2; if (d < bd) { bd = d; o.p = { x: t.x, z: t.z, y: t.y, yaw: t.yaw || 0 }; } }
            if (o.p) { m.points[`s${o.i}`] = o.p; m.prev = o.p; M.route(o.p, o.def.label || 'The table', 3); }
        },
        update(M, m, o) {
            const C = M.game.casino;
            if (!C || !o.p) return 'done';
            const n = C.stats.played - o.n0, need = o.def.n || 3;
            M.note(`${Math.min(n, need)} of ${need} ${o.def.unit || 'hands'} played`);
            if (n >= need) return 'done';
        },
        auto(M, m, o) {
            const g = M.game, C = g.casino;
            if (!C || !o.p) return;
            if (g.mode === 'drive') M.out();
            if (dist(g.playerPos(), o.p) > 2) { g.player.place(o.p.x + 1, o.p.y ?? g.world.groundAt(o.p.x, o.p.z, 300), o.p.z, 0); return; }
            if (g.money < 40) g.money = 40;
            const kind = o.def.game || 'blackjack';
            if (kind === 'slots') C.playSlots(5);
            else if (kind === 'roulette') C.playRoulette('red', 10);
            else { const b = C.bjDeal(20); if (b && b.state === 'play') C.bjStand(); }
        },
    },
};
