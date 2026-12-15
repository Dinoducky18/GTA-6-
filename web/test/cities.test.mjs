// The plan of each city (round 21), in node.js: no browser.
//   node web/test/cities.test.mjs [--city newyork]      (default: every city that is ready and has its map file)
// A city is chosen before the game's modules are read, so each city is checked in a process of its own.
// For each: the plan builds (time and land printed); the world is the city's rectangle and its belt;
// at least 100 square km of land; every junction can be reached from every other; every junction has
// at most one road to each side and each road is listed at both ends; every district of the city's
// module has land and streets, and the belt's districts have streets; no district of the Miami land
// has any land; a flight point is on a street; the places the rules put by kind are there (hospital,
// police, gun shop, garage, taxi rank), each on land at a street; a chunk of the centre builds with
// buildings; the water has a name; the start point is on a street.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };

if (!process.env.NH_CITY_CHILD) {
    const { CITY_IDS } = await import(src('core/city.js'));
    const only = arg('city', '');
    let code = 0, n = 0;
    for (const id of CITY_IDS) {
        if (id === 'miami' || (only && id !== only)) continue;
        const def = (await import(src(`data/cities/${id}.js`))).default;
        const file = path.join(here, '..', 'models', def.pack ? 'regions' : 'cities', `${id}.bin.gz`);      // (round 31: a Content pack region's map is in models/regions/)
        if (!def.ready || !fs.existsSync(file)) { console.log(`[cities] ${id}: not ready (${def.ready ? 'no map file' : 'ready: false'}), skipped`); continue; }
        n++;
        const r = spawnSync(process.execPath, ['--max-old-space-size=6000', fileURLToPath(import.meta.url)], { env: { ...process.env, NH_CITY_CHILD: id }, stdio: 'inherit' });
        if (r.status !== 0) code = 1;
    }
    // (round 22) no two playable characters, in any two cities, share a first name or the name they go by
    {
        const seen = new Map(), clash = [];
        for (const m of ['Mara', 'Dez', 'Lena', 'Tomas']) seen.set(m.toLowerCase(), 'miami');
        for (const id of CITY_IDS) {
            if (id === 'miami') continue;
            const def = (await import(src(`data/cities/${id}.js`))).default;
            for (const c of def.cast || []) for (const nm of new Set([String(c.name).split(' ')[0].toLowerCase(), String(c.short || '').toLowerCase()])) {
                if (!nm) continue;
                if (seen.has(nm) && seen.get(nm) !== id) clash.push(`${nm} (${seen.get(nm)} and ${id})`); else seen.set(nm, id);
            }
        }
        if (clash.length) { console.log(`[cities] FAIL first names used in two cities: ${clash.join(', ')}`); code = 1; } else console.log(`[cities] ${seen.size} first names of playable characters, none used twice`);
    }
    if (!n) { console.log('[cities] no city to check'); code = 1; }
    console.log(code ? '[cities] FAILED' : `[cities] all checks passed (${n} ${n === 1 ? 'city' : 'cities'})`);
    process.exit(code);
}

