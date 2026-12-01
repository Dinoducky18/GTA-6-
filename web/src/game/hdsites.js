// (HD map) Markers and hooks for the things to do on the HD edition's new land (world/hd/). Only the
// places and the way in: the activities themselves are another piece of work (branch sbs-hd-activities),
// which registers what each marker does:
//
//   game.hdSites.list                      [{ id, kind, name, x, z, district, ...extra }] (ids 'hd:<kind>:<n>')
//   game.hdSites.on(kind, fn)              fn(site, game) runs when the player presses E at a marker of that
//                                          kind; until a kind has a hook its markers are on the maps only
//   game.hdSites.near                      the marker within reach of the player, or null
//
// Kinds placed:
//   flight     Sawtooth Field's apron (flying lessons, charter flights)        airport, runway: { x0, x1, z }
//   heli       the helipad at Sawtooth Field (helicopter tours)
//   marina     the yacht basin's piers in Coquina Grove (boat hire, charters)
//   lake       the jetties and cabins of Tallow Lake (fishing, canoe hire)
//   farm       Redbank Farms and Sugarloaf Plains (tractor jobs, crop dusting)
//   beach      Palmetto Beach (beach games)
//   motorway   the Sunrise Motorway's west end (a time trial along it)
//   gallery    Lumen Yards (the mural tour)
//   market     Calle Verde (the street market)
// Plain data from the plan (planHDSites runs in node.js too: web/test/hdmap.mjs); the same plan gives the
// same markers and ids.

import { DISTRICTS, HD_AIRPORT, HIGHWAYS, GRID } from '../world/plan.js';
import { HD } from '../core/edition.js';
import { TALLOW_LAKE, HD_PLACES } from '../world/hd/hdplan.js';

const REACH = 4.5;

export function planHDSites(plan, C) {
    const out = [];
    if (!DISTRICTS.some((d) => d.hd)) return out;
    const n = {};
    const byName = (nm) => DISTRICTS.find((d) => d.hd && d.name === nm);
    // a spot at the kerb of the nearest street of the new land (or the point itself where there is none)
    const kerb = (x, z, r = 300) => {
        const nr = plan.nearestLattice(x, z, r, (e) => !e.hd);
        if (!nr) return { x, z, edge: -1 };
        const e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b], dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const side = ((x - nr.x) * -dz + (z - nr.z) * dx) >= 0 ? 1 : -1, off = 7.5 * side;
        return { x: nr.x - dz * off, z: nr.z + dx * off, edge: e.id };
    };
    const add = (kind, name, p, extra = {}) => {
        const k = (n[kind] = (n[kind] || 0) + 1) - 1;
        const d = plan.districtNear(p.x, p.z), ds = DISTRICTS[d];
        out.push({ id: `hd:${kind}:${k}`, kind, name, x: p.x, z: p.z, edge: p.edge ?? -1, district: ds ? ds.name : '', ...extra });
    };
    const A = HD_AIRPORT;
    add('flight', 'Sawtooth Field flight desk', kerb(A.x - 300, A.z - A.b - 20), { runway: { x0: A.x - A.len / 2, x1: A.x + A.len / 2, z: A.z }, apron: { x: A.x - 240, z: A.z - 150 } });
    const heli = ((C && C.landmarks && C.landmarks.helipads) || [])[0];
    add('heli', 'Sawtooth Field helipad', heli ? { x: heli.x, z: heli.z, edge: -1 } : kerb(A.x + A.len / 2 - 120, A.z - A.b - 60));
    // the marina: the water's edge nearest the yacht basin
    const m = HD_PLACES.marina;
    let mx = m.x, mz = m.z; for (let k = 0; k < 120 && plan.heightRaw(mx, mz) > 0.6; k++) mx += 6;
    add('marina', 'Coquina Grove yacht basin', { x: mx - 8, z: mz, edge: -1 }, { water: [mx + 30, mz] });
    const grove = byName('Coquina Grove');
    if (grove) add('marina', 'Coquina Grove boat slips', kerb(grove.seed[0] + 600, grove.seed[1] + 300));
    const L = TALLOW_LAKE;
    add('lake', 'Tallow Lake jetty', kerb(L.x, L.z - L.r / 1.25 - 60), { water: [L.x, L.z] });
    add('lake', 'Tallow Lake cabins', kerb(L.x + L.r + 80, L.z), { water: [L.x, L.z] });
    for (const nm of ['Redbank Farms', 'Sugarloaf Plains']) { const d = byName(nm); if (d) add('farm', `${nm} farmyard`, kerb(d.seed[0], d.seed[1])); }
    const beach = byName('Palmetto Beach');
    if (beach) add('beach', 'Palmetto Beach', kerb(beach.seed[0] + 200, beach.seed[1]));
    const mw = HIGHWAYS.find((h) => h.hd && h.ew);
    if (mw) { const z = GRID.z0 + mw.idx * GRID.pitch; add('motorway', 'Sunrise Motorway time trial', kerb(-6000, z, 600), { dir: [1, 0] }); }
    const arts = byName('Lumen Yards');
    if (arts) add('gallery', 'Lumen Yards mural tour', kerb(arts.seed[0], arts.seed[1]));
    const hv = byName('Calle Verde');
    if (hv) add('market', 'Calle Verde street market', kerb(hv.seed[0] + 100, hv.seed[1] - 60));
    return out;
}

const CAT = { name: 'New areas (HD)', kind: 'hd place', color: '#ffc837', icon: 'star' };

export function installHDSites(game) {
    if (!HD) return null;
    const hooks = new Map();
    let list = null;
    const sys = {
        perfName: 'hd sites',
        get list() { if (!list) list = planHDSites(game.world.plan, game.world.content); return list; },
        near: null,
        on(kind, fn) { hooks.set(kind, fn); },
        hooks,
        _t: 0,
        _offer: { pri: 4, text: '', e: () => sys.use() },
        use() { const s = sys.near, fn = s && hooks.get(s.kind); if (fn) fn(s, game); },
        update(dt, g) {
            sys._t -= dt;
            if (sys._t <= 0) {
                sys._t = 0.25;
                const P = g.playerPos(), L = sys.list;
                let best = null, bd = REACH * REACH;
                for (let i = 0; i < L.length; i++) { const s = L[i], d = (s.x - P.x) ** 2 + (s.z - P.z) ** 2; if (d < bd && hooks.has(s.kind)) { bd = d; best = s; } }
                sys.near = best;
                if (best) sys._offer.text = `E: ${best.name}`;
            }
            if (sys.near && !(g.activities && g.activities.current)) {
                const C = g.crimes;
                if (C && C.offer) C.offer(sys._offer);
                else { g.ui.hint(sys._offer.text); if (g.input.consume('start')) sys.use(); }
            }
        },
        blips(out) {
            const L = sys.list;
            for (let i = 0; i < L.length; i++) { const s = L[i]; out.push(s.blip || (s.blip = { x: s.x, z: s.z, cat: 'hd', icon: CAT.icon, color: CAT.color, size: 4, label: s.name, kind: CAT.kind })); }
        },
    };
    if (game.ui && game.ui.mapCategory) game.ui.mapCategory('hd', CAT);
    game.systems.push(sys);
    game.hdSites = sys;
    return sys;
}
