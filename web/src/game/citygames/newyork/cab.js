// New York: "Bridge Fares", a yellow-cab shift whose every fare crosses the East River.
//
// The crossings are found by rule from the map's bridge edges (world/plan.js bridgeEdges): the edges that touch
// each other make one bridge, and its ends are the nodes that belong to one bridge edge only. A fare is picked
// up at a kerb some 200 m beyond one end (further on along the line of the bridge, away from the water) and
// set down at a kerb beyond the other end, so the way between them is over the bridge. Twin carriageways of one
// bridge count as one crossing.
//
// A shift is five fares. The passenger waits a while for the cab (a missed pick-up is a missed fare); from the
// pick-up the fare has a time limit (the straight distance x 1.6 at 13 m/s, plus 25 s). A fare pays a flag
// fall, so much a metre, and a bonus for the time left; a missed fare pays nothing, and two missed fares end
// the shift as failed. On foot at the rank, the rank lends a yellow saloon.
// The score is the dollars earned; the medals are shares of the most the shift's five fares could pay.

import { usd, rate } from '../../prices.js';

const FARES = 5, MISSES = 2;
// (round 31: 2026 dollars, prices.js: fares are legal job pay)
const FLAG = usd('job', 25), PER_M = rate('job', 0.15), PER_S = rate('job', 1.5), BONUS_MAX = usd('job', 90);
const SHARE = [0.9, 0.72, 0.55];           // gold, silver, bronze: of the most the shift could pay
const YELLOW = 0xf2c200;
const R_STOP = 8, OUT_SECS = 20;

// The river crossings of the map: [{ a: [kerb, ...], b: [kerb, ...] }], each side a few kerbs beyond that end.
function crossings(CG, game) {
    const plan = game.world.plan, E = plan.bridgeEdges || [], N = plan.nodes;
    // the bridge edges that touch make one bridge
    const comp = new Map(), byNode = new Map();
    for (const e of E) { for (const n of [e.a, e.b]) { let l = byNode.get(n); if (!l) byNode.set(n, l = []); l.push(e); } }
    const chains = [];
    for (const e of E) {
        if (comp.has(e)) continue;
        const chain = [], todo = [e];
        comp.set(e, chain);
        while (todo.length) {
            const c = todo.pop(); chain.push(c);
            for (const n of [c.a, c.b]) for (const o of byNode.get(n)) if (!comp.has(o)) { comp.set(o, chain); todo.push(o); }
        }
        chains.push(chain);
    }
    // a kerb beyond an end: on along the bridge's own line, on dry land, not on a bridge
    const beyond = (end, edge) => {
        const o = N[edge.a === end ? edge.b : edge.a], n = N[end];
        const l = Math.hypot(n.x - o.x, n.z - o.z) || 1, dx = (n.x - o.x) / l, dz = (n.z - o.z) / l;
        const out = [];
        for (const [d, side] of [[200, 0], [290, 70], [290, -70], [380, 0], [460, 0]]) {
            if (out.length >= 3) break;
            const k = CG.kerb(n.x + dx * d - dz * side, n.z + dz * d + dx * side, 'kerb', 160);
            if (!k || (k.edge && k.edge.bridge) || plan.heightAt(k.x, k.z) < 0.3 || !game.world.onLand(k.x, k.z)) continue;
            if (out.some((p) => Math.hypot(p.x - k.x, p.z - k.z) < 40)) continue;
            out.push({ x: k.x, z: k.z, yaw: k.yaw });
        }
        return out;
    };
    const found = [];
    for (const chain of chains) {
        const ends = [];
        for (const e of chain) for (const n of [e.a, e.b]) if (byNode.get(n).length === 1) ends.push({ n, e, roads: (N[n].edges || []).length });
        if (ends.length !== 2) continue;
        const a = beyond(ends[0].n, ends[0].e), b = beyond(ends[1].n, ends[1].e);
        if (!a.length || !b.length || Math.hypot(a[0].x - b[0].x, a[0].z - b[0].z) < 250) continue;
        found.push({ a, b, roads: Math.min(ends[0].roads, ends[1].roads), ax: N[ends[0].n].x, az: N[ends[0].n].z, bx: N[ends[1].n].x, bz: N[ends[1].n].z });
    }
    // the carriageway whose ends join the most streets first; its twin is the same crossing
    found.sort((p, q) => q.roads - p.roads);
    const out = [];
    const close = (x0, z0, x1, z1) => Math.hypot(x0 - x1, z0 - z1) < 120;
    for (const c of found) {
        const twin = out.some((o) => (close(o.ax, o.az, c.ax, c.az) && close(o.bx, o.bz, c.bx, c.bz)) || (close(o.ax, o.az, c.bx, c.bz) && close(o.bx, o.bz, c.ax, c.az)));
        if (!twin) out.push(c);
    }
    return out;
}

