// (round 23) An airport's own map data: from the OpenStreetMap tiles of a box round the airport (fetched with
//   node web/tools/city/fetch.mjs --city <id> --box w,s,e,n --name airport
// ) into a small plain-data module, web/src/data/cities/airports/<id>.js, that the game's airport builder reads
// (web/src/world/cities/airport/, docs/ADDING-A-CITY.md section 3.6).
//
//   node web/tools/city/airport.mjs --city atlanta [--name airport] [--out web/src/data/cities/airports/atlanta.js]
//
// What is kept, in metres from the airport's reference point (the middle of its boundary; x east, z south):
//   fence      the aerodrome's boundary (aeroway=aerodrome), simplified
//   runways    aeroway=runway: each as its two ends, its width and its name (ref)
//   taxiways   aeroway=taxiway lines (width default 23 m), simplified, inside the boundary
//   aprons     aeroway=apron areas
//   terminals  aeroway=terminal and building=terminal areas, with a height
//   hangars    building=hangar / aeroway=hangar areas
//   garages    multi-storey car parks (amenity=parking + parking=multi-storey) inside or by the boundary
//   tower      the control tower (aeroway=control_tower or a tower of type airport_control)
//   stands     aeroway=parking_position points or lines: where an airliner stands at a gate, and its heading
//   mover      the people mover's line (a railway inside the boundary), and whether it runs in a tunnel
//   roads      the named roads inside the boundary (the terminal loop, its ramps), simplified
// Only positions and tags are read: no mapper names, changesets or timestamps. Map data (c) OpenStreetMap
// contributors, Open Database Licence (ODbL).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStore } from './osm.mjs';
import { assembleRings as assemble, ringArea, pointInRing, simplify as simplifyIdx, distToSeg as segDist, minRect, clipHalf } from './geom.mjs';
// (the helpers of geom.mjs, in the shapes used here: points in, points out)
const simplify = (pts, tol) => simplifyIdx(pts, tol).map((i) => pts[i]);
const distToSeg = (...a) => segDist(...a).d;
// rings from ways given as { ids, pts }
const assembleRings = (parts) => assemble(parts);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const id = arg('city', '');
if (!id) { console.error('usage: node web/tools/city/airport.mjs --city <id>'); process.exit(1); }
const sub = arg('name', 'airport');
const dir = path.join(HERE, 'cache', id, sub);
const out = arg('out', path.join(HERE, '..', '..', 'src', 'data', 'cities', 'airports', `${id}.js`));
const S = loadStore(dir);
const N = S.nodes;

// the aerodrome: the biggest aeroway=aerodrome area in the box
const wayRing = (w) => w.nds.map((r) => N.get(r)).filter(Boolean).map((n) => [n.lon, n.lat]);
let best = null, bestA = 0;
const consider = (rings, tags) => { for (const r of rings) { const a = Math.abs(ringArea(r)); if (a > bestA) { bestA = a; best = { ring: r, tags }; } } };
for (const w of S.ways.values()) if (w.tags.aeroway === 'aerodrome' && w.nds[0] === w.nds[w.nds.length - 1]) consider([wayRing(w)], w.tags);
for (const r of S.rels.values()) if (r.tags.aeroway === 'aerodrome') {
    const parts = r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => S.ways.get(m.ref)).filter(Boolean).map((w) => ({ ids: w.nds, pts: wayRing(w) }));
    consider(assembleRings(parts), r.tags);
}
if (!best) { console.error('no aerodrome in', dir); process.exit(2); }
// the reference point: the middle of the boundary's box
let lo0 = 1e9, lo1 = -1e9, la0 = 1e9, la1 = -1e9;
for (const [lo, la] of best.ring) { lo0 = Math.min(lo0, lo); lo1 = Math.max(lo1, lo); la0 = Math.min(la0, la); la1 = Math.max(la1, la); }
const lat0 = (la0 + la1) / 2, lon0 = (lo0 + lo1) / 2;
const LATM = lat0 * Math.PI / 180;
// (the same projection as the converter's: web/tools/city/convert.mjs KX, KZ)
const KX = 111412.84 * Math.cos(LATM) - 93.5 * Math.cos(3 * LATM), KZ = 111132.92 - 559.82 * Math.cos(2 * LATM) + 1.175 * Math.cos(4 * LATM);
const P = (n) => [(n.lon - lon0) * KX, (lat0 - n.lat) * KZ];
const PL = ([lo, la]) => [(lo - lon0) * KX, (lat0 - la) * KZ];
const R = (v) => Math.round(v * 2) / 2;
const RP = (p) => [R(p[0]), R(p[1])];
const fence = simplify(best.ring.map(PL), 6).map(RP);
const inside = (p, m = 0) => {
    if (pointInRing(p[0], p[1], fence)) return true;
    if (!m) return false;
    for (let i = 0; i < fence.length; i++) { const a = fence[i], b = fence[(i + 1) % fence.length]; if (distToSeg(p[0], p[1], a[0], a[1], b[0], b[1]) < m) return true; }
    return false;
};
const line = (w) => w.nds.map((r) => N.get(r)).filter(Boolean).map(P);
const closed = (w) => w.nds.length > 3 && w.nds[0] === w.nds[w.nds.length - 1];
const mid = (pts) => { let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } return [x / pts.length, z / pts.length]; };
const num = (v, d) => { const f = parseFloat(v); return isFinite(f) && f > 0 ? f : d; };
const areas = (test) => {
    const res = [];
    for (const w of S.ways.values()) if (test(w.tags) && closed(w)) res.push({ p: line(w), tags: w.tags });
    for (const r of S.rels.values()) if (test(r.tags)) {
        const parts = r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => S.ways.get(m.ref)).filter(Boolean).map((w) => ({ ids: w.nds, pts: w.nds.map((q) => N.get(q) || { lon: 0, lat: 0 }).map((n) => [n.lon, n.lat]) }));
        for (const ring of assembleRings(parts)) res.push({ p: ring.map(PL), tags: r.tags });
    }
    return res;
};

