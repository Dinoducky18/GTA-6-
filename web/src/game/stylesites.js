// Where the clothes shops, the barbers and the tattoo parlours are (style.js runs them).
// Chosen by rule from the plan of the land, as actsites.js chooses the things to do: the
// county, the kind of district, the class of road. Nothing names a coordinate; the same
// plan gives the same shops with the same ids in every game. Plain data: no meshes, so
// node.js can run it.
//
//   planStyleSites(plan, { existing }) -> [{ id, kind: 'clothes' | 'barber' | 'tattoo', band,
//       name, x, z, yaw, edge, t, county, district }]
//
// Each kind of shop has the kinds of district it belongs in, best first, how many a
// county gets and how far apart they are kept: the designer boutique only in Meridian's
// centre, the outdoor and work-wear store only in Cedar Fork, discount stores where rents
// are low, the high-street chain on the high streets, barbers and tattoo parlours among
// them.

import { DISTRICTS, ROAD, ROAD_BY_ID } from '../world/plan.js';
import { BANDS, BARBER_NAMES, TATTOO_NAMES } from './styledata.js';

const R = ROAD;
// [county, kind, band, how many, kinds of district (best first), metres apart]
const WANT = [
    [0, 'clothes', 2, 2, ['downtown', 'midtown', 'towers', 'deco'], 1500],
    [0, 'clothes', 1, 4, ['downtown', 'midtown', 'beach', 'deco', 'towers', 'civic', 'old', 'blocks'], 1300],
    [0, 'clothes', 0, 3, ['old', 'blocks', 'docks', 'industry', 'foundry', 'beach', 'port'], 1500],
    [0, 'barber', -1, 4, ['old', 'blocks', 'midtown', 'downtown', 'villas', 'deco', 'civic'], 1200],
    [0, 'tattoo', -1, 3, ['beach', 'old', 'docks', 'deco', 'blocks', 'foundry'], 1500],
    [1, 'clothes', 1, 3, ['village', 'suburb'], 1800],
    [1, 'clothes', 0, 2, ['suburb', 'village'], 2000],
    [1, 'barber', -1, 3, ['village', 'suburb'], 1800],
    [1, 'tattoo', -1, 2, ['suburb', 'village'], 2500],
    [2, 'clothes', 3, 3, ['town', 'farm', 'woods', 'quarry', 'forest'], 2000],
    [2, 'clothes', 0, 1, ['town', 'farm'], 1500],
    [2, 'barber', -1, 2, ['town', 'farm', 'woods'], 2500],
    [2, 'tattoo', -1, 1, ['town', 'farm'], 1500],
];
function hashE(n) { let h = Math.imul(n | 0, 2654435761) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

export function planStyleSites(plan, opts = {}) {
    const nodes = plan.nodes, edges = plan.edges, sites = [];
    const existing = opts.existing || [];
    // the roads a shop can stand on, with their district: a pavement (or, in the country, a verge)
    const cand = [];
    // (the Miami quarter's streets in a pass of their own after the map's: the shops there were keep their places and ids)
    let miamiPass = false;
    let hdPass = false;      // (HD map: and the new land's after them)
    const candidates = () => {
    cand.length = 0;
    for (const e of edges) {
        if (!!e.miami !== miamiPass || !!e.hd !== hdPass || e.hdLink) continue;
        if (e.len < 30 || e.cls === R.HIGHWAY.id || e.cls === R.DIRT.id || e.cls === R.LANE.id) continue;
        const A = nodes[e.a], B = nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
        if (!(plan.heightRaw(mx, mz) > 0.6)) continue;
        const d = plan.district(mx, mz), ds = DISTRICTS[d];
        if (!ds) continue;
        const cls = ROAD_BY_ID[e.cls];
        if (!(cls.walk > 0) && ds.county !== 2) continue;
        cand.push({ e, mx, mz, ds, shop: e.cls === R.AVENUE.id || e.cls === R.STREET.id ? 0.35 : 0 });
    }
    };
    const counts = {};
    const pass = (WANTS, prefix) => WANTS.forEach((w, wi) => {
        const [county, kind, band, n, kinds, apart] = w;
        const list = [];
        for (const c of cand) {
            if (c.ds.county !== county) continue;
            const rank = kinds.indexOf(c.ds.kind);
            if (rank < 0) continue;
            list.push({ c, score: -rank * 0.6 + c.shop + hashE(c.e.id * 13 + wi * 977) * 0.9 });
        }
        list.sort((a, b) => b.score - a.score || a.c.e.id - b.c.e.id);
        const mine = [];
        for (const gap of [apart, apart * 0.6, apart * 0.35]) {
            for (const { c } of list) {
                if (mine.length >= n) break;
                const e = c.e, A = nodes[e.a], B = nodes[e.b], cls = ROAD_BY_ID[e.cls];
                const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, side = hashE(e.id * 7 + 3) < 0.5 ? 1 : -1;
                const off = (cls.width / 2 + (cls.walk > 0 ? Math.max(1.2, cls.walk * 0.5) : 3.2)) * side;
                const x = c.mx - dz * off, z = c.mz + dx * off;
                if (!(plan.heightRaw(x, z) > 0.6)) continue;
                if (mine.some((s) => Math.hypot(s.x - x, s.z - z) < gap)) continue;
                if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < 90)) continue;
                if (existing.some((s) => Math.abs(s.x - x) < 45 && Math.abs(s.z - z) < 45)) continue;
                const key = kind === 'clothes' ? `clothes${band}` : kind, k = (counts[key] = (counts[key] || 0) + 1);
                const base = kind === 'clothes' ? BANDS[band].name : kind === 'barber' ? BARBER_NAMES[(k - 1) % BARBER_NAMES.length] : TATTOO_NAMES[(k - 1) % TATTOO_NAMES.length];
                const site = { id: `${prefix}${key}_${county}_${mine.length}`, kind, band, name: kind === 'clothes' && n > 1 ? `${base}, ${c.ds.name}` : base, brand: base, x, z, yaw: Math.atan2(dz * side, -dx * side), edge: e.id, t: 0.5, county, district: c.ds.name };
                mine.push(site); sites.push(site);
            }
            if (mine.length >= n) break;
        }
    });
    candidates(); pass(WANT, '');
    if (plan.miami) { miamiPass = true; candidates(); pass(WANT_MIAMI, 'mia_'); }
    if (edges.some((e) => e.hd)) { miamiPass = false; hdPass = true; candidates(); pass(WANT_HD, 'hd_'); }
    return sites;
}
// (HD map) the new land's own (ids 'hd_...'): boutiques in the financial district and on the beach, the
// high street chain in Calle Verde and Lumen Yards, barbers in Calle Verde, tattoo parlours in Lumen
// Yards, the work-wear store in Orange Hollow
const WANT_HD = [
    [0, 'clothes', 2, 1, ['towers', 'deco'], 1500],
    [0, 'clothes', 1, 2, ['old', 'blocks', 'deco'], 1300],
    [0, 'clothes', 0, 1, ['old', 'blocks'], 1500],
    [0, 'barber', -1, 2, ['old', 'blocks'], 1200],
    [0, 'tattoo', -1, 1, ['blocks', 'deco'], 1500],
    [2, 'clothes', 3, 1, ['town', 'farm'], 2500],
];
// The Miami quarter's own (ids 'mia_...'): boutiques on Collins and in Brickell, the high
// street chain in South Beach, Brickell and Wynwood, a discount store in Little Havana,
// barbers in Little Havana and Overtown, tattoo parlours in Wynwood and on South Beach.
const WANT_MIAMI = [
    [0, 'clothes', 2, 2, ['deco', 'towers'], 1500],
    [0, 'clothes', 1, 3, ['deco', 'towers', 'midtown'], 1300],
    [0, 'clothes', 0, 2, ['old', 'blocks'], 1500],
    [0, 'barber', -1, 3, ['old', 'blocks', 'midtown'], 1200],
    [0, 'tattoo', -1, 2, ['midtown', 'deco'], 1500],
];
