// The places of a city (round 21): what the game puts by rule is there and can be reached.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=newyork node web/test/city_places.mjs
// A new game is started in the city. The test then looks for a hospital, a police station, a gun shop,
// a tuning garage, a taxi rank, a bank, a store to rob, a safehouse (a home of the four), a flight
// point and the four people of the city, and for each place checks that it stands on dry land at a
// street and that the street can be driven to from where the game starts (a search over the road
// plan). The player's car is put at four of them for pictures (web/test/shots/r21/<city>/place_<kind>.jpg).
// It also lists the phone's apps (Flights among them) and the names the map screen shows.
import path from 'node:path';
import { CITY, openCity, play, info, shotDir } from './lib/city.mjs';

let code = 0, o = null;
const fail = (m) => { console.log(`[city_places] FAIL ${m}`); code = 1; };
try {
    o = await openCity(CITY);
    const page = o.page;
    await play(page);
    const start = await info(page);
    // (banks and stores are chosen among the buildings as they are built round the player)
    await page.waitForFunction(() => { const P = window.__NH.crimes && window.__NH.crimes.places; return P && P.banks.length > 0 && P.stores.length > 0; }, null, { timeout: 180000 }).catch(() => {});
    const r = await page.evaluate(() => {
        const g = window.__NH, w = g.world, plan = w.plan, C = w.content, P0 = g.playerPos();
        // which junctions can be driven to from the start
        const from = plan.nearestRoad(P0.x, P0.z, 600).edge.a, seen = new Uint8Array(plan.nodes.length), st = [from]; seen[from] = 1;
        while (st.length) { const v = plan.nodes[st.pop()]; for (const ei of v.edges) { const e = plan.edges[ei], n = e.a === v.id ? e.b : e.a; if (!seen[n]) { seen[n] = 1; st.push(n); } } }
        const look = (kind, list) => {
            const all = (list || []).filter(Boolean);
            let best = null, bd = 1e18;
            for (const s of all) { const d = (s.x - P0.x) ** 2 + (s.z - P0.z) ** 2; if (d < bd) { bd = d; best = s; } }
            if (!best) return { kind, n: 0 };
            const nr = plan.nearestRoad(best.x, best.z, 120);
            return { kind, n: all.length, name: best.name || '', x: Math.round(best.x), z: Math.round(best.z), dist: Math.round(Math.sqrt(bd)), ground: +w.groundAt(best.x, best.z).toFixed(1), road: nr ? Math.round(nr.dist) : -1,
                reach: !!nr && !!(seen[nr.edge.a] || seen[nr.edge.b]), district: w.districtName(best.x, best.z), names: all.slice(0, 5).map((s) => s.name).filter(Boolean) };
        };
        const S = C.spots, CP = g.crimes && g.crimes.places;
        const out = [look('hospital', S.hospitals), look('police', S.police), look('gunshop', S.gunshops), look('garage', S.garages), look('taxi', S.taxi),
            look('bank', CP && CP.banks), look('store', CP && CP.stores), look('safehouse', CP && CP.homes), look('flight', g.cities && g.cities.points)];
        return { out, cast: g.roster ? g.roster.chars.map((c) => c.name) : [], apps: g.phone ? g.phone.apps.map((a) => a.id) : [], police: (g.ui.maps && g.ui.maps.legend && g.ui.maps.legend.police) || '',
            fences: CP ? CP.fences.length : 0, chops: CP ? CP.chops.length : 0, boats: S.boats.length };
    });
    console.log(`[city_places] ${CITY}: start in ${start.district}; the four: ${r.cast.join(', ')}`);
    for (const p of r.out) {
        if (!p.n) { fail(`no ${p.kind}`); continue; }
        console.log(`[city_places] ${p.kind}: ${p.n}; nearest "${p.name}" in ${p.district}, ${p.dist} m away, ground ${p.ground} m, ${p.road} m from a street, ${p.reach ? 'reachable' : 'NOT reachable'}${p.names.length > 1 ? `; e.g. ${p.names.join(' | ')}` : ''}`);
        if (p.ground < 0.3) fail(`the ${p.kind} is not on dry land`);
        if (p.road < 0 || p.road > 60) fail(`the ${p.kind} is not at a street`);
        if (!p.reach) fail(`the ${p.kind} cannot be driven to`);
    }
    console.log(`[city_places] also: ${r.fences} fences, ${r.chops} chop shops, ${r.boats} boat spots; phone apps: ${r.apps.join(', ')}`);
    if (!r.apps.includes('flights')) fail('no Flights app on the phone');
    if (r.cast.length !== 4) fail(`${r.cast.length} characters`);
    for (const kind of ['hospital', 'police', 'bank', 'flight']) {
        const p = r.out.find((q) => q.kind === kind); if (!p || !p.n) continue;
        await page.evaluate(([x, z]) => { const g = window.__NH, nr = g.world.plan.nearestRoad(x, z, 300), s = g.laneSpot(nr.edge, nr.t); if (g.ownCar && g.mode !== 'drive') g.enterVehicle(g.ownCar, true); const v = g.vehicle; if (v) v.place(s.x, g.world.groundAt(s.x, s.z), s.z, s.yaw); }, [p.x, p.z]);
        await page.waitForTimeout(9000);
        await page.screenshot({ path: path.join(shotDir(), `place_${kind}.jpg`), type: 'jpeg', quality: 80 });
    }
} catch (e) { console.log(`[city_places] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[city_places] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[city_places] FAILED' : '[city_places] passed');
process.exit(code);