const id = process.env.NH_CITY_CHILD;
globalThis.__NH_FORCE_CITY = id;
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`[cities] ${id} FAIL ${msg}`); } };
const t0 = Date.now();
const P = await import(src('world/plan.js'));
const { CITY_DEF } = await import(src('data/cities/index.js'));
const R = await import(src('world/region.js'));
const { D, DISTRICTS, WORLD } = P;
const plan = new P.Plan(1);
plan.build();
const tPlan = Date.now() - t0;
const land = plan.countyAreas.reduce((a, b) => a + b, 0);
console.log(`[cities] ${id}: plan in ${(tPlan / 1000).toFixed(1)} s; world ${(WORLD.x1 - WORLD.x0) / 1000} x ${(WORLD.z1 - WORLD.z0) / 1000} km, region ${(R.REGION.w / 1000).toFixed(1)} x ${(R.REGION.h / 1000).toFixed(1)} km; land ${land.toFixed(1)} km2 (${plan.countyAreas.join(' / ')}); ${plan.nodes.length} junctions, ${plan.edges.length} roads, ${plan.miami.links.length} links to the belt, ${plan.miami.data.bld.n} building boxes, ${plan.miami.data.pois.length} named places`);
// (each city has its own size, 20 to 70 square km and more: the least it must have is its module's `minArea`, default 15)
const MIN = CITY_DEF.minArea || 15;
check(R.REGION.w * R.REGION.h >= MIN * 1e6, `the real area is ${(R.REGION.w * R.REGION.h / 1e6).toFixed(0)} km2, less than ${MIN}`);
check(land >= MIN, `only ${land.toFixed(0)} km2 of land`);
// every height and every junction is a number
{
    let bad = 0; for (let i = 0; i < plan.hm.length; i++) if (!Number.isFinite(plan.hm[i])) bad++;
    check(bad === 0, `${bad} cells of the height map are not numbers`);
    check(plan.nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z)), 'a junction without a place or a height');
    const br = plan.bridgeEdges || [];
    let steep = 0; for (const e of br) if (Math.abs(plan.nodes[e.a].y - plan.nodes[e.b].y) / e.len > 0.16) steep++;
    check(steep === 0, `${steep} bridge pieces steeper than 16 %`);
    console.log(`[cities] ${id}: ${br.length} bridge pieces, ${(br.reduce((a, e) => a + e.len, 0) / 1000).toFixed(1)} km of deck: ${[...new Set(br.map((e) => e.name).filter(Boolean))].slice(0, 10).join(', ')}`);
}
// one network
{
    const seen = new Uint8Array(plan.nodes.length), st = [0]; seen[0] = 1; let c = 1;
    while (st.length) { const v = plan.nodes[st.pop()]; for (const ei of v.edges) { const e = plan.edges[ei], w = e.a === v.id ? e.b : e.a; if (!seen[w]) { seen[w] = 1; c++; st.push(w); } } }
    check(c === plan.nodes.length, `${plan.nodes.length - c} junctions cannot be reached from the rest`);
}
// arms and edge lists
{
    let bad = 0;
    for (const n of plan.nodes) {
        const arms = n.arms.filter((a) => a >= 0);
        if (arms.length !== n.edges.length || new Set(arms).size !== arms.length) bad++;
        for (const ei of n.edges) { const e = plan.edges[ei]; if (e.a !== n.id && e.b !== n.id) bad++; }
    }
    check(bad === 0, `${bad} junctions with a road on no side or two on one`);
    check(plan.edges.every((e) => e.len >= 1 && plan.nodes[e.a] && plan.nodes[e.b]), 'a road without its ends');
}
// districts
{
    const cells = new Map(), roads = new Map();
    for (let k = 0; k < plan.dmap.length; k++) { const d = plan.dmap[k]; if (d !== D.SEA) cells.set(d, (cells.get(d) || 0) + 1); }
    for (const e of plan.edges) roads.set(e.district, (roads.get(e.district) || 0) + 1);
    const off = DISTRICTS.filter((d) => d.off && cells.get(d.id));
    check(!off.length, `districts of the Miami land have land here: ${off.map((d) => d.name).join(', ')}`);
    const real = DISTRICTS.filter((d) => d.miami), belt = DISTRICTS.filter((d) => d.belt);
    check(real.length === CITY_DEF.districts.length, 'the district list is not the city module\'s');
    const noLand = real.filter((d) => !cells.get(d.id)), noRoad = real.filter((d) => cells.get(d.id) > 600 && !roads.get(d.id));
    check(!noLand.length, `districts without land: ${noLand.map((d) => d.name).join(', ')}`);
    check(!noRoad.length, `districts without a street: ${noRoad.map((d) => d.name).join(', ')}`);
    for (const d of belt) check(roads.get(d.id) > 50, `the belt district ${d.name} has ${roads.get(d.id) || 0} roads`);
    check(DISTRICTS.every((d) => !d.off || (DISTRICTS[d.alias] && !DISTRICTS[d.alias].off)), 'an old district stands for no district of the city');
    const big = real.map((d) => [d.name, ((cells.get(d.id) || 0) * 256 / 1e6)]).sort((a, b) => b[1] - a[1]);
    console.log(`[cities] ${id}: ${real.length} districts (largest ${big.slice(0, 3).map((b) => `${b[0]} ${b[1].toFixed(1)} km2`).join(', ')}; smallest ${big.slice(-2).map((b) => `${b[0]} ${b[1].toFixed(2)} km2`).join(', ')}), belt: ${belt.map((d) => `${d.name} (${d.kind}, ${roads.get(d.id) || 0} roads)`).join(', ')}`);
    // the district at each seed is the district itself
    const wrong = real.filter((d) => plan.districtNear(d.seed[0], d.seed[1]) !== d.id);
    check(wrong.length <= 1, `seeds standing in another district: ${wrong.map((d) => d.name).join(', ')}`);
}
// flight points, water names, the start
{
    const fl = (CITY_DEF.flights || []).map((f) => { const p = R.toGame(f.lat, f.lon); return { name: f.name, nr: plan.nearestRoad(p[0], p[1], 900) }; });
    const heli = plan.miami.data.pois.filter((p) => p.kind === 'heliport' || p.kind === 'aerodrome' || p.kind === 'terminal');
    check(fl.some((f) => f.nr) || heli.length > 0, 'no flight point at a street');
    console.log(`[cities] ${id}: flight points ${fl.filter((f) => f.nr).map((f) => f.name).join(', ') || 'none'}; on the map: ${heli.map((p) => p.name).slice(0, 6).join(', ') || 'none'}`);
    const st = CITY_DEF.start || CITY_DEF.districts[0], sp = R.toGame(st.lat, st.lon), nr = plan.nearestRoad(sp[0], sp[1], 800);
    check(!!nr && plan.heightAt(nr.x, nr.z) > 0.5, 'the start point is not at a street on land');
    for (const w of CITY_DEF.waters || []) { const p = R.toGame(w.lat, w.lon); check(plan.heightAt(p[0], p[1]) < 0, `${w.name} (${w.lat}, ${w.lon}) is not water`); }
}
// the places the rules put by kind, and a chunk of the centre
{
    const t1 = Date.now();
    const { populate } = await import(src('world/lots.js'));
    const C = populate(plan, 1, { treeDensity: 1 });
    const kinds = ['hospitals', 'police', 'gunshops', 'garages', 'taxi'];
    for (const k of kinds) {
        const list = C.spots[k] || [];
        check(list.length >= 2, `${list.length} ${k}`);
        const bad = list.filter((s) => plan.heightAt(s.x, s.z) < 0.5 || !plan.nearestRoad(s.x, s.z, 30) || s.x < WORLD.x0 || s.x > WORLD.x1 || s.z < WORLD.z0 || s.z > WORLD.z1);
        check(!bad.length, `${bad.length} ${k} not on land at a street`);
    }
    const st = CITY_DEF.start || CITY_DEF.districts[0], sp = R.toGame(st.lat, st.lon);
    let boxes = 0, steps = 0, worst = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const ch = C.newChunk(Math.floor(sp[0] / 200) + a, Math.floor(sp[1] / 200) + b);
        for (let k = 0; k < 5000; k++) { const s0 = performance.now(), done = C.stepChunk(ch); worst = Math.max(worst, performance.now() - s0); steps++; if (done) break; }
        boxes += ch.boxes.length;
    }
    check(boxes > 30, `${boxes} buildings in the 3 x 3 chunks round the start`);
    console.log(`[cities] ${id}: places by rule ${kinds.map((k) => `${k} ${C.spots[k].length}`).join(', ')}, boats ${C.spots.boats.length}; 3 x 3 chunks round the start: ${boxes} buildings, longest step ${worst.toFixed(1)} ms; content in ${((Date.now() - t1) / 1000).toFixed(1)} s`);
}
console.log(fails ? `[cities] ${id}: ${fails} check(s) failed` : `[cities] ${id}: passed`);
process.exit(fails ? 1 : 0);
