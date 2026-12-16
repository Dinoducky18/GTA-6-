// The kinds of objective the Content pack's missions may use beyond the game's own (missions/steps.js STEPS and the
// city stories' story/city/steps.js CITY_STEPS). Code, in the game: the pack only names them. Each is { start, update,
// end, auto } as there.
//
//   trial   a time trial along the roads: gates laid by the same rule as the races (missions.raceGates), { legs, pace }
//           or { secs }, { late } what failing says; { rivals: n } cars that race the gates too
//   hunt    find { n } things ({ item }) scattered within { r } metres of the place, on foot or in a car as { foot }
//           says, before { secs } (optional) run out: a scavenger hunt, litter on a beach, lost post
//   stunt   reach { speed } km/h in a car within { r } metres of the place (a jump ramp, a straight)
import { STEPS } from '../missions/steps.js';
import { CITY_STEPS } from '../story/city/steps.js';
import { hash } from '../missions/where.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function teleportCar(M, p) {
    const g = M.game, car = M.anyCar();
    if (g.mode !== 'drive' && car) g.enterVehicle(car, true);
    if (g.mode === 'drive' && g.vehicle) { const v = g.vehicle; v.place(p.x, g.world.groundAt(p.x, p.z), p.z, p.yaw || 0); v.vel.set(0, 0, 0); }
    else g.player.place(p.x, g.world.groundAt(p.x, p.z, 300), p.z, 0);
}

