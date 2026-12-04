// A city's places for things to do (round 21): hospitals, police stations, garages, bike dealers, gun
// shops and taxi ranks, by rule from the city's own map.
//
// The game's rules put these at the kerb near the middle of chosen districts (world/lots.js,
// world/districts/index.js); in a city each of those districts stands for the city district most like
// it (world/plan.js `alias`), so every kind is there already. This pass makes them the city's own:
//   - where the map names real ones (hospitals, police stations, car repair shops, motorcycle and gun
//     shops), those are used, spread out over the city, each at the kerb of its nearest street with
//     its real name; the rule's own are kept only in the belt, which the map does not cover
//   - what is left of the rule's own is named after its district ("Chelsea taxi rank")
// Nothing here is a coordinate: a place is a kind of thing on the map, or a kind of district.
import { CITY_DEF } from '../../data/cities/index.js';

const REAL = {
    hospitals: { re: /^hospital$/, max: 8, sep: 1400 },
    police: { re: /^police$/, max: 10, sep: 1100 },
    garages: { re: /^(car_repair|shop:car_repair)$/, max: 10, sep: 1300 },
    bikes: { re: /^shop:motorcycle$/, max: 5, sep: 1500 },
    gunshops: { re: /^shop:(weapons|guns|hunting)$/, max: 8, sep: 1200 },
};
const NAMES = {
    hospitals: (d) => `${d} Medical Center`, police: (d) => `${CITY_DEF.police || 'Police'}, ${d} precinct`, garages: (d) => `${d} Auto & Tune`,
    bikes: (d) => `${d} Motorcycles`, gunshops: (d) => `${d} Arms`, taxi: (d) => `${d} taxi rank`,
};

export function citySpots(C, plan, kerbSpot, DISTRICTS) {
    const M = plan.miami; if (!M) return;
    const dname = (x, z) => { const d = plan.districtNear(x, z); return d === 255 ? CITY_DEF.name : DISTRICTS[d].name; };
    // (a place the Miami land's rules put where this world has nothing: out of every list)
    for (const k of Object.keys(C.spots)) { const L = C.spots[k]; if (!Array.isArray(L)) continue; for (let i = L.length - 1; i >= 0; i--) if (!(Math.abs(L[i].x) < 1e6 && Math.abs(L[i].z) < 1e6) || plan.heightAt(L[i].x, L[i].z) <= -39) L.splice(i, 1); }
    const inRegion = (s) => s.x > M.x0 && s.x < M.x0 + M.w && s.z > M.z0 && s.z < M.z0 + M.h;
    for (const kind of Object.keys(NAMES)) {
        const list = C.spots[kind]; if (!list) continue;
        const R = REAL[kind], real = [];
        if (R) for (const p of M.data.pois) {
            if (real.length >= R.max) break;
            if (!R.re.test(p.kind) || !p.name) continue;
            const x = M.x0 + p.x, z = M.z0 + p.z;
            if (real.some((s) => (s.px - x) ** 2 + (s.pz - z) ** 2 < R.sep * R.sep)) continue;
            const s = kerbSpot(x, z); if (!s || plan.heightAt(s.x, s.z) < 0.5) continue;
            real.push({ ...s, name: p.name, px: x, pz: z, real: true });
        }
        const seen = new Set();
        const own = list.filter((s) => (real.length >= 2 ? !inRegion(s) : true));
        for (const s of own) { let n = NAMES[kind](dname(s.x, s.z)); if (seen.has(n)) n += ' ' + (seen.size + 1); seen.add(n); s.name = n; }
        list.length = 0;
        for (const s of real) list.push(s);
        for (const s of own) if (!list.some((q) => (q.x - s.x) ** 2 + (q.z - s.z) ** 2 < 200 * 200)) list.push(s);
    }
}
