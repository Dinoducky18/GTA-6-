// Atlanta: the "Perimeter Series", four street races on the county roads outside the city.
//
// The series meets at the ballpark in Cumberland; its marker runs the next race of the four, and after the
// fourth the first again. Each race is a loop of gates from the meet, through places of the belt found by rule
// (the county town of Marietta, the depot at Woodstock, the lake, the mall in Gwinnett: the map's landmarks
// and districts) and back, laid along the quickest roads between them (./roads.js). A race is a time trial:
//   gold    the time of a quick driver over that route (each class of road at its own pace)
//   silver  that time and 15 %,  bronze  that time and 35 %;  over three and a half times it, the race is lost
// A race pays by its medal (more for the longer races). The series' standing is kept with the game
// (game.progress.citygames.atl_series_cup: the best medal and time of each race): 5 points for gold, 3 for
// silver, 2 for bronze, 1 for a finish, 20 at the most; the first time all four are finished pays a bonus,
// and so does the first time all four are gold. The activity's score is the series' points.

import { gatesThrough } from './roads.js';
import { usd } from '../../prices.js';

const RACES = [
    { name: 'Cobb Sprint', via: [{ district: 'village', county: 1 }, { landmark: 'city_atl_marietta' }] },
    { name: 'Depot Dash', via: [{ landmark: 'city_atl_woodstock' }, { landmark: 'city_atl_marietta' }] },
    { name: 'Lake Run', via: [{ district: 'village', county: 1 }, { landmark: 'city_atl_allatoona' }, { landmark: 'city_atl_woodstock' }] },
    { name: 'Perimeter Grand Tour', via: [{ landmark: 'city_atl_gwinnett' }, { landmark: 'city_atl_allatoona' }, { landmark: 'city_atl_woodstock' }, { landmark: 'city_atl_marietta' }] },
];
// (round 31: 2026 dollars, prices.js: purses and series bonuses are rewards)
const PURSE = { GOLD: usd('reward', 1800), SILVER: usd('reward', 1100), BRONZE: usd('reward', 600), none: usd('reward', 200) };
const POINTS = { GOLD: 5, SILVER: 3, BRONZE: 2 };
const RANK = { GOLD: 3, SILVER: 2, BRONZE: 1 };
const ALL_DONE = usd('reward', 2500), ALL_GOLD = usd('reward', 7500);
const R_GATE = 10;
const fmt = (s) => `${Math.floor(s / 60)}:${Math.floor(s % 60) < 10 ? '0' : ''}${Math.floor(s % 60)}`;
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

