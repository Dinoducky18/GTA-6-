// Jobs: the nearest activity or job of each kind (races, taxi ranks, deliveries, tow
// yards, callouts, bounties, sports, fishing ...) with how far it is and the player's
// best there. Choosing one sets the waypoint.

import { MAPKIND } from '../activities_map.js';
import { row, line, dist, ICON } from './kit.js';

const TIMED = { sprint: 1, circuit: 1, trial: 1, drag: 1, offroad: 1, dirtbike: 1, boatrace: 1, airrace: 1, race: 1 };
const OLD = { race: 'Street race', taxi: 'Taxi rank', delivery: 'Delivery depot', drag: 'Drag strip', boatrace: 'Boat race' };
const ENCOUNTER = { lift: 1, robbery: 1, chase: 1 };
const time = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

// [{ kind, name, place, x, z, d, best }], nearest first.
export function nearestJobs(game) {
    const A = game.activities, p = game.playerPos(), by = new Map();
    if (!A) return [];
    const pr = game.progress || {}, acts = pr.acts || {}, races = pr.races || {};
    const take = (kind, name, place, x, z, best) => {
        const d = Math.hypot(x - p.x, z - p.z), cur = by.get(name);
        if (!cur) by.set(name, { kind, name, place, x, z, d, best });
        else if (d < cur.d) { cur.place = place; cur.x = x; cur.z = z; cur.d = d; cur.best = best; cur.kind = kind; }
    };
    const bestOf = (kind, rec, raceId) => {
        const t = raceId !== undefined ? races[raceId] : undefined;
        if (t > 0) return `best ${time(t)}`;
        if (!rec) return '';
        if (rec.b !== undefined) return `best ${TIMED[kind] ? time(rec.b) : rec.b}`;
        return rec.n ? `done ${rec.n} time${rec.n > 1 ? 's' : ''}` : '';
    };
    for (const m of A.markers) {
        if (m.hidden || m.fare || !OLD[m.type]) continue;
        const name = (m.kindInfo && m.kindInfo.name) || OLD[m.type];
        take(m.type, name, m.race ? m.race.name : m.name || name, m.x, m.z, bestOf(m.type, null, m.race ? m.race.id : undefined));
    }
    const map = A.map;
    if (map && map.sites) for (const s of map.sites) {
        if (ENCOUNTER[s.kind]) continue;
        const k = MAPKIND[s.kind];
        take(s.kind, k ? k[3] : s.kind, s.name, s.x, s.z, bestOf(s.kind, acts[s.id], s.race ? s.race.id : undefined));
    }
    return [...by.values()].sort((a, b) => a.d - b.d);
}

export function jobsApp(game, phone) {
    const open = (s) => {
        const list = nearestJobs(game);
        if (!list.length) { line(s, 'Nothing to do has been found yet.'); return null; }
        let set = null;
        for (const e of list) {
            const r = row(s, { title: e.name, sub: e.best ? `${e.place}, ${e.best}` : e.place, right: dist(e.d), pick: () => {
                game.nav.setWaypoint(e.x, e.z, e.place);
                if (set) set.classList.remove('done');
                set = r; r.classList.add('done');
                phone.picked = { app: 'jobs', kind: e.kind, x: e.x, z: e.z, label: e.place };
            } });
            r.dataset.kind = e.kind;
        }
        return null;
    };
    return { id: 'jobs', name: 'Jobs', icon: ICON.jobs, open };
}