export const CONTENT_STEPS = {
    trial: {
        start(M, m, o) {
            const start = M.place(o.def.at, m, o) || M.game.playerPos();
            o.gates = M.raceGates(start, o.def.legs || 3, o.def.key || m.def.id);
            let len = 0; for (let k = 1; k < o.gates.length; k++) len += dist(o.gates[k - 1], o.gates[k]);
            o.k = 0; o.limit = o.def.secs || Math.max(40, Math.round(len / (o.def.pace || 17)) + 15);
            if (o.gates.length) M.route(o.gates[0], 'Gate 1', 9);
            o.p = { ...start, provisional: false };      // (round 32) the gates are laid from this place: the place checks in missions.js leave the route on Gate 1
            if (o.def.rivals) o.rivals = M.spawnRivals(start, o.def.rivals, o.gates);
        },
        update(M, m, o) {
            const g = M.game, P = g.playerPos(), gate = o.gates[o.k];
            if (!o.gates.length) return 'done';      // (no roads to lay a course on here: nothing to race)
            if (g.mode !== 'drive' && !o.def.foot) M.note('Back in a vehicle');
            M.showGate(gate, o.gates[o.k + 1]);
            const left = o.limit - o.t;
            M.timer(left);
            if (left <= 0) return `fail:${o.def.late || 'Out of time'}`;
            if (gate && dist(P, gate) < 10 && (g.mode === 'drive' || o.def.foot)) {
                o.k++;
                if (g.audio) g.audio.beep(2);
                if (o.k >= o.gates.length) { m.stats.raceTime = o.t; return 'done'; }
                M.route(o.gates[o.k], `Gate ${o.k + 1}`, 9);
            }
            M.note(`Gate ${Math.min(o.k + 1, o.gates.length)} of ${o.gates.length}`);
        },
        end(M, m, o) { M.showGate(null); if (o.rivals) for (const c of o.rivals) M.cars.remove(c.car || c); },
        auto(M, m, o) { const gt = o.gates[o.k]; if (gt) { if (o.def.foot) M.game.player.place(gt.x, M.game.world.groundAt(gt.x, gt.z, 300), gt.z, 0); else teleportCar(M, gt); } },
    },

    hunt: {
        start(M, m, o) {
            const g = M.game, w = g.world, c = M.place(o.def.at, m, o) || g.playerPos(), n = Math.max(1, Math.min(8, o.def.n || 5)), r = o.def.r || 90;
            o.found = 0; o.items = []; o.c = c;
            for (let k = 0, tries = 0; o.items.length < n && tries < n * 12; tries++, k++) {
                const a = hash(`${m.def.id}:${k}:a`) * Math.PI * 2, d = r * (0.25 + 0.75 * hash(`${m.def.id}:${k}:d`));
                let x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
                // (on the ground of the street or the pavement, never in the water or inside a building)
                const k2 = M.where.kerb(x, z, 'kerb', 60);
                if (k2) { x = k2.x; z = k2.z; }
                if (w.plan && w.plan.heightAt && w.plan.heightAt(x, z) < -1) continue;
                if (o.items.some((it) => (it.x - x) ** 2 + (it.z - z) ** 2 < 100)) continue;
                const it = M.items.put(o.def.item || 'parcel', x, z);
                if (it) o.items.push(it);
            }
            M.route(c, o.def.label || o.def.text, r);
        },
        update(M, m, o) {
            const g = M.game, P = g.playerPos(), need = o.items.length;
            if (!need) return 'done';
            if (o.def.secs) { const left = o.def.secs - o.t; M.timer(left); if (left <= 0) return `fail:${o.def.late || 'Out of time'}`; }
            for (const it of o.items) {
                if (it.taken) continue;
                if (dist(P, it) < (g.mode === 'drive' ? 4 : 2.2)) {
                    if (o.def.foot && g.mode !== 'foot') { M.note('On foot to pick it up'); continue; }
                    M.items.take(it); o.found++;
                    if (g.audio) g.audio.cash();
                }
            }
            // the nearest one left is the route's
            let best = null, bd = 1e18;
            for (const it of o.items) if (!it.taken) { const d = dist(P, it); if (d < bd) { bd = d; best = it; } }
            if (best && Math.floor(o.t) !== Math.floor(o.t - 0.05)) M.route(best, o.def.label || 'The next one', 3);
            M.note(`${o.found} of ${need} found`);
            if (o.found >= need) return 'done';
        },
        end(M, m, o) { for (const it of o.items || []) if (!it.taken) M.items.take(it); },
        auto(M, m, o) {
            const g = M.game, it = (o.items || []).find((x) => !x.taken);
            if (!it) return;
            if (g.mode === 'drive') M.out();
            g.player.place(it.x, g.world.groundAt(it.x, it.z, 300), it.z, 0);
        },
    },

    stunt: {
        start(M, m, o) { o.p = M.place(o.def.at, m, o); M.route(o.p, o.def.label || o.def.text, o.def.r || 60); o.best = 0; },
        update(M, m, o) {
            const g = M.game, v = g.vehicle;
            if (!o.p) { o.p = M.place(o.def.at, m, o); return; }
            const need = o.def.speed || 100, kmh = v && g.mode === 'drive' ? Math.abs(v.speed) * 3.6 : 0;
            const near = dist(g.playerPos(), o.p) < (o.def.r || 60);
            if (near) o.best = Math.max(o.best, kmh);
            M.note(near ? `${Math.round(kmh)} of ${need} km/h (best ${Math.round(o.best)})` : 'Get to the stretch');
            if (o.def.secs) { const left = o.def.secs - o.t; M.timer(left); if (left <= 0) return `fail:${o.def.late || 'Out of time'}`; }
            if ((near && kmh >= need) || o.autoDone) return 'done';
        },
        // (the tests' stand-in player is put at the stretch and given the run: a speed cannot be set on the physics)
        auto(M, m, o) { if (!o.p) return; teleportCar(M, o.p); if (dist(M.game.playerPos(), o.p) < (o.def.r || 60)) o.autoDone = true; },
    },
};

// The kinds the pack may name: the game's own, the city stories', and these.
export function installContentSteps() {
    for (const [k, v] of Object.entries(CITY_STEPS)) if (!STEPS[k]) STEPS[k] = v;
    for (const [k, v] of Object.entries(CONTENT_STEPS)) if (!STEPS[k]) STEPS[k] = v;
    return Object.keys(STEPS);
}
