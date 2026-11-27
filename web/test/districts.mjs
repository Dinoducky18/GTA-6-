// Checks for the content of the whole map (world/districts/), in node.js, no browser:
//
//   node web/test/districts.mjs
//
//   - the old island keeps its districts (nothing of the newer ones on it)
//   - every county has garages, gun shops, motorbike dealers, taxi ranks, hospitals and
//     police stations; boats and aircraft to use; the one-off places are there
//   - every new kind of district builds buildings, and Coral Beach tags nightlife
//   - building records keep their format (id, lot, x, z, w, d, y0, h, bury, style, flags,
//     seed, tint), ids are unique and stable when a chunk is built again, styles exist
//   - the canals are water, the airport's runway is laid
//   - what stands on a chunk per county (counts), and the longest step of building one
//     (warm, best of three)
//   - the things to do over the whole map (game/actsites.js): each county its share per
//     square kilometre, no land square without one, every kind somewhere, the same places
//     and ids in two runs
// Exit code 0 when every check passes.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
const { Plan, DISTRICTS, COUNTIES, AIRPORT } = await import(src('world/plan.js'));
const { populate } = await import(src('world/lots.js'));
const { FAC_LAYERS } = await import(src('world/styles.js'));

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`[districts] FAIL ${msg}`); } };
const log = (m) => console.log(`[districts] ${m}`);

const t0 = Date.now();
const plan = new Plan(1); plan.build();
const C = populate(plan, 1, {});
log(`plan and content in ${((Date.now() - t0) / 1000).toFixed(1)} s; land km2 ${JSON.stringify(plan.countyAreas)}`);

// ---- the old island
{
    let n = 0, bad = 0;
    for (let z = -1290; z < 1290; z += 20) for (let x = -1890; x < 1890; x += 20) {
        if (plan.shoreOld(x, z) <= 0) continue;
        const d = plan.district(x, z);
        if (d === 255) continue;
        n++; if (d >= 30) bad++;
    }
    check(bad === 0, `${bad} of ${n} points of the old island fall in a newer district`);
    log(`old island: ${n} points, ${bad} in a newer district`);
}

// ---- places per county
{
    const county = (s) => plan.county(s.x, s.z);
    const S = C.spots;
    for (const kind of ['garages', 'gunshops', 'bikes', 'taxi', 'hospitals', 'police']) {
        const per = [0, 0, 0];
        for (const s of S[kind]) { const c = county(s); if (c >= 0) per[c]++; }
        log(`${kind}: ${per.join(' / ')} (Meridian / Brightwater / Cedar Fork)`);
        for (let c = 0; c < 3; c++) check(per[c] > 0, `no ${kind} in ${COUNTIES[c].name}`);
    }
    const boats = [0, 0, 0], planes = [0, 0, 0];
    for (const s of S.boats) { const c = plan.county(s.x, s.z); if (c >= 0) boats[c]++; }
    for (const s of S.planes) { const c = plan.county(s.x, s.z); if (c >= 0) planes[c]++; }
    log(`boats ${boats.join(' / ')}, aircraft ${planes.join(' / ')}, ramps ${S.ramps.length}`);
    check(boats[0] > 0 && boats[2] > 0, 'boats missing in a county with water');
    check(planes[0] > 0 && planes[2] > 0, 'aircraft missing at the airport or the airstrip');
    check(S.ramps.length === 20, `expected 20 ramps, found ${S.ramps.length}`);
    const names = new Set(C.places.map((p) => p.name));
    for (const p of ['stadium', 'mall', 'office', 'fire', 'police2', 'hospital2', 'church', 'diner', 'motel', 'store', 'drivein', 'airstrip', 'campsite'])
        check(names.has(p), `no ${p} on the map`);
    log(`one-off places: ${C.places.length} (${[...names].join(', ')})`);
}