export function cabFares(CG, game) {
    let X = null;                           // the crossings, found once
    const find = () => { if (!X) { try { X = crossings(CG, game); } catch (e) { console.warn('ny_cab: crossings', e && e.message); X = []; } } return X; };
    const d2 = (p, q) => (p.x - q.x) ** 2 + (p.z - q.z) ** 2;

    // the fare after the one just set down: another bridge, picked up on the bank the cab is on
    const nextFare = (s) => {
        const P = game.playerPos(), n = X.length;
        s.cross = (s.cross + 1) % n;
        const c = X[s.cross], nearA = d2(c.a[0], P) <= d2(c.b[0], P);
        const from = nearA ? c.a : c.b, to = nearA ? c.b : c.a;
        s.pick = from[s.fare % from.length]; s.drop = to[s.fare % to.length];
        s.dist = Math.hypot(s.pick.x - s.drop.x, s.pick.z - s.drop.z);
        s.limit = s.dist * 1.6 / 13 + 25;
        s.most += Math.round(FLAG + s.dist * PER_M) + BONUS_MAX;
        s.left = Math.hypot(s.pick.x - P.x, s.pick.z - P.z) * 1.6 / 13 + 40;      // how long the passenger waits
        s.stage = 0;
        s.note = `Fare ${s.fare + 1}/${FARES}: pick up at the kerb &middot; ${money(s.earned)}${s.missed ? ' &middot; 1 missed' : ''}`;
    };
    const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
    const miss = (s, why) => {
        s.missed++; s.fare++;
        game.ui.message(why, 3);
        if (game.audio) game.audio.beep(3);
    };

    return {
        id: 'ny_cab', name: 'Bridge Fares', blurb: 'five cab fares across the East River bridges, against the clock', kind: 'any',
        icon: 'taxi', color: 0xffc837, r: 4, unit: '$',
        // the taxi rank nearest the bridges (a rank of the towers when the map has no bridge)
        at: (g) => {
            const ranks = (g.world.content.spots && g.world.content.spots.taxi) || [], B = g.world.plan.bridgeEdges || [];
            if (!B.length || !ranks.length) return CG.place({ spot: 'taxi', district: 'towers' }, 'cg:ny_cab');
            let mx = 0, mz = 0;
            for (const e of B) { const n = g.world.plan.nodes[e.a]; mx += n.x / B.length; mz += n.z / B.length; }
            let best = null, bd = Infinity;
            for (const r of ranks) { const d = (r.x - mx) ** 2 + (r.z - mz) ** 2; if (d < bd) { bd = d; best = r; } }
            return { x: best.x, z: best.z, yaw: best.yaw || 0 };
        },
        start(run) {
            const g = game;
            if (!find().length) { g.ui.message('No bridge to cross from here', 3); return false; }
            const s = run.s = { car: null, own: false, fare: 0, cross: -1, missed: 0, earned: 0, most: 0, stage: 0, pick: null, drop: null, dist: 0, limit: 0, left: 0, out: 0, note: '' };
            if (g.mode === 'drive' && g.vehicle) {
                if (g.vehicle.type !== 'car') { g.ui.message('A cab has four wheels: come on foot or by car', 3); return false; }
                s.car = g.vehicle;
            } else {
                const P = g.playerPos(), k = CG.kerb(P.x, P.z, 'lane', 120) || P;
                s.car = g.spawnCar('saloon', k.x, k.z, k.yaw || 0, { paint: YELLOW });
                s.own = true;
                g.enterVehicle(s.car, true);
            }
            // (the first bridge of the shift changes from shift to shift)
            s.cross = (CG.rec('ny_cab').n % X.length) - 1;
            nextFare(s);
            g.ui.message('Five fares, every one over a bridge. The meter starts at the pick-up.', 5);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, v = g.vehicle;
            // out of the cab: a little while to get back in
            if (g.mode !== 'drive' || v !== s.car) {
                s.out += dt;
                if (s.out > OUT_SECS) return 'fail:You left the cab';
                run.timer = OUT_SECS - s.out; run.note = 'Get back in the cab';
                CG.gate(null);
                return undefined;
            }
            s.out = 0;
            s.left -= dt;
            const tgt = s.stage === 0 ? s.pick : s.drop;
            if (s.left <= 0) {
                miss(s, s.stage === 0 ? 'The passenger took another cab' : 'Too slow: the passenger got out and paid nothing');
                if (s.missed >= MISSES) return 'fail:Two fares missed';
                if (s.fare >= FARES) return this.over(run);
                nextFare(s);
                return undefined;
            }
            if (CG.near(tgt, R_STOP) && Math.abs(v.speed) < 2) {
                if (s.stage === 0) {
                    s.stage = 1; s.left = s.limit;
                    s.note = `Fare ${s.fare + 1}/${FARES}: over the bridge to the drop-off &middot; ${money(s.earned)}${s.missed ? ' &middot; 1 missed' : ''}`;
                    if (g.audio) g.audio.beep(2);
                    g.ui.message(`${Math.round(s.dist)} m as the crow flies, and a river in the way`, 3);
                } else {
                    const bonus = Math.min(BONUS_MAX, Math.round(s.left * PER_S));
                    const pay = Math.round(FLAG + s.dist * PER_M) + bonus;
                    s.earned += pay; s.fare++;
                    if (g.audio && g.audio.cash) g.audio.cash();
                    g.ui.message(`Fare paid: ${money(pay)}${bonus ? ` (${money(bonus)} for the time)` : ''}`, 3);
                    if (s.fare >= FARES) return this.over(run);
                    nextFare(s);
                }
                return undefined;
            }
            run.timer = s.left; run.note = s.note;
            CG.route(tgt, s.stage === 0 ? 'Passenger' : 'Drop-off');
            CG.gate(tgt, null);
            return undefined;
        },
        // the shift is over: what it made, against the most its fares could have paid
        over(run) {
            const s = run.s;
            if (!s.earned) return 'fail:No fare paid';
            const most = s.most;
            const medal = CG.medal(s.earned, [most * SHARE[0], most * SHARE[1], most * SHARE[2]], false);
            run.result = { score: s.earned, unit: '$', low: false, pay: s.earned, medal, text: `${FARES - s.missed} of ${FARES} fares, ${money(s.earned)}` };
            return 'done';
        },
        end(run) {
            const g = game, s = run.s;
            CG.gate(null);
            // (the rank's cab goes back to the rank once the driver has left it)
            if (s && s.own && s.car && g.vehicle !== s.car && g.vehicles.includes(s.car)) g.removeVehicle(s.car);
        },
        auto(run) {
            const g = game, s = run.s;
            if (g.mode !== 'drive' || g.vehicle !== s.car) { if (g.vehicles.includes(s.car)) g.enterVehicle(s.car, true); return; }
            CG.tp(s.stage === 0 ? s.pick : s.drop);
        },
    };
}