// ---- runways: the line (or the long axis of the area), its width, its name
const runways = [];
for (const w of S.ways.values()) {
    if (w.tags.aeroway !== 'runway') continue;
    let pts = line(w);
    if (pts.length < 2) continue;
    let a, b, wid = num(w.tags.width, 45);
    if (closed(w)) {
        // an area: the two farthest points are its ends; its width is its area over its length
        let bd = 0; for (const p of pts) for (const q of pts) { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d > bd) { bd = d; a = p; b = q; } }
        wid = Math.abs(ringArea(pts)) / Math.sqrt(bd);
    } else { a = pts[0]; b = pts[pts.length - 1]; }
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 600 || !inside(mid([a, b]))) continue;
    // (a runway drawn both as a line and as an area: keep one)
    if (runways.some((r) => Math.hypot(r.m[0] - (a[0] + b[0]) / 2, r.m[1] - (a[1] + b[1]) / 2) < 60)) continue;
    // west end first
    if (a[0] > b[0]) [a, b] = [b, a];
    runways.push({ ref: w.tags.ref || '', a: RP(a), b: RP(b), w: Math.round(closed(w) && wid > 62 ? 46 : Math.min(Math.max(wid, 30), 62)), len: Math.round(len), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] });
}
runways.sort((p, q) => p.m[1] - q.m[1]);
for (const r of runways) delete r.m;

// ---- taxiways: lines inside the boundary, simplified; short stubs dropped
const taxiways = [];
for (const w of S.ways.values()) {
    if (w.tags.aeroway !== 'taxiway' || closed(w)) continue;
    const pts = line(w).filter((p) => inside(p, 30));
    if (pts.length < 2) continue;
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (len < 40) continue;
    taxiways.push({ w: Math.round(Math.min(num(w.tags.width, 23), 40)), p: simplify(pts, 2.5).map(RP) });
}

// a footprint as one or more boxes [x, z, w, d, yaw] (yaw as the game draws it: turned from +x towards -z): split in
// two across its long side while a box would cover far more than the footprint
const boxesOf = (poly, depth = 0) => {
    const r = minRect(poly); if (!r || r.w < 4 || r.d < 4) return [];
    const fill = Math.abs(ringArea(poly)) / r.area;
    if (fill > 0.72 || depth >= 4 || r.area < 2500 || Math.max(r.w, r.d) < 40) return [[R(r.x), R(r.z), R(r.w), R(r.d), Math.round(-r.rot * 1000) / 1000]];
    const nx = r.w >= r.d ? Math.cos(r.rot) : -Math.sin(r.rot), nz = r.w >= r.d ? Math.sin(r.rot) : Math.cos(r.rot), c = r.x * nx + r.z * nz;
    return [...boxesOf(clipHalf(poly, nx, nz, c), depth + 1), ...boxesOf(clipHalf(poly, -nx, -nz, -c), depth + 1)];
};
const bld = (o, h) => ({ h, b: boxesOf(o.p) });
// ---- aprons, terminals, hangars, garages
const keepArea = (o, m = 0) => inside(mid(o.p), m) && Math.abs(ringArea(o.p)) > 300;
const aprons = areas((t) => t.aeroway === 'apron').filter((o) => keepArea(o)).map((o) => simplify(o.p, 3).map(RP));
const height = (t, d) => { const h = num(t.height, 0); if (h) return Math.round(h); const l = num(t['building:levels'], 0); return l ? Math.round(l * 4.5) : d; };
const terminals = areas((t) => t.aeroway === 'terminal' || t.building === 'terminal').filter((o) => keepArea(o, 80)).map((o) => bld(o, height(o.tags, 18)));
const hangars = areas((t) => t.aeroway === 'hangar' || t.building === 'hangar').filter((o) => keepArea(o, 30)).map((o) => bld(o, height(o.tags, 16)));
const garages = areas((t) => t.amenity === 'parking' && /multi-storey|multi_storey/.test(t.parking || '')).filter((o) => keepArea(o, 400)).map((o) => bld(o, height(o.tags, 16)));
// other big buildings inside the boundary (cargo sheds, maintenance): footprints over 2500 m2
const sheds = areas((t) => t.building && !['terminal', 'hangar', 'roof', 'parking'].includes(t.building) && t.aeroway !== 'terminal').filter((o) => inside(mid(o.p)) && Math.abs(ringArea(o.p)) > 2500).map((o) => bld(o, height(o.tags, 12)));