export function perimeterSeries(CG, game) {
    const routes = [];                          // each race's gates, laid the first time it is run
    // the series' standing, saved with the city's game
    const cup = () => {
        const p = CG.prog;
        let c = p.atl_series_cup;
        if (!c || typeof c !== 'object' || !Array.isArray(c.medal) || !Array.isArray(c.best)) c = p.atl_series_cup = { next: 0, medal: [null, null, null, null], best: [null, null, null, null], done: false, gold: false };
        return c;
    };
    const points = (c) => { let n = 0; for (let i = 0; i < RACES.length; i++) if (c.best[i] !== null) n += POINTS[c.medal[i]] || 1; return n; };
    const lay = (i, startK) => {
        if (routes[i]) return routes[i];
        const net = game.net, stops = [startK.edge.b];
        RACES[i].via.forEach((rule, k) => {
            const p = CG.place(rule, `atl_series:${i}:${k}`);
            if (!p) return;
            const id = net.nearestNode(p.x, p.z);
            if (id !== stops[stops.length - 1]) stops.push(id);
        });
        stops.push(startK.edge.a);              // home: the other end of the start's own street
        const gates = stops.length > 2 ? gatesThrough(net, stops, 150) : null;
        if (gates) routes[i] = gates;
        return gates;
    };
    const setNote = (s) => { s.note = `Race ${s.race + 1}/${RACES.length}: ${RACES[s.race].name} &middot; gate ${Math.min(s.i + 1, s.gates.length)}/${s.gates.length} &middot; gold ${fmt(s.gates.par)}`; };

    return {
        id: 'atl_series', name: 'Perimeter Series', blurb: 'four street races on the county roads: a medal a race, points for the series', kind: 'drive',
        color: 0xff8a1a, r: 4, unit: 'pts',
        at: { landmark: 'city_atl_ballpark' },
        start(run) {
            const g = game, v = g.vehicle, def = this;
            if (!v || (v.type !== 'car' && v.type !== 'bike')) { g.ui.message('The series is for cars and motorbikes', 3); return false; }
            const c = cup(), race = c.next % RACES.length;
            const k = CG.kerb(def.p.x, def.p.z, 'lane', 200);
            if (!k || !k.edge) return false;
            const gates = lay(race, k);
            if (!gates) { g.ui.message('The roads for this race are closed today', 3); return false; }
            v.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw);
            v.vel.set(0, 0, 0);
            const s = run.s = { race, gates, i: 0, t: -3, count: 4, start: { x: k.x, z: k.z }, note: '' };
            setNote(s);
            g.ui.message(`Race ${race + 1} of ${RACES.length}: ${RACES[race].name}, ${(gates.len / 1000).toFixed(1)} km. Gold in ${fmt(gates.par)}.`, 5);
            return true;
        },
        update(run, dt) {
            const g = game, s = run.s, v = g.vehicle, G = s.gates;
            if (g.mode !== 'drive' || !v) return 'fail:You left the car';
            s.t += dt;
            if (s.t < 0) {
                // held on the line for the count
                if (v.controls) { v.controls.throttle = 0; v.controls.brake = 1; }
                const n = Math.ceil(-s.t);
                if (n !== s.count) { s.count = n; g.ui.big(n === 3 ? '3' : n === 2 ? '2' : '1', 0.9); if (g.audio) g.audio.beep(0); }
            } else {
                if (s.count) { s.count = 0; g.ui.big('GO!', 1); if (g.audio) g.audio.beep(1); }
                if (s.t > G.par * 3.5) return 'fail:Out of time';
                if (CG.near(G[s.i], R_GATE)) {
                    s.i++;
                    if (g.audio) g.audio.beep(2);
                    if (s.i >= G.length) return this.flag(run);
                    setNote(s);
                }
            }
            const p = G[s.i];
            run.timer = Math.max(0, s.t); run.note = s.note;
            CG.route(p, s.i === G.length - 1 ? 'Finish' : 'Gate');
            CG.gate(p, G[s.i + 1] || null, s.i > 0 ? G[s.i - 1] : s.start);
            return undefined;
        },
        // over the line: the medal, the purse, the series' standing
        flag(run) {
            const s = run.s, t = s.t, par = s.gates.par, c = cup(), i = s.race;
            const medal = CG.medal(t, [par, par * 1.15, par * 1.35], true);
            let pay = Math.round(PURSE[medal || 'none'] * (1 + 0.25 * i));
            if (c.best[i] === null || t < c.best[i]) c.best[i] = Math.round(t * 100) / 100;
            if ((RANK[medal] || 0) > (RANK[c.medal[i]] || 0)) c.medal[i] = medal;
            c.next = (i + 1) % RACES.length;
            let extra = '';
            if (!c.done && c.best.every((b) => b !== null)) { c.done = true; pay += ALL_DONE; extra = `, the series finished: +${money(ALL_DONE)}`; }
            if (!c.gold && c.medal.every((m) => m === 'GOLD')) { c.gold = true; pay += ALL_GOLD; extra += `, every race gold: +${money(ALL_GOLD)}`; }
            const pts = points(c);
            run.result = { score: pts, unit: 'pts', low: false, pay, medal, text: `${RACES[i].name} in ${fmt(t)}, the series at ${pts} points${extra}` };
            return 'done';
        },
        end() { CG.gate(null); },
        auto(run) { const s = run.s; if (s.t >= 0) CG.tp(s.gates[s.i]); },
    };
}
