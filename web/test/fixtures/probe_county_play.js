// For `node web/test/counties.mjs --set none --probe web/test/fixtures/probe_county_play.js`:
// starts each kind of new activity once (a delivery, the driving range, a county race, a
// water race without a boat) and steps the activities a few frames, catching any error;
// the nightlife places in full detail round Coral Beach after the camera has been there.
(() => {
    const g = window.__NH, A = g.activities, K = A.county, out = {};
    const step = (n) => { for (let k = 0; k < n; k++) A.update(1 / 60, g); };
    const tryIt = (name, fn) => { try { out[name] = fn(); } catch (e) { out[name] = 'ERROR ' + e.message; } };
    tryIt('delivery', () => { K.startDelivery('Seaport freight'); step(5); const c = A.current; const r = c ? `${c.kind} to ${c.where}, ${Math.round(c.dist)} m, ${c.limit} s` : 'none'; A.endActivity(); return r; });
    tryIt('range', () => { const m0 = g.money; K.startRange(); step(3); for (let k = 0; k < 5; k++) { g.input.consume && 0; A.current.last = A.current.last; } const r = A.current ? A.current.kind : 'none'; A.endActivity(); return `${r}, paid ${m0 - g.money}`; });
    tryIt('race', () => { const r = K.races.find((x) => x.start.edge); A.startRace(r); step(10); const c = A.current; const s = c ? `${c.race.name} gate ${c.idx}/${c.race.checkpoints.length}` : 'none'; A.endActivity(); return s; });
    tryIt('boatrace', () => { const r = K.races.find((x) => x.water); r.marker.onStart(); return A.current ? 'started (should not be without a boat)' : 'refused without a boat'; });
    tryIt('drag', () => { const r = K.races.find((x) => x.name === 'Airstrip Drag'); r.marker.onStart(); step(5); const s = A.current ? 'started' : 'none'; A.endActivity(); return s; });
    tryIt('blips', () => { const b = []; A.blips(b); return b.length; });
    tryIt('nightlife', () => g.world.nightlifeNear(g.camera.position.x, g.camera.position.z, 2000).length);
    return out;
})()
