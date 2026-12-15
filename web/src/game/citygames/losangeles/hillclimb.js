// Observatory Hill-Climb: against the clock by car from the basin up to the Griffith Observatory.
//
// The start is found from the low villa district nearest the Observatory (Los Feliz on this map: by its kind,
// its distance and the height of its ground, not by name): on the way by road from there to the top, a few
// hundred metres before the road leaves the flat. The way up is the game's own route search (nav.js) and gates
// are laid along it every 150 m; the last one is on the road below the dome. The score is the time; the
// medals are set by the length of the way found.
import { clock, wheels, way, along } from './util.js';
import { usd } from '../../prices.js';

const TOP = { landmark: 'city_la_observatory', road: 'lane' };
const GAP = 150;                 // metres between gates
const PAY = { GOLD: usd('reward', 2000), SILVER: usd('reward', 1300), BRONZE: usd('reward', 800) };      // (round 31: 2026 dollars, prices.js)

export function hillclimb(CG, game) {
    let course = null;           // { gates, len, marks: [gold, silver, bronze], limit }: made at the first start

    const top = () => CG.place(TOP, 'la_hillclimb:top');
    // The start: the way by road from the nearest villa district that lies well below the Observatory is
    // followed up to its last low point (where the hill begins), and the marker stands at the kerb 400 m
    // before that, facing the hill.
    const foot = () => {
        const T = top();
        if (!T) return null;
        const plan = game.world.plan;
        let best = null, bd = Infinity;
        for (const d of CG.where.districts({ district: 'villas' })) {
            const x = d.seed[0], z = d.seed[1], far = Math.hypot(x - T.x, z - T.z);
            if (far < 900 || far > bd || plan.heightAt(x, z) > T.y - 60) continue;
            best = d; bd = far;
        }
        const base = best ? CG.kerb(best.seed[0], best.seed[1], 'kerb') : null;
        const pts = base ? way(game, base, T) : null;
        if (!pts) return base;
        const steps = along(pts, 50);
        let low = Infinity, last = -1;
        for (const q of steps) { q.h = plan.heightAt(q.x, q.z); if (q.h < low) low = q.h; }
        for (let k = 0; k < steps.length - 1; k++) if (steps[k].h <= low + 4) last = k;
        const k0 = last - 8;
        if (k0 < 1) return base;
        const a = steps[k0], b = steps[k0 + 1], k = CG.kerb(a.x, a.z, 'kerb', 40) || a;
        return { x: k.x, z: k.z, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
    };
    // the way up from the marker to the top, as gates
    const lay = (from) => {
        const T = top(), pts = T ? way(game, from, T, from.yaw || 0) : null;
        if (!pts) return null;
        const gates = along(pts, GAP), len = gates.len;
        // (none in the last 60 m: the finish is a gate of its own)
        const end = pts[pts.length - 1];
        while (gates.length && Math.hypot(gates[gates.length - 1].x - end.x, gates[gates.length - 1].z - end.z) < 60) gates.pop();
        gates.push({ x: end.x, z: end.z });
        if (len < 400) return null;
        // a quick car averages about 17 m/s up the hill
        return { gates, len, marks: [Math.round(len / 17), Math.round(len / 13), Math.round(len / 9.5)], limit: Math.round(len / 5.5) };
    };
    const words = (s) => `Gate ${Math.min(s.i + 1, s.n)}/${s.n} · gold ${clock(course.marks[0])}`;

    const def = {
        id: 'la_hillclimb', name: 'Observatory Hill-Climb', blurb: 'race the clock from the basin up to the Griffith Observatory',
        kind: 'drive', at: foot, color: 0xffb030, r: 4, unit: 's',
        start(run) {
            if (!wheels(game)) { game.ui.message('A car or a motorbike for the hill-climb', 3); return false; }
            if (!course) course = lay(def.p);
            if (!course) { game.ui.message('The road up to the Observatory is closed', 3); return false; }
            const s = run.s = { gates: course.gates, n: course.gates.length, i: 0, note: '' };
            s.note = words(s);
            game.ui.message(`${Math.round(course.len / 100) / 10} km up to the Observatory: gold ${clock(course.marks[0])}, silver ${clock(course.marks[1])}, bronze ${clock(course.marks[2])}`, 6);
            return true;
        },
        update(run, dt, CG) {
            const s = run.s, last = s.i === s.n - 1, p = s.gates[s.i];
            if (!wheels(game)) return 'fail:You left the car';
            run.timer = course.limit - run.t; run.note = s.note;
            if (run.timer <= 0) return 'fail:Too slow: the road is open to traffic again';
            CG.route(p, last ? 'Griffith Observatory' : 'Next gate');
            CG.gate(p, last ? null : s.gates[s.i + 1]);
            if (!CG.near(p, last ? 16 : 14)) return undefined;
            s.i++;
            if (game.audio) game.audio.beep(last ? 1 : 2);
            if (s.i < s.n) { s.note = words(s); return undefined; }
            const t = Math.round(run.t * 100) / 100, medal = CG.medal(t, course.marks, true), pay = usd('reward', 400) + (PAY[medal] || 0);
            run.result = { score: t, unit: 's', low: true, pay, medal, text: `${clock(t)} to the Observatory${medal ? '' : ` (bronze is ${clock(course.marks[2])})`}` };
            return 'done';
        },
        end() { /* nothing of its own in the world: the gates are the frame's */ },
        auto(run, CG) {
            const s = run.s, v = game.vehicle;
            if (!s || s.i >= s.n) return;
            CG.tp(s.gates[s.i]);
            if (v) v.vel.set(0, 0, 0);
        },
    };
    return def;
}