// ---- chunks: build some in each new kind and each county, twice
const KEYS = ['boxes', 'plain', 'gables', 'cyl', 'trees', 'props', 'parked', 'signs', 'pads', 'containers', 'lights'];
const buildAt = (x, z, timed) => {
    const ci = Math.floor(x / 200), cj = Math.floor(z / 200);
    const ch = C.newChunk(ci, cj);
    let longest = 0;
    for (;;) { const a = performance.now(); const done = C.stepChunk(ch); if (timed) longest = Math.max(longest, performance.now() - a); if (done) break; }
    const a = performance.now(); C.plantChunk(ch); if (timed) longest = Math.max(longest, performance.now() - a);
    ch.longest = longest;
    return ch;
};
{
    const fields = ['id', 'lot', 'x', 'z', 'w', 'd', 'y0', 'h', 'bury', 'style', 'flags', 'seed', 'tint'];
    const views = plan.viewSpots;
    const at = { beach: views.beach, marina: views.marina, towers: views.towers, port: views.port, airport: views.airport, stadium: views.stadium, suburb: views.suburb, village: views.village, rural: views.rural, town: views.town, forest: views.forest, downtown: { x: 2, z: 625 } };
    const ids = new Set();
    let night = 0;
    for (const [name, p] of Object.entries(at)) {
        let tot = Object.fromEntries(KEYS.map((k) => [k, 0])), longest = 0, kinds = new Set(), nl = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
            const x = p.x + di * 200, z = p.z + dj * 200;
            if (!C.chunkHasLand(Math.floor(x / 200), Math.floor(z / 200))) continue;
            buildAt(x, z, false);
            let best = 1e9, ch;
            for (let rep = 0; rep < 3; rep++) { ch = buildAt(x, z, true); best = Math.min(best, ch.longest); }
            longest = Math.max(longest, best);
            for (const k of KEYS) tot[k] += ch[k].length;
            for (const c of ch.cells) kinds.add(DISTRICTS[c.d0].kind);
            nl += (ch.nightlife || []).length;
            const again = buildAt(x, z, false);
            check(again.boxes.length === ch.boxes.length && again.boxes.every((b, i) => b.id === ch.boxes[i].id), `${name}: a chunk built again is not the same`);
            for (const b of ch.boxes) {
                for (const f of fields) if (!(f in b)) { check(false, `${name}: a building record has no ${f}`); break; }
                check(b.style >= 0 && b.style < FAC_LAYERS, `${name}: building style ${b.style} out of range`);
                check(!ids.has(b.id) || b.lot < 0, `${name}: building id ${b.id} twice`);
                ids.add(b.id);
            }
        }
        night += nl;
        log(`${name} (${[...kinds].join('/')}), 3 x 3 chunks: ${KEYS.map((k) => `${k} ${tot[k]}`).join(', ')}, nightlife ${nl}; longest step ${longest.toFixed(2)} ms`);
        check(tot.boxes > 0 || name === 'rural' || name === 'forest', `${name}: nothing built`);
        check(longest < 12, `${name}: a building step took ${longest.toFixed(1)} ms`);
    }
    check(night > 10, `too few nightlife places (${night})`);
}