// ---- the control tower: a point (the middle of an area); the tallest when there are several
let tower = null, tbest = -1;
const isTower = (t) => t.aeroway === 'control_tower' || (t.man_made === 'tower' && /airport|control/.test(t['tower:type'] || '')) || t['building'] === 'control_tower';
for (const [, n] of N) if (n.tags && isTower(n.tags)) { const h = num(n.tags.height, 1); const p = P(n); if (inside(p, 50) && h > tbest) { tbest = h; tower = { p: RP(p), h: Math.round(num(n.tags.height, 60)) }; } }
for (const w of S.ways.values()) if (isTower(w.tags) && closed(w)) { const h = num(w.tags.height, 1); const p = mid(line(w)); if (inside(p, 50) && h > tbest) { tbest = h; tower = { p: RP(p), h: Math.round(num(w.tags.height, 60)) }; } }

// ---- stands: parking positions (a point, or a short line: its direction is the airliner's)
const stands = [];
for (const [, n] of N) if (n.tags && n.tags.aeroway === 'parking_position') { const p = P(n); if (inside(p)) stands.push([R(p[0]), R(p[1]), null]); }
for (const w of S.ways.values()) if (w.tags.aeroway === 'parking_position' && !closed(w)) {
    const pts = line(w); if (pts.length < 2) continue;
    const a = pts[0], b = pts[pts.length - 1];
    if (!inside(b)) continue;
    // (the line runs from the taxi lane to the nose's stop: the airliner faces along it)
    stands.push([R(b[0]), R(b[1]), Math.round(Math.atan2(b[0] - a[0], b[1] - a[1]) * 100) / 100]);
}

// ---- the people mover: railways inside the boundary
const mover = [];
for (const w of S.ways.values()) {
    const rw = w.tags.railway; if (!rw || !['subway', 'light_rail', 'monorail', 'rail', 'funicular', 'narrow_gauge'].includes(rw)) continue;
    if (w.tags.service === 'yard' || w.tags.usage === 'main') continue;
    const pts = line(w).filter((p) => inside(p, 60)); if (pts.length < 2) continue;
    if (rw === 'rail' && !/mover|train|shuttle/i.test(`${w.tags.name || ''} ${w.tags.description || ''}`)) continue;
    mover.push({ tunnel: w.tags.tunnel === 'yes' || +w.tags.layer < 0, bridge: w.tags.bridge === 'yes' || +w.tags.layer > 0, p: simplify(pts, 3).map(RP) });
}

// ---- named roads inside the boundary (the terminal loop and its ramps): not service roads
const roads = [];
for (const w of S.ways.values()) {
    const hw = w.tags.highway; if (!hw || !['primary', 'secondary', 'tertiary', 'unclassified', 'primary_link', 'secondary_link', 'tertiary_link', 'trunk', 'trunk_link', 'motorway_link'].includes(hw)) continue;
    const pts = line(w).filter((p) => inside(p, 20)); if (pts.length < 2) continue;
    roads.push({ w: hw.endsWith('_link') ? 7 : +w.tags.lanes >= 4 ? 16 : 11, up: w.tags.bridge === 'yes' ? 1 : w.tags.tunnel === 'yes' ? -1 : 0, p: simplify(pts, 3).map(RP) });
}

// ---- the box
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
for (const [x, z] of fence) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
const data = {
    ref: { lat: +lat0.toFixed(5), lon: +lon0.toFixed(5) }, name: best.tags.name || '', box: { x0: R(x0), z0: R(z0), x1: R(x1), z1: R(z1) },
    fence, runways, taxiways, aprons, terminals, hangars, garages, sheds, tower, stands, mover, roads,
};
fs.mkdirSync(path.dirname(out), { recursive: true });
const J = (v) => JSON.stringify(v);
const body = Object.entries(data).map(([k, v]) => `    ${k}: ${Array.isArray(v) ? `[\n${v.map((e) => `        ${J(e)},`).join('\n')}\n    ]` : J(v)},`).join('\n');
fs.writeFileSync(out, `// (round 23) The airport of ${id}, from OpenStreetMap (web/tools/city/airport.mjs writes this file: do not edit it by hand).
// Metres from the reference point (x east, z south). Map data (c) OpenStreetMap contributors, ODbL.
// Plain data, no imports (node.js reads it too).
export default {
${body}
};
`);
console.log(`${id}: ${data.name}: ${runways.length} runways (${runways.map((r) => `${r.ref} ${r.len} m`).join(', ')}), ${taxiways.length} taxiways, ${aprons.length} aprons, ${terminals.length} terminals, ${hangars.length} hangars, ${garages.length} garages, ${sheds.length} sheds, tower ${tower ? 'yes' : 'no'}, ${stands.length} stands, ${mover.length} mover pieces, ${roads.length} roads; box ${Math.round(x1 - x0)} x ${Math.round(z1 - z0)} m; ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
