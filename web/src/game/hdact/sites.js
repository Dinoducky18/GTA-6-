// sbs-hd-activities: where the new side jobs start, as plain data.
//
// Nothing here names a coordinate of the current map: each row names a kind of district
// (world/plan.js DISTRICTS[].kind) and the n-th district of that kind, and the start is
// put at the kerb of a road of the given classes nearest that district's seed, as the
// county races do (activities_county.js startIn). A district kind the map does not have
// is skipped, so a smaller or a larger map simply gets fewer or more.
//
// New areas (another session's map, a DLC county) add their own rows with
// addJobSites([...]) before the game starts (at import time is fine):
//
//   { job: 'courier' | 'ladder', name, district: '<kind>', n: 0, roads: ['AVENUE', ...] }
//   { job: 'courier' | 'ladder', name, x, z }          an exact place (snapped to the kerb)
//
// The existing service jobs (taxi ranks, tow yards, paramedic and fire stations) keep
// their own bases (actsites.js, jobs.js); this table is for the two new kinds only.

export const JOB_SITES = [
    // courier depots: a desk at the kerb, any car or van starts a shift
    { job: 'courier', name: 'Swiftbox Couriers', district: 'downtown', n: 0, roads: ['AVENUE', 'STREET'] },
    { job: 'courier', name: 'Parcel Point Midtown', district: 'midtown', n: 1, roads: ['AVENUE', 'STREET'] },
    { job: 'courier', name: 'Bayline Parcels', district: 'docks', n: 0, roads: ['AVENUE', 'STREET', 'RESID'] },
    { job: 'courier', name: 'Brightwater Post and Pack', district: 'village', n: 0, roads: ['STREET', 'RESID', 'AVENUE', 'RURAL'] },
    { job: 'courier', name: 'Cedar Fork Freight Desk', district: 'town', n: 0, roads: ['STREET', 'RURAL', 'RESID'] },
    { job: 'courier', name: 'Keys Island Couriers', district: 'keytown', n: 0, roads: ['STREET', 'RESID', 'AVENUE', 'RURAL'] },
    // street-racing meets: any meet offers the next rival on the ladder
    { job: 'ladder', name: 'Underpass Meet', district: 'towers', n: 0, roads: ['AVENUE', 'STREET'] },
    { job: 'ladder', name: 'Foundry Lot Meet', district: 'foundry', n: 0, roads: ['AVENUE', 'STREET', 'RESID'] },
    { job: 'ladder', name: 'Maple Strip Meet', district: 'suburb', n: 2, roads: ['STREET', 'AVENUE', 'RESID'] },
    { job: 'ladder', name: 'Quarry Road Meet', district: 'quarry', n: 0, roads: ['RURAL', 'STREET', 'DIRT'] },
];

export function addJobSites(list) {
    for (const r of list || []) if (r && (r.job === 'courier' || r.job === 'ladder') && r.name) JOB_SITES.push(r);
}

// Where each row lands: [{ job, name, x, z, y, yaw, edge, t, id }] (rows that find no road are left out).
// act: game.activities (kerbSpot, county.startIn); DISTRICTS and ROAD from world/plan.js.
export function placeJobSites(act, DISTRICTS, ROAD, inMap = null) {
    const out = [], used = [];
    let id = 0;
    for (const r of JOB_SITES) {
        let sp = null;
        try {
            if (Number.isFinite(r.x) && Number.isFinite(r.z)) sp = act.kerbSpot(r.x, r.z, 0, 400);
            else {
                const ds = DISTRICTS.filter((d) => d.kind === r.district)[r.n | 0];
                if (!ds || !act.county || !act.county.startIn) continue;
                const cls = (r.roads || ['AVENUE', 'STREET']).map((k) => ROAD[k] && ROAD[k].id).filter((v) => v !== undefined);
                sp = act.county.startIn(ds, cls, 500);
            }
        } catch (e) { sp = null; }
        if (!sp || !Number.isFinite(sp.x)) continue;
        if (inMap && !inMap(sp.x, sp.z)) continue;
        // (two rows that land on the same spot: the second is left out)
        if (used.some((u) => (u.x - sp.x) ** 2 + (u.z - sp.z) ** 2 < 60 * 60)) continue;
        // (clear of the other markers: moved a little along the road, or left out)
        const clash = (x, z) => (act.markers || []).some((m) => !m.hidden && !m.fare && (m.x - x) ** 2 + (m.z - z) ** 2 < 40 * 40);
        if (clash(sp.x, sp.z)) {
            let moved = null;
            for (const d of [80, -80, 160, -160, 240, -240]) { const q = act.kerbSpot(sp.x + Math.sin(sp.yaw) * d, sp.z + Math.cos(sp.yaw) * d, 0, 120); if (q && !clash(q.x, q.z)) { moved = q; break; } }
            if (!moved) continue;
            sp = moved;
        }
        used.push(sp);
        out.push({ job: r.job, name: r.name, x: sp.x, z: sp.z, y: sp.y, yaw: sp.yaw, edge: sp.edge, t: sp.t, id: id++ });
    }
    return out;
}