// ---- water and the runway
{
    const canals = plan.canals || [];
    let wet = 0;
    for (const c of canals) if (plan.heightAt((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2) < -1) wet++;
    log(`canals: ${canals.length} pieces, ${wet} of them under water at the middle`);
    check(canals.length > 10 && wet > canals.length * 0.8, 'the canals are not water');
    const ch = buildAt(AIRPORT.x, AIRPORT.z, false);
    const run = ch.pads.filter((p) => p.z0 <= AIRPORT.z && p.z1 >= AIRPORT.z && p.layer === 'asphalt');
    check(run.length > 0, 'no runway at the airport');
    const hs = []; for (let x = AIRPORT.x - 700; x <= AIRPORT.x + 700; x += 100) hs.push(plan.heightAt(x, AIRPORT.z));
    log(`runway: ${run.length} pieces in the chunk at its middle; height along it ${Math.min(...hs).toFixed(1)} to ${Math.max(...hs).toFixed(1)} m`);
    check(Math.max(...hs) - Math.min(...hs) < 2.5, 'the runway is not level');
}
// ---- things to do over the whole map (game/actsites.js): every land square has some,
// each county its share, and the same places (and ids) every time
{
    const { planSites, NX, NZ } = await import(src('game/actsites.js'));
    const t = Date.now();
    const A = planSites(plan, C, {});
    const ms = Date.now() - t;
    const B = planSites(plan, C, {});
    check(JSON.stringify(A.sites.map((s) => [s.id, s.kind, Math.round(s.x), Math.round(s.z)])) === JSON.stringify(B.sites.map((s) => [s.id, s.kind, Math.round(s.x), Math.round(s.z)])), 'the places to do things differ between two runs');
    const kinds = {};
    for (const s of A.sites) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
    log(`places to do things: ${A.sites.length} (${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}), ramps ${A.ramps.length}, postcards ${A.cards.length}, packages ${A.packages.length}, in ${ms} ms`);
    const cnt = new Map();
    for (const s of [...A.sites, ...A.ramps]) { const k = `${Math.floor((s.x + 6800) / 1000)},${Math.floor((s.z + 10480) / 1000)}`; cnt.set(k, (cnt.get(k) || 0) + 1); }
    const land = [0, 0, 0], things = [0, 0, 0], bare = [0, 0, 0];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const per = [0, 0, 0]; let n = 0;
        for (let b = 0; b < 10; b++) for (let a = 0; a < 10; a++) { const x = -6800 + i * 1000 + 50 + a * 100, z = -10480 + j * 1000 + 50 + b * 100; if (z > 1600 || plan.heightRaw(x, z) < 0.2) continue; const c = plan.county(x, z); if (c >= 0) { per[c]++; n++; } }
        if (n < 20) continue;
        const c = per.indexOf(Math.max(...per)), k = cnt.get(`${i},${j}`) || 0;
        land[c] += n / 100; things[c] += k; if (!k) bare[c]++;
    }
    for (let c = 0; c < 3; c++) {
        log(`${COUNTIES[c].name}: ${(things[c] / land[c]).toFixed(2)} new places a km2 of land, ${bare[c]} land squares without one`);
        check(things[c] / land[c] >= [2.5, 1.6, 0.9][c], `${COUNTIES[c].name}: too few new places (${(things[c] / land[c]).toFixed(2)} a km2)`);
    }
    check(bare[0] + bare[1] <= 1 && bare[2] <= 3, `land squares without anything new to do: ${bare.join(' / ')}`);
    check(A.packages.length > 100, `only ${A.packages.length} hidden packages`);
    for (const k of ['sprint', 'circuit', 'trial', 'drag', 'offroad', 'dirtbike', 'boatrace', 'airrace', 'flight', 'tow', 'ambulance', 'fire', 'bounty', 'rampage', 'lift', 'robbery', 'chase', 'meet', 'range', 'gym', 'hoops', 'golf', 'tennis', 'bowling', 'arcade', 'bar', 'club', 'cinema', 'fishing', 'hunt'])
        check(kinds[k] > 0, `no ${k} anywhere on the map`);
    check(ms < 1500, `placing them took ${ms} ms`);
}
// ---- the building kit (world/kit/): the records the generators leave and the placements the rules make are whole, near
// their building and of pieces that exist; the kit's model file reads with every piece at both levels of detail
{
    const fs = await import('node:fs');
    const { buildingKit } = await import(src('world/kit/rules.js'));
    const { PIECE_NAMES, readScene, KIT } = await import(src('world/kit/pieces.js'));
    const { frontFace } = await import(src('world/interiors/layout.js'));
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js').catch(() => ({}));
    const glb = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'models', 'buildings', 'kit.glb');
    if (GLTFLoader && fs.existsSync(glb)) {
        const buf = fs.readFileSync(glb);
        const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
        const n = readScene(gltf.scene);
        check(n === PIECE_NAMES.length, `kit.glb: ${n} of ${PIECE_NAMES.length} pieces`);
        const tris = KIT.tris.map((t) => t[0] + t[1]).reduce((a, b) => a + b, 0);
        log(`building kit: ${n} pieces, ${tris} triangles at both levels, ${buf.length} bytes`);
        check(KIT.tris.every((t) => t[1] <= t[0]), 'a kit piece has more triangles at its simple level than at its detailed one');
    } else log('building kit: (no GLTFLoader or no kit.glb: the model checks skipped)');
    const ST = {};
    let recs = 0, placed = 0, bad = 0, far = 0;
    const counts = {};
    const plan2 = new Plan(1); plan2.build();
    const C2 = populate(plan2, 1, {});
    for (const [x, z] of [[2, 625], [-648, 575], [977, 475], [plan2.viewSpots.suburb.x, plan2.viewSpots.suburb.z], [plan2.viewSpots.town.x, plan2.viewSpots.town.z], [plan2.viewSpots.farm.x, plan2.viewSpots.farm.z], [plan2.viewSpots.airport.x, plan2.viewSpots.airport.z]]) {
        const ch = C2.newChunk(Math.floor(x / 200), Math.floor(z / 200)); while (!C2.stepChunk(ch)); C2.plantChunk(ch);
        for (const r of ch.kit) {
            recs++;
            counts[PIECE_NAMES[r.p]] = (counts[PIECE_NAMES[r.p]] || 0) + 1;
            if (!(r.p >= 0 && r.p < PIECE_NAMES.length) || ![r.x, r.y, r.z, r.yaw, r.sx, r.sy, r.sz].every(Number.isFinite)) bad++;
            if (Math.hypot(r.x - ch.cx, r.z - ch.cz) > ch.rad + 60) far++;
        }
        for (const b of ch.boxes) {
            for (const o of buildingKit(b, frontFace(plan2, b), ST, { windows: true })) {
                placed++;
                if (![o.x, o.y, o.z, o.yaw, o.sx, o.sy, o.sz].every(Number.isFinite) || o.sx <= 0 || o.sy <= 0) bad++;
                if (Math.abs(o.x - b.x) > b.w / 2 + 3 || Math.abs(o.z - b.z) > b.d / 2 + 3 || o.y < b.y0 - 1 || o.y > b.y0 + b.h + 2) far++;
            }
        }
    }
    log(`building kit: ${recs} records from the generators (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}), ${placed} placements by rule in seven chunks`);
    check(recs > 0 && placed > 0, 'the building kit has nothing to place');
    check(bad === 0, `${bad} kit placements with a number that is not finite or a size that is not positive`);
    check(far === 0, `${far} kit placements away from their building or chunk`);
}
log(fails ? `${fails} checks failed` : 'all checks passed');
process.exit(fails ? 1 : 0);
