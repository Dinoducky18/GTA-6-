// For `node web/test/counties.mjs --probe web/test/fixtures/probe_activities.js`: the
// things to do on the map, per county and kind, and how each race starts (the angle
// between the car at the start and its first gate, radians; water and drag races start
// where they say).
(() => {
    const g = window.__NH, A = g.activities, W = g.world;
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const per = {};
    const out = []; A.blips(out);
    for (const b of out) { const c = W.countyAt(b.x, b.z); const k = `${c}:${b.cat}`; per[k] = (per[k] || 0) + 1; }
    const races = [...A.races, ...(A.county ? A.county.races : [])].map((r) => {
        let off = 0;
        if (r.start.edge) { const s = g.laneSpot(r.start.edge, r.start.t), cp = r.checkpoints[0]; off = Math.abs(wrap(Math.atan2(cp.x - s.x, cp.z - s.z) - s.yaw)); }
        return `${r.id} ${r.name} [${W.countyAt(r.start.x, r.start.z)}] ${r.checkpoints.length} gates ${Math.round(r.length)} m par ${r.par}s off ${off.toFixed(2)}`;
    });
    return { markers: per, races, cards: A.cards.length + (A.county ? A.county.cards.length : 0), ramps: A.ramps.length, fleet: g.fleet.slots.length, inScene: g.vehicles.filter((v) => v.rental).length };
})()
