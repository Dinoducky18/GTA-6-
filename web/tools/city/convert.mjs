// Convert the cached OpenStreetMap data of a city (web/tools/city/fetch.mjs) into the game's map data:
//   node web/tools/city/convert.mjs --city <id> [--png out.png]
// writes web/models/cities/<id>.bin.gz (tracked; read by web/src/world/miami/data.js, the region module
// every city shares). The city's area, neighbourhoods and rules come from web/src/data/cities/<id>.js.
// This is the Miami quarter's converter (web/tools/miami/convert.mjs, which stays as it is so that
// Miami's file never changes) made general:
//   - the area is any lat/lon box (about 12 km x 10 km); nothing is cut off at its edges: the land
//     runs on into the belt the game makes round it (world/plan.js)
//   - land and water on a raster of 8 m: the sea from the coastline (land on its left), rivers, lakes
//     and docks from the map's water areas (also the ones that run out of the box: their banks are
//     followed and the side without streets and buildings is the water), parks, beaches, industry
//   - the street network, simplified for the game as Miami's is; bridges, and the tunnels under
//     water (which the game drives as crossings over the water), keep the two shores joined;
//     expressways are left out except where they are such a crossing (or with the city's
//     `freeways: true`, all of them as highways on the ground)
//   - buildings as boxes round their footprints with a height (the map's, else guessed by rule
//     from the kind of district), shops and other named places, heliports and airports
//   - neighbourhood names over the land: each cell takes the nearest of the city's district seeds
//     on its own piece of land
// Mapper names, ids and editing history are never written.
// Map data (c) OpenStreetMap contributors, Open Database Licence (ODbL).

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { loadStore } from './osm.mjs';
import * as G from './geom.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CITY_ID = arg('city', '');
if (!CITY_ID) { console.error('usage: node web/tools/city/convert.mjs --city <id> [--png out.png]'); process.exit(1); }
const CITYDEF = (await import(`../../src/data/cities/${CITY_ID}.js`)).default;
// (round 31: a region of the Content pack is written to web/models/regions/, which only the pack carries; --out <file> anywhere)
const OUT = arg('out', '') ? path.resolve(arg('out')) : path.join(HERE, '..', '..', 'models', CITYDEF.pack ? 'regions' : 'cities', CITY_ID + '.bin.gz');
const AREA = CITYDEF.area;
// metres per degree of longitude and latitude at the middle of the area (the same formula as core/geo in the game: world/miami/consts.js)
const LATM = (AREA.s + AREA.n) / 2 * Math.PI / 180;
const KX = 111412.84 * Math.cos(LATM) - 93.5 * Math.cos(3 * LATM), KZ = 111132.92 - 559.82 * Math.cos(2 * LATM) + 1.175 * Math.cos(4 * LATM);
const W = (AREA.e - AREA.w) * KX, H = (AREA.n - AREA.s) * KZ;
const CELL = 8, RW = Math.ceil(W / CELL), RH = Math.ceil(H / CELL);
const LC = { SEA: 0, LAND: 1, PARK: 2, BEACH: 3, PORT: 4, WATER: 5, WOOD: 6, PAVED: 7, GOLF: 8, CEMETERY: 9, SPORT: 10 };
// game road classes (world/plan.js ROAD ids)
const R = { AVENUE: 0, STREET: 1, LANE: 2, RAMP: 3, HIGHWAY: 4, RESID: 6 };
const RW_HALF = { 0: 18.4 / 2 + 3.5, 1: 11.6 / 2 + 3.5, 2: 3 + 2, 3: 5.5, 4: 8.5, 6: 4.2 + 1.8 };

const t0 = Date.now();
const DBG = process.env.CITY_DEBUG || '';
const dbg = (stage, list) => { if (!DBG) return; const xs = list.filter((e) => (e.r || e).name === DBG); console.log(`  [debug ${DBG}] ${stage}: ${xs.length} min x ${Math.round(Math.min(...xs.map((e) => e.ids ? Math.min(...e.ids.map((i) => pos.get(i)[0])) : Math.min(N[e.a].x, N[e.b].x))))}`, xs.slice(0, 40).map((e) => e.ids ? `${e.ids.length}n x${Math.round(pos.get(e.ids[0])[0])}-${Math.round(pos.get(e.ids[e.ids.length - 1])[0])} ${e.hw}${e.gone ? ' gone' : ''}` : `${Math.round(N[e.a].x)}..${Math.round(N[e.b].x)}${e.dead ? ' dead' : ''}`).join(' | ')); };
const log = (m) => console.log(`[${CITY_ID} ${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);
const S = loadStore(path.join(HERE, 'cache', CITY_ID));
log(`read ${S.nodes.size} nodes, ${S.ways.size} ways, ${S.rels.size} relations`);
const P = (id) => { const n = S.nodes.get(id); return n ? [(n.lon - AREA.w) * KX, (AREA.n - n.lat) * KZ] : null; };
const wayPts = (w) => { const out = [], ids = []; for (const id of w.nds) { const p = P(id); if (p) { out.push(p); ids.push(id); } } return { pts: out, ids }; };
const inArea = (p, m = 0) => p[0] >= -m && p[0] <= W + m && p[1] >= -m && p[1] <= H + m;
const hash = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ------------------------------------------------------------------ land and water
const lab = new Uint8Array(RW * RH).fill(255);
{
    const barrier = new Uint8Array(RW * RH);
    const cellOf = (x, z) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL); return i < 0 || j < 0 || i >= RW || j >= RH ? -1 : j * RW + i; };
    const coast = [...S.ways.values()].filter((w) => w.tags.natural === 'coastline').map(wayPts);
    for (const { pts } of coast) for (let k = 0; k + 1 < pts.length; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
        for (let s = 0; s <= n; s++) { const c = cellOf(ax + (bx - ax) * s / n, az + (bz - az) * s / n); if (c >= 0) barrier[c] = 1; }
    }
    const q = new Int32Array(RW * RH); let qh = 0, qt = 0;
    for (const { pts } of coast) for (let k = 0; k + 1 < pts.length; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
        const l = Math.hypot(bx - ax, bz - az); if (l < 0.1) continue;
        const nx = (bz - az) / l, nz = -(bx - ax) / l;      // to the land (left of the way's direction, z pointing south)
        const n = Math.ceil(l / 4);
        for (let s = 0; s <= n; s++) {
            const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n;
            for (const [o, v] of [[10, LC.LAND], [-10, LC.SEA]]) {
                const c = cellOf(x + nx * o, z + nz * o);
                if (c >= 0 && !barrier[c] && lab[c] === 255) { lab[c] = v; q[qt++] = c; }
            }
        }
    }
    while (qh < qt) {
        const c = q[qh++], i = c % RW, j = (c - i) / RW, v = lab[c];
        if (i > 0 && lab[c - 1] === 255 && !barrier[c - 1]) { lab[c - 1] = v; q[qt++] = c - 1; }
        if (i < RW - 1 && lab[c + 1] === 255 && !barrier[c + 1]) { lab[c + 1] = v; q[qt++] = c + 1; }
        if (j > 0 && lab[c - RW] === 255 && !barrier[c - RW]) { lab[c - RW] = v; q[qt++] = c - RW; }
        if (j < RH - 1 && lab[c + RW] === 255 && !barrier[c + RW]) { lab[c + RW] = v; q[qt++] = c + RW; }
    }
    for (let c = 0; c < lab.length; c++) if (lab[c] === 255) {
        const i = c % RW; let l = 0, s = 0;
        for (const d of [-1, 1, -RW, RW]) { const v = lab[c + d]; if ((d === -1 && i === 0) || (d === 1 && i === RW - 1)) continue; if (v === LC.LAND) l++; else if (v === LC.SEA) s++; }
        lab[c] = s > l ? LC.SEA : LC.LAND;
    }
}
// (nothing is cut off at the area's edges: the land runs on into the belt round the city)
const cutAt = () => false;
// thin lines of land left along the coastline in the water (one cell wide): water
for (let pass = 0; pass < 2; pass++) for (let j = 1; j < RH - 1; j++) for (let i = 1; i < RW - 1; i++) {
    const c = j * RW + i; if (lab[c] !== LC.LAND) continue;
    const n = (lab[c - 1] === LC.LAND) + (lab[c + 1] === LC.LAND) + (lab[c - RW] === LC.LAND) + (lab[c + RW] === LC.LAND);
    if (n <= 1) lab[c] = LC.SEA;
}
// polygons of the map (closed ways and multipolygons), each with its tags
const polys = [];
{
    for (const w of S.ways.values()) {
        if (w.nds.length < 4 || w.nds[0] !== w.nds[w.nds.length - 1]) continue;
        const { pts } = wayPts(w); if (pts.length < 4) continue;
        polys.push({ tags: w.tags, rings: [pts], outer: [pts], src: 'w' + w.id });
    }
    for (const r of S.rels.values()) {
        if (r.tags.type !== 'multipolygon' && r.tags.type !== 'building') continue;
        const outer = [], inner = [];
        for (const m of r.members) {
            if (m.type !== 'way') continue;
            const w = S.ways.get(m.ref); if (!w) continue;
            (m.role === 'inner' ? inner : outer).push(wayPts(w));
        }
        const ro = G.assembleRings(outer), ri = G.assembleRings(inner);
        if (!ro.length) continue;
        const tags = { ...r.tags };
        // (old style: the tags on the outer way)
        if (Object.keys(tags).length <= 1 && outer.length === 1) Object.assign(tags, S.ways.get(r.members.find((m) => m.role !== 'inner').ref)?.tags || {});
        polys.push({ tags, rings: [...ro, ...ri], outer: ro, src: 'r' + r.id });
    }
    for (const p of polys) { p.area = 0; for (const r of p.outer) p.area += Math.abs(G.ringArea(r)); }
}
const landClass = (t) => {
    if (t.building) return -1;
    // (a city on high ground may leave its ponds and reservoirs uncut, `inlandWater: false` in its module: at the sea's level they would be pits)
    if (CITYDEF.inlandWater === false && (t.natural === 'water' || t.waterway === 'riverbank' || t.landuse === 'reservoir' || t.landuse === 'basin' || t.waterway === 'canal')) return LC.PARK;
    if (t.natural === 'water' && t.water !== 'wastewater' || t.waterway === 'riverbank' || t.waterway === 'canal' && t.area === 'yes' || t.landuse === 'reservoir' || t.landuse === 'basin' || t.leisure === 'swimming_pool' && false) return LC.WATER;
    if (t.natural === 'beach' || t.natural === 'sand') return LC.BEACH;
    if (t.leisure === 'golf_course') return LC.GOLF;
    if (t.landuse === 'cemetery' || t.amenity === 'grave_yard') return LC.CEMETERY;
    if (t.leisure === 'pitch' || t.leisure === 'stadium' || t.leisure === 'track' || t.leisure === 'sports_centre') return LC.SPORT;
    if (t.natural === 'wood' || t.natural === 'scrub' || t.natural === 'wetland' || t.landuse === 'forest') return LC.WOOD;
    if (['park', 'garden', 'playground', 'dog_park', 'nature_reserve', 'common'].includes(t.leisure) || ['grass', 'recreation_ground', 'village_green', 'meadow', 'flowerbed'].includes(t.landuse)) return LC.PARK;
    if (['port', 'industrial', 'railway', 'harbour'].includes(t.landuse) || t.industrial === 'port') return LC.PORT;
    if (t.amenity === 'parking' && t.parking !== 'multi-storey' && t.parking !== 'underground' || t.place === 'square' || t.highway === 'pedestrian' && t.area === 'yes') return LC.PAVED;
    return -1;
};
{
    const list = polys.map((p) => ({ p, c: landClass(p.tags) })).filter((o) => o.c >= 0).sort((a, b) => b.p.area - a.p.area);
    let n = 0;
    for (const { p, c } of list) {
        if (p.area > 4e7) continue;     // (the bay as a polygon, if any)
        G.fillRings(p.rings, RW, RH, CELL, (k) => { if (c === LC.WATER) lab[k] = LC.WATER; else if (lab[k] !== LC.SEA && lab[k] !== LC.WATER) lab[k] = c; });
        n++;
    }
    log(`land: ${n} areas filled`);
}
// rivers and canals drawn as lines (a river whose banks run out of the box and do not close, a canal mapped
// as a line only): a channel of the line's width (the map's `width`, else 24 m for a river, 10 m for a canal),
// where it is at least a cell wide and not in a pipe or a tunnel
{
    let n = 0;
    for (const w of S.ways.values()) {
        const t = w.tags, kind = t.waterway;
        if ((kind !== 'river' && kind !== 'canal') || (t.tunnel && t.tunnel !== 'no') || t.covered === 'yes' || t.intermittent === 'yes') continue;
        const wd = Math.min(120, parseFloat(t.width) || (kind === 'river' ? 24 : 10));
        if (wd < CELL) continue;
        const { pts } = wayPts(w);
        for (let k = 0; k + 1 < pts.length; k++) {
            const [ax, az] = pts[k], [bx, bz] = pts[k + 1], l = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(l / 3)), r = wd / 2;
            for (let q = 0; q <= m; q++) {
                const x = ax + (bx - ax) * q / m, z = az + (bz - az) * q / m;
                for (let dz = -r; dz <= r; dz += CELL / 2) for (let dx = -r; dx <= r; dx += CELL / 2) {
                    if (dx * dx + dz * dz > r * r) continue;
                    const i = Math.floor((x + dx) / CELL), j = Math.floor((z + dz) / CELL);
                    if (i < 0 || j < 0 || i >= RW || j >= RH) continue;
                    if (lab[j * RW + i] !== LC.SEA && lab[j * RW + i] !== LC.WATER) { lab[j * RW + i] = LC.WATER; n++; }
                }
            }
        }
    }
    log(`rivers and canals as lines: ${n} cells of water added`);
}
const isLandC = (v) => v !== LC.SEA && v !== LC.WATER;
const landAt = (x, z) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL); if (i < 0 || j < 0 || i >= RW || j >= RH) return false; return isLandC(lab[j * RW + i]); };

// ------------------------------------------------------------------ neighbourhoods
// every district of the city's module, with its seed points (its own lat/lon and any `more`)
const DISTRICT_SEEDS = [];
for (const d of CITYDEF.districts) { DISTRICT_SEEDS.push([d.name, d.lat, d.lon]); for (const m of d.more || []) DISTRICT_SEEDS.push([d.name, m[0], m[1]]); }
const DNAMES = [...new Set(DISTRICT_SEEDS.map((s) => s[0]))];
const dist = new Uint8Array(RW * RH).fill(255);
{
    // land components (4-connected): a cell takes the nearest seed that stands on its own piece of
    // land (so a river is a district's edge); a piece with no seed on it (an islet) the nearest of all
    const comp = new Int32Array(RW * RH).fill(-1), sizes = [];
    const q = new Int32Array(RW * RH);
    for (let c0 = 0; c0 < lab.length; c0++) {
        if (comp[c0] >= 0 || !isLandC(lab[c0])) continue;
        const id = sizes.length; let qh = 0, qt = 0; q[qt++] = c0; comp[c0] = id;
        while (qh < qt) {
            const c = q[qh++], i = c % RW;
            for (const d of [-1, 1, -RW, RW]) {
                if ((d === -1 && i === 0) || (d === 1 && i === RW - 1)) continue;
                const nb = c + d; if (nb < 0 || nb >= lab.length || comp[nb] >= 0 || !isLandC(lab[nb])) continue;
                comp[nb] = id; q[qt++] = nb;
            }
        }
        sizes.push(qt);
    }
    const seeds = DISTRICT_SEEDS.map(([name, lat, lon]) => ({ id: DNAMES.indexOf(name), x: (lon - AREA.w) * KX, z: (AREA.n - lat) * KZ }));
    // (a seed that stands in the water or a few metres off its land: the nearest land within 250 m)
    const compAt = (s) => {
        const ci = Math.floor(s.x / CELL), cj = Math.floor(s.z / CELL);
        for (let r = 0; r < 32; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
            if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
            const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= RW || j >= RH) continue;
            if (comp[j * RW + i] >= 0) return comp[j * RW + i];
        }
        return -1;
    };
    const byComp = new Map();
    for (const s of seeds) { const c = compAt(s); s.comp = c; if (c >= 0) (byComp.get(c) || byComp.set(c, []).get(c)).push(s); }
    const lost = seeds.filter((s) => s.comp < 0).map((s) => DNAMES[s.id]);
    if (lost.length) log(`district seeds not on land (left out): ${[...new Set(lost)].join(', ')}`);
    const SG = 400, sgrid = new Map();
    for (let c = 0; c < comp.length; c++) {
        const k = comp[c]; if (k < 0) continue;
        const x = (c % RW + 0.5) * CELL, z = (Math.floor(c / RW) + 0.5) * CELL;
        let b = 0, bd = 1e18; for (const s of (byComp.get(k) || seeds)) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; b = s.id; } }
        dist[c] = b;
    }
    void SG; void sgrid;
    let big = 0; for (const n of sizes) if (n > 4000) big++;
    log(`land components: ${sizes.length} (${big} larger than a quarter of a square kilometre)`);
}
const distAt = (x, z) => { const i = Math.max(0, Math.min(RW - 1, Math.floor(x / CELL))), j = Math.max(0, Math.min(RH - 1, Math.floor(z / CELL))); return dist[j * RW + i]; };
const DN = (n) => DNAMES.indexOf(n);
// districts whose side streets are streets (not residential roads) and whose unknown buildings are tall: by kind, or the city's own `dense: true`
const DKIND = new Map(CITYDEF.districts.map((d) => [d.name, d]));
const DENSE_KINDS = new Set(['towers', 'midtown', 'deco', 'downtown']);
const DENSE = new Set(DNAMES.filter((n) => { const d = DKIND.get(n); return d.dense !== undefined ? d.dense : DENSE_KINDS.has(d.kind); }).map(DN));
const FREEWAYS = !!CITYDEF.freeways;
// (round 22) grade separation, with `freeways: true`: a freeway (motorway and its ramps) is its own one-way carriageway
// that joins the streets only where the map's own ways share a point; roads the map has on different levels (bridge,
// tunnel, layer) cross with no junction; every road node gets a lift (metres above or below the ground) so that a
// crossing has CL metres between the two roads; tunnels (under land or water) are kept, as tubes
const GRADE = FREEWAYS, CL = 6.2;
const areaCut = new Set();      // points where the area's edge cuts a road off
const tubeCut = new Set();      // points where the area's edge cuts a tunnel off under the water (the game carries it on under the belt)

// ------------------------------------------------------------------ streets
const HW_KEEP = { motorway: 1, trunk: 1, primary: 1, secondary: 1, tertiary: 1, unclassified: 1, residential: 1, living_street: 1, primary_link: 1, secondary_link: 1, tertiary_link: 1, trunk_link: 1, motorway_link: 1 };
const RANK = { motorway: 9, trunk: 8, primary: 7, secondary: 6, tertiary: 5, trunk_link: 4, primary_link: 4, secondary_link: 3, tertiary_link: 3, unclassified: 2, residential: 2, living_street: 1 };
const pos = new Map();         // node id -> [x, z] (moved when carriageways are joined)
const signalsAt = new Set();
for (const [id, n] of S.nodes) if (n.tags && (n.tags.highway === 'traffic_signals' || n.tags.crossing === 'traffic_signals')) signalsAt.add(id);
let roads = [];
{
    for (const w of S.ways.values()) {
        const t = w.tags, hw = t.highway;
        if (!HW_KEEP[hw] || t.area === 'yes' || t.tunnel === 'building_passage') continue;
        const wp = wayPts(w);
        if (wp.ids.length < 2) continue;
        // a crossing: a bridge, or a tunnel under the water, with water under it (the game drives both over the water)
        const span = (t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no');
        let wet = 0; if (span) for (let k = 0; k + 1 < wp.pts.length; k++) { const a = wp.pts[k], b = wp.pts[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 8)); for (let q = 0; q < n; q++) { const x = a[0] + (b[0] - a[0]) * (q + 0.5) / n, z = a[1] + (b[1] - a[1]) * (q + 0.5) / n; if (inArea([x, z]) && !landAt(x, z)) wet += l / n; } }
        const isTun = !!(t.tunnel && t.tunnel !== 'no'), isBr = !!(t.bridge && t.bridge !== 'no');
        const rtun = GRADE && isTun && wet > 40;                         // (a tunnel under the water: a tube under the river bed)
        const causeway = !(GRADE && isTun) && (wet > 40 || /Causeway/.test(t.name || ''));
        if (isTun && !causeway && !GRADE) continue;      // (a tunnel under the land: left out)
        let lvl = parseInt(t.layer); if (!Number.isFinite(lvl)) lvl = 0;
        if (isBr && lvl <= 0) lvl = 1; if (isTun && lvl >= 0) lvl = -1; if (!GRADE) lvl = 0;
        lvl = Math.max(-3, Math.min(5, lvl));
        const fw = GRADE && (hw === 'motorway' || hw === 'motorway_link');
        const mway = hw === 'motorway' || hw === 'motorway_link' || hw === 'trunk_link';
        if (mway && !causeway && !FREEWAYS) continue;
        // (the pieces of it on the land that is left: none of it in the cut along the area's edges)
        const runs = []; let run = null;
        let outBefore = false;
        wp.ids.forEach((id, k) => { const p = wp.pts[k]; if (!inArea(p) || cutAt(p[0], p[1])) { if (run) run.cutEnd = true; run = null; outBefore = true; return; } if (!run) { runs.push(run = []); run.cutStart = outBefore; } run.push(id); });
        // (a crossing that the area's edge cuts off over the water, a bridge or tunnel to a shore outside the map: left out,
        // or it would be a bridge that ends in mid-river)
        const wetAt = (id) => { const p = P(id); return !!p && !landAt(p[0], p[1]); };
        for (const ids of runs) {
        if (ids.length < 2) continue;
        if (causeway && ((ids.cutStart && wetAt(ids[0])) || (ids.cutEnd && wetAt(ids[ids.length - 1])))) continue;
        if (ids.cutStart) areaCut.add(ids[0]); if (ids.cutEnd) areaCut.add(ids[ids.length - 1]);
        if (rtun) { if (ids.cutStart && wetAt(ids[0])) tubeCut.add(ids[0]); if (ids.cutEnd && wetAt(ids[ids.length - 1])) tubeCut.add(ids[ids.length - 1]); }
        if (rtun && process.env.TUBE_DEBUG) console.log('  tube', w.id, t.name, hw, 'nds', w.nds.length, 'have', wp.ids.length, 'run', ids.length, ids.cutStart, ids.cutEnd, P(ids[0]).map(Math.round), P(ids[ids.length - 1]).map(Math.round), 'oneway', t.oneway, 'layer', t.layer);
        let oneway = t.oneway === 'yes' || t.oneway === '1' || t.oneway === 'true' ? 1 : t.oneway === '-1' ? -1 : 0;
        if (!t.oneway && (hw === 'motorway' || t.junction === 'roundabout')) oneway = 1;
        if (oneway === -1) { ids.reverse(); oneway = 1; }
        if (fw && !oneway) oneway = 1;      // (a freeway's piece is always one way: a reversible tube, a two-way ramp, runs the way it is drawn)
        for (const id of ids) if (!pos.has(id)) pos.set(id, P(id));
        const lanes = parseInt(t.lanes) || 0;
        roads.push({ id: w.id, hw, rank: RANK[hw], ids, oneway, lanes, name: t.name || t.ref || '', bridge: (t.bridge && t.bridge !== 'no') || causeway, tunnel: !!(t.tunnel && t.tunnel !== 'no'), causeway, gone: false, fw, lvl, tun: GRADE && isTun, rtun, link: hw === 'motorway_link' });
        }
    }
    // (what is left of a crossing that the edge cut: pieces that end over the water where no other road meets them)
    for (let pass = 0, cutN = 1; pass < 40 && cutN; pass++) {
        const use = new Map();
        for (const r of roads) { for (const id of [r.ids[0], r.ids[r.ids.length - 1]]) use.set(id, (use.get(id) || 0) + 1); for (let k = 1; k < r.ids.length - 1; k++) use.set(r.ids[k], (use.get(r.ids[k]) || 0) + 2); }
        const loose = (id) => use.get(id) === 1 && !landAt(pos.get(id)[0], pos.get(id)[1]);
        const n0 = roads.length;
        roads = roads.filter((r) => !(r.causeway && (loose(r.ids[0]) || loose(r.ids[r.ids.length - 1]))));
        cutN = n0 - roads.length;
    }
    log(`streets: ${roads.length} ways kept`);
    dbg('kept', roads);
}
// ---- divided roads: the two carriageways (one way each, the same name, side by side and
// running opposite ways) become one road down their middle
{
    const cand = roads.filter((r) => r.oneway && r.rank >= 3 && r.name && !r.fw);
    // segment grid
    const GS = 60, grid = new Map();
    const key = (i, j) => i * 100000 + j;
    for (const r of cand) for (let k = 0; k + 1 < r.ids.length; k++) {
        const a = pos.get(r.ids[k]), b = pos.get(r.ids[k + 1]);
        const i0 = Math.floor(Math.min(a[0], b[0]) / GS), i1 = Math.floor(Math.max(a[0], b[0]) / GS), j0 = Math.floor(Math.min(a[1], b[1]) / GS), j1 = Math.floor(Math.max(a[1], b[1]) / GS);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const kk = key(i, j); (grid.get(kk) || grid.set(kk, []).get(kk)).push([r, k]); }
    }
    const partnerAt = (r, x, z, dx, dz) => {
        let best = null;
        const i = Math.floor(x / GS), j = Math.floor(z / GS);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [o, k] of grid.get(key(i + a, j + b)) || []) {
            if (o === r || o.gone || o.name !== r.name || o.lvl !== r.lvl) continue;
            const p = pos.get(o.ids[k]), q = pos.get(o.ids[k + 1]);
            const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.5) continue;
            if (((q[0] - p[0]) * dx + (q[1] - p[1]) * dz) / l > -0.75) continue;
            const s = G.distToSeg(x, z, p[0], p[1], q[0], q[1]);
            if (s.d > 4 && s.d < 48 && (!best || s.d < best.d)) best = { ...s, o };
        }
        return best;
    };
    let merged = 0;
    // the carriageway kept is the one heading north or east
    for (const r of cand) {
        if (r.gone) continue;
        const a = pos.get(r.ids[0]), b = pos.get(r.ids[r.ids.length - 1]);
        if ((b[0] - a[0]) - (b[1] - a[1]) < 0) continue;
        let hits = 0, n = 0; const moves = [];
        for (let k = 0; k < r.ids.length; k++) {
            const p = pos.get(r.ids[k]);
            const p0 = pos.get(r.ids[Math.max(0, k - 1)]), p1 = pos.get(r.ids[Math.min(r.ids.length - 1, k + 1)]);
            const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
            const m = partnerAt(r, p[0], p[1], (p1[0] - p0[0]) / l, (p1[1] - p0[1]) / l);
            n++; if (m) { hits++; moves.push([k, m]); }
        }
        if (hits < Math.max(2, n * 0.5)) continue;
        // move the kept carriageway halfway over, and take the partners out
        const partners = new Set(moves.map((m) => m[1].o));
        for (const [k, m] of moves) { const p = pos.get(r.ids[k]); pos.set(r.ids[k], [(p[0] + m.x) / 2, (p[1] + m.z) / 2]); }
        for (const o of partners) { o.gone = true; o.mergedInto = r; }
        r.oneway = 0; r.lanes = (r.lanes || 2) + Math.max(...[...partners].map((o) => o.lanes || 2)); r.divided = true;
        merged++;
    }
    // nodes of the dropped carriageways that other streets still use: onto the kept road
    const used = new Map();
    for (const r of roads) if (!r.gone) for (const id of r.ids) used.set(id, (used.get(id) || 0) + 1);
    const remap = new Map();
    for (const o of roads) {
        if (!o.gone) continue;
        const keep = o.mergedInto;
        for (const id of o.ids) {
            if (!used.has(id) || remap.has(id)) continue;
            if (keep.ids.includes(id)) continue;
            const p = pos.get(id);
            const line = keep.ids.map((i) => pos.get(i));
            const s = G.nearestOnLine(p[0], p[1], line);
            if (!s || s.d > 60) continue;
            // an existing point of the kept road close by, else a new one on it
            let near = -1;
            for (const k of [s.seg, s.seg + 1]) if (Math.hypot(line[k][0] - s.x, line[k][1] - s.z) < 9) near = keep.ids[k];
            if (near >= 0) remap.set(id, near);
            else { pos.set(id, [s.x, s.z]); keep.ids.splice(s.seg + 1, 0, id); }
        }
    }
    for (const r of roads) if (!r.gone) r.ids = r.ids.map((id) => remap.get(id) ?? id).filter((id, k, a) => k === 0 || id !== a[k - 1]);
    for (const [a, b] of remap) { if (signalsAt.has(a)) signalsAt.add(b); if (tubeCut.has(a)) tubeCut.add(b); if (areaCut.has(a)) areaCut.add(b); }
    dbg('merge', roads);
    roads = roads.filter((r) => !r.gone && r.ids.length >= 2);
    log(`divided roads joined: ${merged}, nodes moved onto them ${remap.size}`);
}
// ---- gaps: where a divided road's kept carriageway changes side at a bend, or a causeway
// came down from an expressway that is left out, a road ends close to another one; joined
{
    const ends = () => { const u = new Map(); for (const r of roads) r.ids.forEach((id, k) => u.set(id, (u.get(id) || 0) + (k === 0 || k === r.ids.length - 1 ? 1 : 2))); return u; };
    let use = ends(), joined = 0, linked = 0;
    const snapTo = (o, s) => {
        const line = o.ids.map((i) => pos.get(i));
        for (const k of [s.seg, s.seg + 1]) if (Math.hypot(line[k][0] - s.x, line[k][1] - s.z) < 9) return o.ids[k];
        const id = -(1e6 + pos.size); pos.set(id, [s.x, s.z]); o.ids.splice(s.seg + 1, 0, id); return id;
    };
    const near = (id, pred, maxD) => {
        const p = pos.get(id); let best = null;
        for (const o of roads) {
            if (!pred(o)) continue;
            const line = o.ids.map((i) => pos.get(i));
            let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of line) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
            if (p[0] < x0 - maxD || p[0] > x1 + maxD || p[1] < z0 - maxD || p[1] > z1 + maxD) continue;
            const s = G.nearestOnLine(p[0], p[1], line);
            if (s && s.d < maxD && s.d > 0.5 && (!best || s.d < best.s.d)) best = { o, s };
        }
        return best;
    };
    for (const r of roads) {
        if (!r.divided && !r.causeway) continue;
        for (const end of [0, 1]) {
            const id = end ? r.ids[r.ids.length - 1] : r.ids[0];
            if (use.get(id) !== 1) continue;
            // the same road's other carriageway or piece, close by
            let b = near(id, (o) => o !== r && o.name === r.name && !o.ids.includes(id), 48);
            if (b) { const t = snapTo(b.o, b.s); if (end) r.ids.push(t); else r.ids.unshift(t); joined++; use = ends(); continue; }
        }
    }
    log(`gaps joined: ${joined} along divided roads`);
}
// ---- the game's class of each road
const gameClass = (r, x, z) => {
    if (r.fw) return r.hw === 'motorway' ? R.HIGHWAY : R.RAMP;      // (a freeway's carriageway; its ramps)
    if ((r.causeway || FREEWAYS) && (r.hw === 'motorway' || r.hw === 'trunk')) return R.HIGHWAY;
    const dense = DENSE.has(distAt(x, z));
    switch (r.hw) {
        case 'trunk': case 'primary': case 'motorway': return R.AVENUE;
        case 'secondary': return r.divided || r.lanes >= 4 ? R.AVENUE : R.STREET;
        case 'tertiary': return r.divided && r.lanes >= 4 ? R.AVENUE : R.STREET;
        case 'trunk_link': case 'primary_link': case 'secondary_link': case 'tertiary_link': case 'motorway_link': return R.STREET;
        case 'living_street': return R.RESID;
        default: return dense ? R.STREET : R.RESID;
    }
};
// ---- the network: nodes where streets meet or end, polylines between them
let N = [], E = [];
{
    const use = new Map();
    for (const r of roads) r.ids.forEach((id, k) => use.set(id, (use.get(id) || 0) + (k === 0 || k === r.ids.length - 1 ? 2 : 1)));
    const nodeOf = new Map();
    const getNode = (id) => { let k = nodeOf.get(id); if (k === undefined) { k = N.length; nodeOf.set(id, k); const p = pos.get(id); N.push({ x: p[0], z: p[1], signal: signalsAt.has(id), cut: tubeCut.has(id), acut: areaCut.has(id), edges: [] }); } return k; };
    for (const r of roads) {
        let start = 0;
        for (let k = 1; k < r.ids.length; k++) {
            if (k < r.ids.length - 1 && use.get(r.ids[k]) < 2) continue;
            const seg = r.ids.slice(start, k + 1);
            const pts = seg.map((id) => pos.get(id));
            // simplify the bends, then cut into pieces of at most 70 m
            const keep = G.simplify(pts, 2.5).map((i) => pts[i]);
            let prev = getNode(seg[0]);
            const last = getNode(seg[seg.length - 1]);
            for (let i = 1; i < keep.length; i++) {
                const a = N[prev], b = keep[i];
                const l = Math.hypot(b[0] - a.x, b[1] - a.z);
                const pieces = Math.max(1, Math.ceil(l / 70));
                for (let s = 1; s <= pieces; s++) {
                    let nk;
                    if (i === keep.length - 1 && s === pieces) nk = last;
                    else { nk = N.length; N.push({ x: a.x + (b[0] - a.x) * s / pieces, z: a.z + (b[1] - a.z) * s / pieces, signal: false, edges: [] }); }
                    if (nk !== prev) E.push({ a: prev, b: nk, r, oneway: r.oneway });
                    prev = nk;
                }
            }
            start = k;
        }
    }
    log(`network: ${N.length} nodes, ${E.length} pieces`);
    dbg('network', E);
}
// Clean the network for the game: crossings without a junction get one, junctions closer
// than a road's width are joined, at most one road to each side of a junction.
function relink() {
    for (const n of N) n.edges = [];
    E = E.filter((e) => !e.dead && e.a !== e.b);
    const seen = new Map();
    for (const e of E) {
        const k = Math.min(e.a, e.b) * 1e7 + Math.max(e.a, e.b);
        const o = seen.get(k);
        // (round 22: two freeway pieces between the same two points are the two ways of one road: kept apart by a point in the middle of the second, 4 m to its right)
        if (o && o.r.fw && e.r.fw && o.a === e.a) { e.dead = true; continue; }      // (the same piece twice)
        if (o && (o.r.fw || e.r.fw)) {
            const A = N[e.a], B = N[e.b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1, m = N.length;
            N.push({ x: (A.x + B.x) / 2 - (B.z - A.z) / l * 4, z: (A.z + B.z) / 2 + (B.x - A.x) / l * 4, signal: false, edges: [] });
            E.push({ ...e, a: m, b: e.b }); e.b = m; continue;
        }
        if (o) { if (e.r.rank > o.r.rank) { o.r = e.r; } if (o.oneway && (e.oneway || o.a !== e.a)) o.oneway = e.oneway && o.a === e.a ? 1 : 0; e.dead = true; continue; }
        seen.set(k, e);
    }
    E = E.filter((e) => !e.dead);
    E.forEach((e, i) => { e.id = i; N[e.a].edges.push(i); N[e.b].edges.push(i); e.len = Math.hypot(N[e.b].x - N[e.a].x, N[e.b].z - N[e.a].z); });
}
relink();
{
    // crossings
    const GS = 50, grid = new Map(); const key = (i, j) => i * 100000 + j;
    E.forEach((e, id) => { const a = N[e.a], b = N[e.b]; for (let i = Math.floor(Math.min(a.x, b.x) / GS); i <= Math.floor(Math.max(a.x, b.x) / GS); i++) for (let j = Math.floor(Math.min(a.z, b.z) / GS); j <= Math.floor(Math.max(a.z, b.z) / GS); j++) { const k = key(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(id); } });
    const cuts = new Map();     // edge id -> [{t, node}]
    const done = new Set();
    let nx = 0;
    for (const ids of grid.values()) for (let p = 0; p < ids.length; p++) for (let q = p + 1; q < ids.length; q++) {
        const e = E[ids[p]], f = E[ids[q]];
        const pk = Math.min(e.id, f.id) * 1e6 + Math.max(e.id, f.id); if (done.has(pk)) continue; done.add(pk);
        if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
        if (GRADE && (e.r.fw || f.r.fw || e.r.lvl !== f.r.lvl)) continue;      // (on two levels: no junction)
        const hit = G.segIntersect([N[e.a].x, N[e.a].z], [N[e.b].x, N[e.b].z], [N[f.a].x, N[f.a].z], [N[f.b].x, N[f.b].z]);
        if (!hit) continue;
        const k = N.length; N.push({ x: hit.x, z: hit.z, signal: false, edges: [] });
        (cuts.get(e.id) || cuts.set(e.id, []).get(e.id)).push({ t: hit.t, n: k });
        (cuts.get(f.id) || cuts.set(f.id, []).get(f.id)).push({ t: hit.u, n: k });
        nx++;
    }
    for (const [id, list] of cuts) {
        const e = E[id]; list.sort((a, b) => a.t - b.t);
        let prev = e.a;
        for (const c of list) { E.push({ a: prev, b: c.n, r: e.r, oneway: e.oneway }); prev = c.n; }
        E.push({ a: prev, b: e.b, r: e.r, oneway: e.oneway }); e.dead = true;
    }
    relink();
    log(`crossings given a junction: ${nx}`);
    dbg('crossings', E);
}
// A causeway that came down from an expressway left out of the game (I-395 at the
// MacArthur's west end) ends short of the streets: taken down to the nearest main road,
// over land most of the way (never a made-up bridge across open water).
{
    let linked = 0;
    const deg = new Int32Array(N.length); for (const e of E) { deg[e.a]++; deg[e.b]++; }
    for (const e of E.slice()) {
        // (round 22: and a bridge's approach over the land that the area's edge cuts off before it comes down, like the
        // Brooklyn and Manhattan Bridges' in Brooklyn: its last piece comes down to the nearest main road as a plain street)
        const approach = GRADE && !e.r.causeway && !e.r.fw && e.r.lvl > 0;
        if ((!e.r.causeway && !approach) || e.r.fw) continue;
        const lr = approach ? { ...e.r, lvl: 0, bridge: false, tun: false, tunnel: false, up: false, down: false } : e.r;
        for (const v of [e.a, e.b]) {
            if (deg[v] !== 1) continue;
            const p = N[v];
            let best = null;
            for (const f of E) {
                if (f.r.causeway || f.r.rank < 5 || f.dead || f.r.fw || f.r.lvl) continue;
                const A = N[f.a], B = N[f.b];
                const q = G.distToSeg(p.x, p.z, A.x, A.z, B.x, B.z);
                if (q.d < 420 && (!best || q.d < best.q.d)) best = { f, q };
            }
            if (!best) continue;
            let dry = 0; for (let k = 1; k <= 10; k++) if (landAt(p.x + (best.q.x - p.x) * k / 10, p.z + (best.q.z - p.z) * k / 10)) dry++;
            if (dry < 6) continue;
            // the main road split where the link meets it
            const f = best.f, m = N.length; N.push({ x: best.q.x, z: best.q.z, signal: true, edges: [] });
            E.push({ a: f.a, b: m, r: f.r, oneway: f.oneway }, { a: m, b: f.b, r: f.r, oneway: f.oneway }); f.dead = true;
            const l = Math.hypot(best.q.x - p.x, best.q.z - p.z), pieces = Math.max(1, Math.ceil(l / 70));
            let prev = v;
            for (let s2 = 1; s2 <= pieces; s2++) {
                let nk = m;
                if (s2 < pieces) { nk = N.length; N.push({ x: p.x + (best.q.x - p.x) * s2 / pieces, z: p.z + (best.q.z - p.z) * s2 / pieces, signal: false, edges: [] }); }
                E.push({ a: prev, b: nk, r: lr, oneway: 0 }); prev = nk;
            }
            deg[v] = 2; linked++;
        }
    }
    relink();
    log(`causeway ends taken down to a main road: ${linked}`);
}
const minLen = (e) => {
    const a = N[e.a], b = N[e.b];
    const wa = Math.max(...a.edges.map((i) => RW_HALF[E[i].cls ?? 1] || 6)), wb = Math.max(...b.edges.map((i) => RW_HALF[E[i].cls ?? 1] || 6));
    return (wa + wb) * 0.8 + 6;
};
function classify() { for (const e of E) { const a = N[e.a], b = N[e.b]; e.cls = gameClass(e.r, (a.x + b.x) / 2, (a.z + b.z) / 2); } }
classify();
function mergeNodes(keep, gone) {
    const k = N[keep], g = N[gone];
    const dk = k.edges.length, dg = g.edges.length;
    if (dk >= 3 && dg >= 3) { k.x = (k.x + g.x) / 2; k.z = (k.z + g.z) / 2; } else if (dg >= 3 && dk < 3) { k.x = g.x; k.z = g.z; }
    k.signal = k.signal || g.signal; k.cut = k.cut || g.cut; k.fwEnd = k.fwEnd || g.fwEnd; k.acut = k.acut || g.acut;
    for (const e of E) { if (e.a === gone) e.a = keep; if (e.b === gone) e.b = keep; }
    g.dead = true;
}
for (let pass = 0; pass < 12; pass++) {
    let n = 0;
    const order = E.slice().sort((a, b) => a.len - b.len);
    const touched = new Set();
    for (const e of order) {
        if (touched.has(e.a) || touched.has(e.b)) continue;
        if (e.len >= minLen(e)) continue;
        const a = N[e.a], b = N[e.b];
        // a shape point goes; between two junctions they become one
        const keep = b.edges.length > a.edges.length ? e.b : e.a, gone = keep === e.a ? e.b : e.a;
        mergeNodes(keep, gone); touched.add(keep); touched.add(gone); n++;
    }
    relink();
    if (!n) break;
    log(`pass ${pass}: ${n} short pieces joined`);
}
// (round 22) Freeways: ramps that lead nowhere (the area's edge cut them, or their street was left out) are taken out,
// and where the area's edge cuts a freeway, the carriageway that leaves the map is joined to the one that comes in
// (a turn-round at the edge of the map, so that no one-way road ends in a dead end)
// (and, driving the right way: a piece that nothing leads into, or that leads into nothing. A street, a tunnel's cut end
// and, for a carriageway, the area's edge are where traffic comes from and goes to)
const pruneRamps = () => {
    let pruned = 0;
    const atEdge = (n) => n.acut || n.fwEnd || Math.min(n.x, n.z, W - n.x, H - n.z) < 260;
    for (let pass = 0; pass < 600; pass++) {
        let n = 0;
        const street = new Uint8Array(N.length), inn = new Uint8Array(N.length), out = new Uint8Array(N.length);
        for (const e of E) { if (e.dead) continue; if (!e.r.fw) { street[e.a] = street[e.b] = 1; } else { out[e.a] = 1; inn[e.b] = 1; if (!e.oneway) { out[e.b] = 1; inn[e.a] = 1; } } }
        for (const e of E) {
            if (e.dead || !e.r.fw) continue;
            const A = N[e.a], B = N[e.b];
            if (e.r.link && (A.edges.length === 1 || B.edges.length === 1)) { e.dead = true; n++; continue; }
            if (!e.oneway) continue;
            const okA = street[e.a] || inn[e.a] || A.cut || (!e.r.link && atEdge(A)), okB = street[e.b] || out[e.b] || B.cut || (!e.r.link && atEdge(B));
            if (!okA || !okB) { e.dead = true; n++; }
        }
        if (!n) break; pruned += n; relink();
    }
    return pruned;
};
if (GRADE) {
    // (a tunnel under the water that stops in the water, at the area's edge or where the map's own way ends at a border: the game carries it on)
    for (const n of N) n.cut = false;
    for (const e of E) { if (e.dead || !e.r.rtun) continue; for (const v of [e.a, e.b]) if (N[v].edges.length === 1 && !landAt(N[v].x, N[v].z)) N[v].cut = true; }
    const pruned = pruneRamps();
    const ends = [];
    for (let i = 0; i < N.length; i++) {
        const n = N[i]; if (n.dead || n.edges.length !== 1 || n.cut) continue;
        const e = E[n.edges[0]]; if (!e.r.fw || e.r.link || !e.oneway) continue;
        if (!n.acut && Math.min(n.x, n.z, W - n.x, H - n.z) > 260) continue;      // (the area's edge cut it off, or it ends at the edge)
        ends.push({ i, out: e.b === i, e, done: false }); n.fwEnd = true;
    }
    let turns = 0;
    for (const o of ends) {
        if (!o.out || o.done) continue;
        let best = null, bd = 450;
        for (const q of ends) { if (q.out || q.done) continue; const d = Math.hypot(N[q.i].x - N[o.i].x, N[q.i].z - N[o.i].z); if (d < bd && d > 1) { bd = d; best = q; } }
        if (!best) continue;
        o.done = best.done = true;
        E.push({ a: o.i, b: best.i, r: { id: -1, hw: 'motorway_link', rank: 4, oneway: 1, lanes: 1, name: o.e.r.name, bridge: false, tunnel: false, causeway: false, fw: true, lvl: 0, tun: false, rtun: false, link: true, turn: true }, oneway: 1 });
        turns++;
    }
    relink();
    // a freeway piece that ends inside the area (the map's road goes on as a kind the game leaves out: a service road, a
    // bus ramp, a toll plaza) is joined to the nearest street within 120 m by a ramp; one that cannot be is taken out
    // back to its last junction
    let joinedIn = 0, cutBackN = 0;
    {
        const LINK = (name) => ({ id: -1, hw: 'motorway_link', rank: 4, oneway: 1, lanes: 1, name, bridge: false, tunnel: false, causeway: false, fw: true, lvl: 0, tun: false, rtun: false, link: true });
        const loose = [];
        for (let i = 0; i < N.length; i++) { const n = N[i]; if (n.dead || n.edges.length !== 1 || n.cut || n.fwEnd) continue; const e = E[n.edges[0]]; if (e.r.fw) loose.push(i); }
        for (const v of loose) {
            const p = N[v], e = E[N[v].edges[0]]; let best = null;
            for (const f of E) {
                if (f.dead || f.r.fw || f.r.lvl || f.r.causeway) continue;
                const A = N[f.a], B = N[f.b];
                if (Math.min(A.x, B.x) > p.x + 120 || Math.max(A.x, B.x) < p.x - 120 || Math.min(A.z, B.z) > p.z + 120 || Math.max(A.z, B.z) < p.z - 120) continue;
                const q = G.distToSeg(p.x, p.z, A.x, A.z, B.x, B.z);
                if (q.d < 120 && q.d > 6 && (!best || q.d < best.q.d)) best = { f, q };
            }
            if (!best) continue;
            const f = best.f; let m;
            if (Math.hypot(N[f.a].x - best.q.x, N[f.a].z - best.q.z) < 12) m = f.a; else if (Math.hypot(N[f.b].x - best.q.x, N[f.b].z - best.q.z) < 12) m = f.b;
            else { m = N.length; N.push({ x: best.q.x, z: best.q.z, signal: false, edges: [] }); E.push({ a: f.a, b: m, r: f.r, oneway: f.oneway, cls: f.cls }, { a: m, b: f.b, r: f.r, oneway: f.oneway, cls: f.cls }); f.dead = true; }
            const out = e.b === v, l = Math.hypot(N[m].x - p.x, N[m].z - p.z), pieces = Math.max(1, Math.ceil(l / 70)), lr = LINK(e.r.name);
            let prev = v;
            for (let s2 = 1; s2 <= pieces; s2++) {
                let nk = m;
                if (s2 < pieces) { nk = N.length; N.push({ x: p.x + (N[m].x - p.x) * s2 / pieces, z: p.z + (N[m].z - p.z) * s2 / pieces, signal: false, edges: [] }); }
                E.push(out ? { a: prev, b: nk, r: lr, oneway: 1 } : { a: nk, b: prev, r: lr, oneway: 1 }); prev = nk;
            }
            joinedIn++;
        }
        relink();
        for (let pass = 0; pass < 400; pass++) {
            let n = 0;
            for (const e of E) { if (e.dead || !e.r.fw) continue; for (const v of [e.a, e.b]) if (N[v].edges.length === 1 && !N[v].cut && !N[v].fwEnd) { e.dead = true; n++; break; } }
            if (!n) break; cutBackN += n; relink();
        }
    }
    classify();
    log(`freeways: ${joinedIn} ends inside the area joined to a street, ${cutBackN} pieces that led nowhere taken out`);
    log(`freeways: ${pruned} pieces of ramp that led nowhere taken out, ${turns} turn-rounds at the area's edge (${ends.length} carriageway ends there)`);
}
// arms: 0 north (-z), 1 east, 2 south, 3 west; one road to each side
const armDir = (n, e) => { const o = N[e.a === n ? e.b : e.a], dx = o.x - N[n].x, dz = o.z - N[n].z; return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz < 0 ? 0 : 2); };
{
    let dropped = 0, swapped = 0;
    for (let pass = 0; pass < 10; pass++) {
        for (const e of E) if (e.keepArm === undefined) e.armA = armDir(e.a, e);
        let changed = false;
        for (let ni = 0; ni < N.length; ni++) {
            const n = N[ni]; if (n.dead || n.edges.length < 2) continue;
            const slots = [-1, -1, -1, -1];
            const es = n.edges.map((i) => E[i]).filter((e) => !e.r.fw).sort((p, q) => (q.r.rank - p.r.rank) || (q.len - p.len));
            for (const e of es) {
                const arm = e.a === ni ? e.armA : (e.armA + 2) % 4;
                if (slots[arm] < 0) { slots[arm] = e.id; continue; }
                // the other axis, if that side is free at both ends and the road is not far off it
                const o = N[e.a === ni ? e.b : e.a], dx = o.x - n.x, dz = o.z - n.z;
                const alt = Math.abs(dx) > Math.abs(dz) ? (dz < 0 ? 0 : 2) : (dx > 0 ? 1 : 3);
                const ang = Math.atan2(Math.min(Math.abs(dx), Math.abs(dz)), Math.max(Math.abs(dx), Math.abs(dz)));
                const other = e.a === ni ? e.b : e.a, otherArm = (alt + 2) % 4;
                const freeOther = !N[other].edges.some((i) => i !== e.id && !E[i].r.fw && (E[i].a === other ? E[i].armA : (E[i].armA + 2) % 4) === otherArm);
                if (slots[alt] < 0 && ang > 0.35 && freeOther) { slots[alt] = e.id; e.armA = e.a === ni ? alt : otherArm; e.fixed = true; swapped++; continue; }
                e.dead = true; dropped++; changed = true;
            }
        }
        // (fixed arms stay fixed in the next pass)
        for (const e of E) if (e.fixed) e.keepArm = e.armA;
        relink();
        for (const e of E) if (e.keepArm !== undefined) e.armA = e.keepArm;
        if (!changed) break;
    }
    dbg('arms', E);
    log(`arms: ${swapped} roads turned to a free side, ${dropped} roads dropped at crowded junctions`);
}
// (round 22) The freeways' pieces take no part in the rule above (a ramp leaves its carriageway at a small angle: two
// roads to one side). Between freeway points they need no side. Where a ramp ends at a street junction it takes a
// free side there: the one it points to, else the nearest free one; at a junction with all four sides taken it joins
// the street a little way along instead. A ramp always joins.
if (GRADE) {
    const used = [];
    for (const e of E) { if (e.r.fw) continue; used[e.a] |= 1 << e.armA; used[e.b] |= 1 << ((e.armA + 2) % 4); }
    const isStreet = (v) => N[v].street || N[v].edges.some((i) => E[i] && !E[i].r.fw);
    let moved = 0, splitN = 0, lost = 0;
    for (const e of E.slice()) {
        if (!e.r.fw || !(isStreet(e.a) && isStreet(e.b))) continue;
        const m = N.length; N.push({ x: (N[e.a].x + N[e.b].x) / 2, z: (N[e.a].z + N[e.b].z) / 2, signal: false, edges: [] });
        E.push({ a: m, b: e.b, r: e.r, oneway: e.oneway, cls: e.cls }); e.b = m; splitN++;
    }
    for (const e of E) {
        if (!e.r.fw || e.dead) continue;
        const sa = isStreet(e.a), sb = isStreet(e.b);
        if (!sa && !sb) { e.armA = armDir(e.a, e); continue; }
        let S = sa ? e.a : e.b; const F = sa ? e.b : e.a;
        const pick = (S) => {
            const dx = N[F].x - N[S].x, dz = N[F].z - N[S].z, u = used[S] | 0;
            const k0 = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz < 0 ? 0 : 2), k1 = Math.abs(dx) > Math.abs(dz) ? (dz < 0 ? 0 : 2) : (dx > 0 ? 1 : 3);
            if (!(u & (1 << k0))) return k0; if (!(u & (1 << k1))) return k1;
            for (let k = 0; k < 4; k++) if (!(u & (1 << k))) return k;
            return -1;
        };
        let k = pick(S);
        if (k < 0) {
            let g = null, gd = -5;
            for (const i of N[S].edges) {
                const o = E[i]; if (!o || o.r.fw || o.dead || (o.a !== S && o.b !== S)) continue;
                const Xn = N[o.a === S ? o.b : o.a], l = Math.hypot(Xn.x - N[S].x, Xn.z - N[S].z) || 1, fl = Math.hypot(N[F].x - N[S].x, N[F].z - N[S].z) || 1;
                const d = ((Xn.x - N[S].x) * (N[F].x - N[S].x) + (Xn.z - N[S].z) * (N[F].z - N[S].z)) / l / fl;
                const sc = d + (l > 30 ? 2 : l > 12 ? 0 : -9);      // (a piece long enough to take a new point; a short one if there is no other)
                if (sc > gd) { gd = sc; g = o; }
            }
            if (!g) { e.dead = true; lost++; continue; }
            const Xi = g.a === S ? g.b : g.a, l = Math.hypot(N[Xi].x - N[S].x, N[Xi].z - N[S].z), t = Math.min(0.5, 26 / l), m = N.length;
            N.push({ x: N[S].x + (N[Xi].x - N[S].x) * t, z: N[S].z + (N[Xi].z - N[S].z) * t, signal: false, edges: [], street: true });
            E.push({ ...g, a: m, b: g.b }); g.b = m;
            used[m] = (1 << g.armA) | (1 << ((g.armA + 2) % 4));
            if (e.a === S) e.a = m; else e.b = m;
            S = m; k = pick(S); moved++;
        }
        used[S] |= 1 << k;
        e.armA = e.a === S ? k : (k + 2) % 4;
    }
    relink();
    // a point where more than four freeway pieces meet (several splits and joins close together, made one point when
    // the short pieces were joined): the game's junctions take four; two of the pieces that leave it (or two that
    // arrive) are moved to a new point 8 m on, joined to the first by a short piece
    let many = 0;
    for (let pass = 0; pass < 6; pass++) {
        let n2 = 0;
        for (let v = 0, n0 = N.length; v < n0; v++) {
            const nd = N[v]; if (nd.dead || nd.edges.length <= 4) continue;
            const es = nd.edges.map((i) => E[i]).filter((e) => e.r.fw), outs = es.filter((e) => e.a === v), ins = es.filter((e) => e.b === v);
            const mv = (outs.length >= 2 ? outs : ins).slice(0, 2), isOut = outs.length >= 2;
            if (mv.length < 2) continue;
            let dx = 0, dz = 0, lmin = 1e9;
            for (const e of mv) { const o = N[isOut ? e.b : e.a], l = Math.hypot(o.x - nd.x, o.z - nd.z) || 1; dx += (o.x - nd.x) / l; dz += (o.z - nd.z) / l; lmin = Math.min(lmin, l); }
            const dl = Math.hypot(dx, dz) || 1, d = Math.min(8, lmin * 0.4), m = N.length;
            N.push({ x: nd.x + dx / dl * d, z: nd.z + dz / dl * d, signal: false, edges: [] });
            for (const e of mv) { if (isOut) e.a = m; else e.b = m; }
            const c = isOut ? { a: v, b: m } : { a: m, b: v };
            E.push({ ...c, r: mv[0].r, oneway: 1, cls: mv[0].cls, armA: 2 });
            n2++; many++;
        }
        relink(); if (!n2) break;
    }
    const pruned = pruneRamps();
    log(`freeways: ${many} points of more than four pieces divided`);
    log(`freeways: ${E.filter((e) => e.r.fw).length} pieces; ${splitN} ramps between two junctions given a point, ${moved} ramps joined a street beside a full junction, ${lost + pruned} lost`);
}
// shape points that are left with one road on each side and nothing else: keep (they bend
// the road); dead nodes out; keep the largest connected network
let ND, ED;
{
    const comp = new Int32Array(N.length).fill(-1); let best = -1, bestN = 0, c = 0;
    for (let s = 0; s < N.length; s++) {
        if (comp[s] >= 0 || N[s].dead || !N[s].edges.length) continue;
        const st = [s]; comp[s] = c; let n = 0;
        while (st.length) { const v = st.pop(); n++; for (const ei of N[v].edges) { const e = E[ei], w = e.a === v ? e.b : e.a; if (comp[w] < 0) { comp[w] = c; st.push(w); } } }
        if (n > 40) log(`  a network of ${n} points round ${Math.round(N[s].x)}, ${Math.round(N[s].z)}`);
        if (n > bestN) { bestN = n; best = c; } c++;
    }
    const map = new Int32Array(N.length).fill(-1);
    ND = []; ED = [];
    for (let i = 0; i < N.length; i++) if (comp[i] === best) { map[i] = ND.length; ND.push(N[i]); }
    for (const e of E) if (comp[e.a] === best) ED.push({ ...e, a: map[e.a], b: map[e.b] });
    // drop pieces outside the area
    log(`network kept: ${ND.length} nodes, ${ED.length} roads (${c} networks, the largest kept)`);
}

// ------------------------------------------------------------------ levels (round 22)
// The lift of every road point: metres above (a deck, an embankment) or below (a cutting, a tunnel) the ground.
// Where two roads cross without a junction the upper one is the one the map has on the higher level (bridge,
// tunnel, layer); a freeway with nothing said goes over. A bridge is lifted by its layer (CL metres a layer) only
// if a road passes under it; a tunnel goes down if a road passes over it or it lies under the water. A street's
// bridge over a freeway on the ground stays where it is and the freeway goes down under it in a cutting (the
// Downtown Connector). From there the lift runs out along the roads at a slope (3.5 % on a carriageway, 6 % on a
// ramp, 7 % on a street). `span`: the piece is carried (a deck, or a road over a cutting): the game leaves the
// ground under it alone.
const lift = new Float32Array(ND.length);
if (GRADE) {
    const adj = ND.map(() => []);
    ED.forEach((e, i) => { adj[e.a].push(i); adj[e.b].push(i); e.len = Math.hypot(ND[e.b].x - ND[e.a].x, ND[e.b].z - ND[e.a].z); });
    const GS = 50, grid = new Map(); const key = (i, j) => i * 100000 + j;
    ED.forEach((e, id) => { e.id = id; const a = ND[e.a], b = ND[e.b]; for (let i = Math.floor(Math.min(a.x, b.x) / GS); i <= Math.floor(Math.max(a.x, b.x) / GS); i++) for (let j = Math.floor(Math.min(a.z, b.z) / GS); j <= Math.floor(Math.max(a.z, b.z) / GS); j++) { const k = key(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(id); } });
    const X = [], done = new Set();
    let flat = 0;
    let touch = 0;
    const near = (e, f, reach) => {
        const d = new Map([[e.a, 0], [e.b, 0]]), q = [e.a, e.b];
        for (let h = 0; h < q.length; h++) {
            const v = q[h], dv = d.get(v);
            if (v === f.a || v === f.b) return true;
            for (const ei of adj[v]) { const g = ED[ei], w = g.a === v ? g.b : g.a, nd = dv + g.len; if (nd <= reach && nd < (d.get(w) ?? 1e9)) { d.set(w, nd); q.push(w); } }
        }
        return false;
    };
    for (const ids of grid.values()) for (let p = 0; p < ids.length; p++) for (let q = p + 1; q < ids.length; q++) {
        const e = ED[ids[p]], f = ED[ids[q]];
        const pk = Math.min(e.id, f.id) * 1e6 + Math.max(e.id, f.id); if (done.has(pk)) continue; done.add(pk);
        if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
        const hit = G.segIntersect([ND[e.a].x, ND[e.a].z], [ND[e.b].x, ND[e.b].z], [ND[f.a].x, ND[f.a].z], [ND[f.b].x, ND[f.b].z]);
        if (!hit) continue;
        const le = e.r.lvl, lf = f.r.lvl;
        let U, D, tU, tD;
        if (le === lf) {
            if (!e.r.fw && !f.r.fw) { flat++; continue; }
            // (two freeway pieces on one level that cross at a small angle: two roads side by side whose simplified lines touch)
            { const ex = ND[e.b].x - ND[e.a].x, ez = ND[e.b].z - ND[e.a].z, fx = ND[f.b].x - ND[f.a].x, fz = ND[f.b].z - ND[f.a].z; if (Math.abs(ex * fz - ez * fx) / ((e.len || 1) * (f.len || 1)) < 0.5) { touch++; continue; } }
            // (the crossing point can slide off the end of a bridge when the lines are simplified: a piece next to a bridge of its own road counts as the bridge)
            const nl = (g) => { let m = g.r.lvl; for (const v of [g.a, g.b]) for (const ei of adj[v]) if (ED[ei].r.fw === g.r.fw) m = Math.max(m, ED[ei].r.lvl); return m; };
            const ne = nl(e), nf = nl(f);
            const up = ne !== nf ? (ne > nf ? e : f) : e.r.fw && f.r.fw ? (f.r.link && !e.r.link ? f : e) : (e.r.fw ? e : f);
            U = up; D = up === e ? f : e;
        } else { U = le > lf ? e : f; D = U === e ? f : e; }
        tU = U === e ? hit.t : hit.u; tD = U === e ? hit.u : hit.t;
        // (a ramp that runs beside its carriageway can cut across its line just after it leaves it: not a crossing.
        // Two roads joined by less than 130 m of road cannot be a level apart)
        // (and a ramp's last piece can lie across the street it joins, right at their junction: within 60 m of road)
        if (near(U, D, U.r.fw && D.r.fw ? 130 : 60)) { touch++; continue; }
        if (le === lf) U.bump = true;
        X.push({ U, D, tU, tD, dip: false });
    }
    // what each point would like to be: the level of its bridge or tunnel, the bottom of a cutting; the ground elsewhere
    const want = new Float32Array(ND.length), wpos = new Float32Array(ND.length), wneg = new Float32Array(ND.length);
    const lv = (e) => e.r.lvl + (e.bump ? 1 : 0);
    const up = (e, t) => { wpos[e.a] = Math.max(wpos[e.a], t); wpos[e.b] = Math.max(wpos[e.b], t); }, down = (e, t) => { wneg[e.a] = Math.min(wneg[e.a], t); wneg[e.b] = Math.min(wneg[e.b], t); };
    for (const c of X) {
        const { U, D } = c;
        if (!U.r.fw && D.r.fw && lv(D) === 0 && U.r.lvl === 1) { c.dip = true; U.over = true; down(D, -CL); continue; }
        if (U.r.lvl > 0) U.r.up = true; if (U.r.lvl < 0) U.r.down = true;
        if (D.r.lvl < 0) D.r.down = true; if (D.r.lvl > 0) D.r.up = true;
    }
    for (const e of ED) {
        const L = e.r.lvl;
        if (L > 0 && e.r.up) up(e, L * CL);
        if (L < 0 && (e.r.down || e.r.rtun)) down(e, L * CL);
        if (e.bump) up(e, Math.max(1, L + 1) * CL);
    }
    // a smooth field through them: every point is drawn to its neighbours along the roads and to what it would like
    // to be (softly to the ground over about 150 m along a carriageway, 70 m elsewhere; firmly to a bridge's or
    // tunnel's level), and at every crossing the upper road is pushed up, or the lower one down, until CL lies between
    const mu = new Float32Array(ND.length), wsum = new Float32Array(ND.length), pinned = new Uint8Array(ND.length);
    for (let i = 0; i < ND.length; i++) {
        let trib = 0, main = false; for (const ei of adj[i]) { const e = ED[ei]; trib += Math.max(1, e.len) / 2; wsum[i] += 1 / Math.max(1, e.len); if (e.r.fw && !e.r.link) main = true; }
        const lam = main ? 150 : 70;
        want[i] = wpos[i] + wneg[i]; pinned[i] = want[i] !== 0 ? 1 : 0;
        mu[i] = trib / (lam * lam) * (pinned[i] ? 40 : 1);
        lift[i] = want[i];
    }
    const MINC = CL - 0.7;
    const LO = -3 * CL, HI = 6 * CL;
    const project = (final = 0) => {
        let bad = 0;
        for (const c of X) {
            const { U, D } = c;
            const lu = lift[U.a] + (lift[U.b] - lift[U.a]) * c.tU, ld = lift[D.a] + (lift[D.b] - lift[D.a]) * c.tD;
            const need = MINC - (lu - ld); if (need <= 0.02) continue;
            bad++;
            if ((c.dip || (D.r.tun && D.r.lvl < 0)) !== !!c.flip) { lift[D.a] = Math.max(LO, lift[D.a] - need); lift[D.b] = Math.max(LO, lift[D.b] - need); } else { lift[U.a] = Math.min(HI, lift[U.a] + need); lift[U.b] = Math.min(HI, lift[U.b] + need); }
            if (final === 4 || final === 8) c.flip = !c.flip;
        }
        return bad;
    };
    for (let it = 0; it < 400; it++) {
        for (let i = 0; i < ND.length; i++) {
            if (!adj[i].length) continue;
            let s2 = mu[i] * want[i];
            for (const ei of adj[i]) { const e = ED[ei]; s2 += lift[e.a === i ? e.b : e.a] / Math.max(1, e.len); }
            lift[i] = s2 / (wsum[i] + mu[i]);
        }
        project();
    }
    let bad = 0, worst = 99, steep = 0, steepest = 0;
    // no piece steeper than about 12 %: the two ends of a steeper one are brought towards each other
    for (let it = 0; it < 80; it++) {
        let n = 0;
        for (const e of ED) { const d = lift[e.a] - lift[e.b], m = 0.115 * Math.max(8, e.len); if (Math.abs(d) <= m) continue; const x = (Math.abs(d) - m) / 2 * Math.sign(d); lift[e.a] -= x; lift[e.b] += x; n++; }
        project(); if (!n) break;
    }
    for (let i = 0; i < ND.length; i++) if (Math.abs(lift[i]) < 0.2) lift[i] = 0;
    for (let k = 0; k < 12; k++) { bad = project(k); if (!bad) break; }
    for (const c of X) { const { U, D } = c; worst = Math.min(worst, lift[U.a] + (lift[U.b] - lift[U.a]) * c.tU - lift[D.a] - (lift[D.b] - lift[D.a]) * c.tD); }
    for (const e of ED) { const g = Math.abs(lift[e.a] - lift[e.b]) / Math.max(8, e.len); if (g > 0.12) steep++; steepest = Math.max(steepest, g); }
    if (process.env.LEVEL_AT) { const [qx, qz] = process.env.LEVEL_AT.split(',').map(Number); for (const c of X) { const { U, D } = c, px = ND[U.a].x + (ND[U.b].x - ND[U.a].x) * c.tU, pz = ND[U.a].z + (ND[U.b].z - ND[U.a].z) * c.tU; if (Math.hypot(px - qx, pz - qz) > 60) continue; console.log(`  X at ${px.toFixed(0)},${pz.toFixed(0)} U ${U.r.hw} "${U.r.name}" lvl ${U.r.lvl}${U.bump ? '+' : ''} len ${U.len.toFixed(0)} lift ${lift[U.a].toFixed(1)},${lift[U.b].toFixed(1)} | D ${D.r.hw} "${D.r.name}" lvl ${D.r.lvl} len ${D.len.toFixed(0)} lift ${lift[D.a].toFixed(1)},${lift[D.b].toFixed(1)}${c.dip ? ' dip' : ''}${c.flip ? ' flip' : ''} span U ${U.span} D ${D.span}`); } }
    if (process.env.LEVEL_DEBUG) for (const c of X) { const { U, D } = c; const lu = lift[U.a] + (lift[U.b] - lift[U.a]) * c.tU, ld = lift[D.a] + (lift[D.b] - lift[D.a]) * c.tD; if (lu - ld < CL - 0.7) console.log(`  U ${U.r.hw} "${U.r.name}" lvl ${U.r.lvl}${U.bump ? '+' : ''} len ${U.len.toFixed(0)} lift ${lift[U.a].toFixed(1)},${lift[U.b].toFixed(1)} want ${want[U.a].toFixed(1)},${want[U.b].toFixed(1)} | D ${D.r.hw} "${D.r.name}" lvl ${D.r.lvl}${D.bump ? '+' : ''} len ${D.len.toFixed(0)} lift ${lift[D.a].toFixed(1)},${lift[D.b].toFixed(1)} want ${want[D.a].toFixed(1)},${want[D.b].toFixed(1)}${c.dip ? ' dip' : ''}`); }
    // what is carried: decks, and whatever runs over or beside a cutting or a tunnel at a higher level
    const segDist = (e, f) => {
        const a = ND[e.a], b = ND[e.b], c = ND[f.a], d = ND[f.b];
        if (G.segIntersect([a.x, a.z], [b.x, b.z], [c.x, c.z], [d.x, d.z])) return 0;
        return Math.min(G.distToSeg(a.x, a.z, c.x, c.z, d.x, d.z).d, G.distToSeg(b.x, b.z, c.x, c.z, d.x, d.z).d, G.distToSeg(c.x, c.z, a.x, a.z, b.x, b.z).d, G.distToSeg(d.x, d.z, a.x, a.z, b.x, b.z).d);
    };
    for (const e of ED) e.span = !!e.over || Math.max(lift[e.a], lift[e.b]) > (e.r.fw ? 0.4 : 1.0);      // (a freeway's piece is carried from 0.4 m up: beside a street, the ground under it would be shared with the street's)
    for (const D of ED) {
        const lD = (lift[D.a] + lift[D.b]) / 2;
        if (Math.min(lift[D.a], lift[D.b]) > -1.5) continue;
        const a = ND[D.a], b = ND[D.b], seen = new Set();
        for (let i = Math.floor(Math.min(a.x, b.x) / GS) - 1; i <= Math.floor(Math.max(a.x, b.x) / GS) + 1; i++) for (let j = Math.floor(Math.min(a.z, b.z) / GS) - 1; j <= Math.floor(Math.max(a.z, b.z) / GS) + 1; j++) for (const id of grid.get(key(i, j)) || []) {
            if (seen.has(id)) continue; seen.add(id);
            const g = ED[id];
            if (g === D || g.span || g.a === D.a || g.a === D.b || g.b === D.a || g.b === D.b) continue;
            if ((lift[g.a] + lift[g.b]) / 2 - lD < (g.r.fw ? 0.6 : 3)) continue;      // (a ramp a little above the cutting beside it: carried too, or the cutting's side would take the ground from under it)
            if (segDist(g, D) < RW_HALF[D.cls] + 5 + RW_HALF[g.cls]) g.span = true;
        }
    }
    const km = (f) => (ED.filter(f).reduce((s2, e) => s2 + e.len, 0) / 1000).toFixed(1);
    log(`levels: ${X.length} crossings on two levels (${X.filter((c) => c.dip).length} a street's bridge over a freeway in a cutting, ${flat} same-level crossings left, ${touch} touches beside a junction left), least clearance ${worst.toFixed(1)} m${bad ? `, ${bad} NOT SOLVED` : ''}; ${steep} pieces steeper than 12 % (steepest ${(steepest * 100).toFixed(0)} %), highest ${Math.max(...lift).toFixed(1)} m, lowest ${Math.min(...lift).toFixed(1)} m`);
    log(`levels: freeway ${km((e) => e.r.fw && !e.r.link)} km of carriageway and ${km((e) => e.r.link)} km of ramp; carried ${km((e) => e.span)} km (freeway ${km((e) => e.span && e.r.fw)} km), in a cutting ${km((e) => !e.r.tun && Math.min(lift[e.a], lift[e.b]) < -1.5)} km, tunnel ${km((e) => e.r.tun)} km (${km((e) => e.r.rtun)} km under water); ${ND.filter((n) => n.cut).length} tunnel ends at the area's edge`);
}

// ------------------------------------------------------------------ buildings
const KIND = { yes: 0, house: 1, detached: 1, semidetached_house: 1, bungalow: 1, terrace: 1, residential: 2, apartments: 2, dormitory: 2, commercial: 3, retail: 3, supermarket: 3, kiosk: 3, office: 4, hotel: 5, industrial: 6, warehouse: 6, manufacture: 6, hangar: 6, shed: 6, service: 6, school: 7, university: 7, college: 7, hospital: 7, public: 7, government: 7, civic: 7, train_station: 7, transportation: 7, fire_station: 7, stadium: 7, garage: 8, garages: 8, parking: 8, church: 9, cathedral: 9, chapel: 9, synagogue: 9, mosque: 9, religious: 9 };
const num = (s) => { if (!s) return 0; const m = String(s).match(/[\d.]+/); if (!m) return 0; let v = parseFloat(m[0]); if (/ft|'/.test(s)) v *= 0.3048; return v; };
const boxes = [];      // { x, z, w, d, rot, h, kind, levels, name, first, est, b (building index) }
const blds = [];
{
    const parts = polys.filter((p) => p.tags['building:part'] && (p.tags.height || p.tags['building:levels']));
    const pgrid = new Map(); const GS = 100;
    for (const p of parts) { const c = G.centroid(p.outer[0]); p.c = c; const k = Math.floor(c[0] / GS) * 100000 + Math.floor(c[1] / GS); (pgrid.get(k) || pgrid.set(k, []).get(k)).push(p); }
    // road corridors, for cutting buildings back from the street
    const RG = 60, rgrid = new Map();
    // (round 22: a freeway's paved strip lies to the right of its line: up to 10.2 m from it on a carriageway)
    const HWB = (e) => (e.r.fw ? (e.cls === R.HIGHWAY ? 10.6 : 5.8) : RW_HALF[e.cls]);
    ED.forEach((e) => { const a = ND[e.a], b = ND[e.b], r = HWB(e) + 1; for (let i = Math.floor((Math.min(a.x, b.x) - r) / RG); i <= Math.floor((Math.max(a.x, b.x) + r) / RG); i++) for (let j = Math.floor((Math.min(a.z, b.z) - r) / RG); j <= Math.floor((Math.max(a.z, b.z) + r) / RG); j++) { const k = i * 100000 + j; (rgrid.get(k) || rgrid.set(k, []).get(k)).push(e); } });
    const cutBack = (poly) => {
        let c = G.centroid(poly);
        const near = new Set();
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
        for (let i = Math.floor(x0 / RG); i <= Math.floor(x1 / RG); i++) for (let j = Math.floor(z0 / RG); j <= Math.floor(z1 / RG); j++) for (const e of rgrid.get(i * 100000 + j) || []) near.add(e);
        for (const e of near) {
            const a = ND[e.a], b = ND[e.b], l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 1) continue;
            const ux = (b.x - a.x) / l, uz = (b.z - a.z) / l, nx = -uz, nz = ux;
            const hw = HWB(e) + 0.5;
            // only where the building is beside this stretch of road
            let t0 = Infinity, t1 = -Infinity; for (const p of poly) { const t = (p[0] - a.x) * ux + (p[1] - a.z) * uz; t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
            if (t1 < -2 || t0 > l + 2) continue;
            const side = (c[0] - a.x) * nx + (c[1] - a.z) * nz;
            const s = side >= 0 ? 1 : -1;
            // keep n.p >= hw on the building's side: clip by -s*n.p <= -(s*n.a + hw)
            const cc = -(s * (a.x * nx + a.z * nz) + hw);
            let minD = Infinity; for (const p of poly) minD = Math.min(minD, s * ((p[0] - a.x) * nx + (p[1] - a.z) * nz));
            if (minD >= hw) continue;
            if (Math.abs(side) < hw) return null;      // the building stands on the road: it goes
            poly = G.clipHalf(poly, -s * nx, -s * nz, cc);
            if (poly.length < 3) return null;
            c = G.centroid(poly);
        }
        return poly;
    };
    // storeys of a building the map gives no height for: by what it is, how big its footprint is and
    // how tall its district builds (`rise` of the district in the city's module, else from its kind)
    const RISE_OF = { towers: 'high', downtown: 'high', midtown: 'mid', deco: 'mid', blocks: 'low', old: 'low', civic: 'low', port: 'flat', industry: 'flat', foundry: 'flat', docks: 'flat', marina: 'house', villas: 'house', suburb: 'house' };
    const estimate = (d, area, kind, x, z, idx) => {
        const r = hash(idx, 77), dd = DKIND.get(DNAMES[d]);
        const rise = (dd && (dd.rise || RISE_OF[dd.kind])) || 'low';
        const lv = (a, b) => Math.round(a + (b - a) * r);
        if (kind === 8) return lv(4, 8);
        if (kind === 6) return area > 3000 ? 2 : 1;
        if (kind === 1) return area > 220 ? 2 : 1;
        switch (rise) {
            case 'high': if (area > 2500) return lv(18, 48); if (area > 1000) return lv(6, 22); if (area > 300) return lv(3, 8); return lv(2, 3);
            case 'mid': if (area > 2500) return lv(8, 18); if (area > 700) return lv(3, 6); return lv(2, 3);
            case 'flat': return area > 2000 ? 3 : 1;
            case 'house': if (area > 3000) return lv(3, 8); if (area > 900) return lv(2, 3); return area > 200 ? lv(1, 2) : 1;
            default: if (area > 3000) return lv(4, 10); if (area > 600) return lv(2, 4); return area > 180 ? lv(1, 2) : 1;
        }
    };
    let cut = 0, gone = 0, split = 0;
    const toBoxes = (poly, depth, out) => {
        const r = G.minRect(poly); if (!r) return;
        const area = Math.abs(G.ringArea(poly));
        if (depth < 2 && area > 250 && area / r.area < 0.72) {
            const ux = Math.cos(r.rot), uz = Math.sin(r.rot);
            const [ax, az] = r.w >= r.d ? [ux, uz] : [-uz, ux];
            const c = r.x * ax + r.z * az;
            const p1 = G.clipHalf(poly, ax, az, c), p2 = G.clipHalf(poly, -ax, -az, -c);
            if (p1.length >= 3 && p2.length >= 3) { split++; toBoxes(p1, depth + 1, out); toBoxes(p2, depth + 1, out); return; }
        }
        if (r.w < 2.5 || r.d < 2.5) return;
        out.push(r);
    };
    let bi = 0;
    // a landmark hook of the city's module may ask for its plot to be left empty, for the model the city
    // builds there itself: `clear: true` leaves out the building the hook stands in, `clear: <metres>` every
    // building whose middle is within that distance of the hook (no hook asks: nothing changes)
    const CLEAR = (CITYDEF.landmarks || []).filter((l) => l.clear).map((l) => ({ x: (l.lon - AREA.w) * KX, z: (AREA.n - l.lat) * KZ, r: l.clear === true ? 0 : +l.clear }));
    let cleared = 0;
    for (const p of polys) {
        const t = p.tags;
        if (!t.building || t.building === 'roof' || t.building === 'no' || t.building === 'construction' && false) continue;
        const ring = p.outer[0]; if (!ring || ring.length < 4) continue;
        const c0 = G.centroid(ring);
        if (CLEAR.length && CLEAR.some((q) => (q.r > 0 ? Math.hypot(c0[0] - q.x, c0[1] - q.z) < q.r : G.pointInRing(q.x, q.z, ring)))) { cleared++; continue; }
        if (!inArea(c0, -10) || cutAt(c0[0], c0[1]) || !landAt(c0[0], c0[1]) && p.area < 3000) continue;
        if (p.area < 14) continue;
        let poly = ring.slice(0, -1);
        if (G.ringArea(poly) < 0) poly.reverse();
        const before = Math.abs(G.ringArea(poly));
        poly = cutBack(poly);
        if (!poly) { gone++; continue; }
        const area = Math.abs(G.ringArea(poly));
        if (area < before * 0.98) cut++;
        // (the smallest footprint kept: 12 square metres, or the city's own `minBuilding`, for a city of very many back-yard sheds and garages)
        if (area < (CITYDEF.minBuilding || 12)) { gone++; continue; }
        let h = num(t.height), lv = parseInt(t['building:levels']) || 0, est = false;
        if (!h && !lv) {
            const k = Math.floor(c0[0] / GS) * 100000 + Math.floor(c0[1] / GS);
            for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of pgrid.get(k + a * 100000 + b) || []) if (G.pointInRing(q.c[0], q.c[1], ring)) h = Math.max(h, num(q.tags.height) || (parseInt(q.tags['building:levels']) || 0) * 3.4);
        }
        const kind = KIND[t.building] ?? (t.tourism === 'hotel' ? 5 : t.amenity === 'place_of_worship' ? 9 : 0);
        const d = distAt(c0[0], c0[1]);
        if (!h && !lv) { lv = estimate(d, area, kind, c0[0], c0[1], bi + 1); est = true; }
        if (!h) h = lv * (kind === 3 || kind === 4 || kind === 6 ? 4.2 : 3.4) + 1.2;
        if (!lv) lv = Math.max(1, Math.round(h / 3.5));
        h = Math.max(3, Math.min(h, 600));
        const out = []; toBoxes(poly, 0, out);
        if (!out.length) { gone++; continue; }
        const name = t.name && (kind === 5 || t.tourism || t.amenity || t.shop || t.office || p.area > 1500) ? t.name : '';
        const b = { ring, poly, first: boxes.length, n: out.length, kind, name, h, lv };
        blds.push(b);
        out.forEach((r, k) => boxes.push({ x: r.x, z: r.z, w: r.w, d: r.d, rot: r.rot, h, kind, levels: lv, name, first: k === 0, est, b: blds.length - 1 }));
        bi++;
    }
    log(`buildings: ${blds.length} (${boxes.length} boxes; ${split} footprints split, ${cut} cut back from a street, ${gone} on a street or too small)`);
    if (cleared) log(`buildings left out for the city's own landmarks: ${cleared}`);
}

// ------------------------------------------------------------------ places with names
const POI_KEYS = ['shop', 'amenity', 'tourism', 'leisure', 'office', 'craft', 'aeroway'];
const AMENITY_OK = new Set(['car_repair', 'restaurant', 'cafe', 'bar', 'pub', 'fast_food', 'bank', 'pharmacy', 'fuel', 'cinema', 'theatre', 'nightclub', 'ice_cream', 'marketplace', 'hospital', 'police', 'fire_station', 'library', 'arts_centre', 'events_venue', 'casino', 'car_rental', 'car_wash', 'clinic', 'dentist', 'doctors', 'post_office', 'townhall', 'courthouse', 'community_centre', 'place_of_worship', 'school', 'college', 'university', 'veterinary', 'biergarten', 'food_court', 'music_venue', 'stripclub', 'bureau_de_change', 'ferry_terminal']);
const pois = [];
{
    const bgrid = new Map(); const GS = 60;
    blds.forEach((b, i) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of b.ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } for (let a = Math.floor(x0 / GS); a <= Math.floor(x1 / GS); a++) for (let c = Math.floor(z0 / GS); c <= Math.floor(z1 / GS); c++) { const k = a * 100000 + c; (bgrid.get(k) || bgrid.set(k, []).get(k)).push(i); } });
    const bldAt = (x, z) => { for (const i of bgrid.get(Math.floor(x / GS) * 100000 + Math.floor(z / GS)) || []) if (G.pointInRing(x, z, blds[i].ring)) return i; return -1; };
    const add = (t, x, z) => {
        if (!t.name || !inArea([x, z], -5) || cutAt(x, z)) return;
        let key = POI_KEYS.find((k) => t[k]); if (!key) return;
        const val = t[key];
        if (key === 'amenity' && !AMENITY_OK.has(val)) return;
        if (key === 'aeroway' && !['heliport', 'aerodrome', 'terminal'].includes(val)) return;
        if (key === 'leisure' && !['fitness_centre', 'sports_centre', 'stadium', 'marina', 'water_park', 'bowling_alley', 'dance', 'amusement_arcade'].includes(val)) return;
        const kind = key === 'shop' ? 'shop:' + val : val;
        pois.push({ x, z, name: t.name, kind, chain: t.brand || '', b: bldAt(x, z) });
    };
    for (const n of S.nodes.values()) if (n.tags && n.tags.name) add(n.tags, (n.lon - AREA.w) * KX, (AREA.n - n.lat) * KZ);
    for (const p of polys) if (p.tags.name && POI_KEYS.some((k) => p.tags[k])) { const c = G.centroid(p.outer[0]); if (p.area < 60000) add(p.tags, c[0], c[1]); }
    // one name per spot
    const seen = new Set();
    for (let i = pois.length - 1; i >= 0; i--) { const k = pois[i].name + '|' + Math.round(pois[i].x / 10) + '|' + Math.round(pois[i].z / 10); if (seen.has(k)) pois.splice(i, 1); else seen.add(k); }
    log(`places with names: ${pois.length} (${pois.filter((p) => p.b >= 0).length} inside a building)`);
}
// ------------------------------------------------------------------ cranes, trees
const feats = [];
for (const n of S.nodes.values()) {
    if (!n.tags) continue;
    const x = (n.lon - AREA.w) * KX, z = (AREA.n - n.lat) * KZ;
    if (!inArea([x, z])) continue;
    if (n.tags.man_made === 'crane') feats.push({ t: 1, x, z });
    else if (n.tags.natural === 'tree' && landAt(x, z)) feats.push({ t: 2, x, z });
}
for (const w of S.ways.values()) if (w.tags.man_made === 'crane') { const { pts } = wayPts(w); if (pts.length) { const c = pts[Math.floor(pts.length / 2)]; if (inArea(c)) feats.push({ t: 1, x: c[0], z: c[1] }); } }
log(`cranes ${feats.filter((f) => f.t === 1).length}, trees ${feats.filter((f) => f.t === 2).length}`);

// ------------------------------------------------------------------ write
class Buf {
    constructor() { this.b = Buffer.alloc(1 << 20); this.n = 0; }
    need(k) { if (this.n + k > this.b.length) { const nb = Buffer.alloc(Math.max(this.b.length * 2, this.n + k)); this.b.copy(nb, 0, 0, this.n); this.b = nb; } }
    u8(v) { this.need(1); this.b.writeUInt8(v & 255, this.n); this.n += 1; }
    u16(v) { this.need(2); this.b.writeUInt16LE(Math.max(0, Math.min(65535, Math.round(v))), this.n); this.n += 2; }
    i16(v) { this.need(2); this.b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v))), this.n); this.n += 2; }
    u32(v) { this.need(4); this.b.writeUInt32LE(v >>> 0, this.n); this.n += 4; }
    f64(v) { this.need(8); this.b.writeDoubleLE(v, this.n); this.n += 8; }
    vu(v) { v = Math.max(0, Math.round(v)); while (v >= 128) { this.u8((v & 127) | 128); v = Math.floor(v / 128); } this.u8(v); }
    bytes(buf) { this.need(buf.length); buf.copy(this.b, this.n); this.n += buf.length; }
    out() { return this.b.subarray(0, this.n); }
}
const strs = [''], strIdx = new Map([['', 0]]);
const str = (s) => { s = (s || '').slice(0, 80); let k = strIdx.get(s); if (k === undefined) { k = strs.length; strs.push(s); strIdx.set(s, k); } return k; };
const Q = 4;      // positions in quarter metres
const sec = [];
const section = (tag, fill) => { const b = new Buf(); fill(b); sec.push([tag, b.out()]); };
section('LAND', (b) => { b.u16(RW); b.u16(RH); b.u8(CELL); let k = 0; while (k < lab.length) { const v = lab[k]; let n = 1; while (k + n < lab.length && lab[k + n] === v) n++; b.u8(v); b.vu(n); k += n; } });
section('DIST', (b) => { b.u8(DNAMES.length); for (const n of DNAMES) b.u16(str(n)); let k = 0; while (k < dist.length) { const v = dist[k]; let n = 1; while (k + n < dist.length && dist[k + n] === v) n++; b.u8(v); b.vu(n); k += n; } });
section('RNOD', (b) => { b.u32(ND.length); for (const n of ND) { b.u16(n.x * Q); b.u16(n.z * Q); b.u8((n.signal ? 1 : 0) | (n.cut ? 2 : 0) | (n.fwEnd ? 4 : 0)); } });
section('REDG', (b) => {
    b.u32(ED.length);
    for (const e of ED) {
        // (each road leaves its first node to the east or the south, as the game's lattice
        // streets do: arm 1 or 2 there, 3 or 0 at the other end; one way: 1 from the first
        // node to the second, 2 the other way)
        let a = e.a, b2 = e.b, arm = e.armA ?? 2, ow = e.oneway ? 1 : 0;
        if (arm === 0 || arm === 3) { a = e.b; b2 = e.a; arm = (arm + 2) % 4; ow = ow ? 2 : 0; }
        b.vu(a); b.vu(b2); b.u8(e.cls); b.u8(Math.min(15, e.r.lanes || 0));
        b.u8(ow | ((e.r.bridge ? 1 : 0) << 2) | ((e.r.causeway ? 1 : 0) << 3) | ((arm === 1 ? 1 : 0) << 4) | ((e.r.tunnel ? 1 : 0) << 5) | ((e.r.fw ? 1 : 0) << 6) | ((e.span ? 1 : 0) << 7));
        b.u16(str(e.r.name));
    }
});
// (round 22) the lift of the road points that have one: the point's number (the step from the last one) and decimetres
if (GRADE) section('RLFT', (b) => { const ids = []; for (let i = 0; i < ND.length; i++) if (Math.abs(lift[i]) >= 0.05) ids.push(i); b.u32(ids.length); let prev = 0; for (const i of ids) { b.vu(i - prev); prev = i; b.i16(lift[i] * 10); } });
section('BLDG', (b) => {
    b.u32(boxes.length);
    for (const o of boxes) {
        b.u16(o.x * Q); b.u16(o.z * Q); b.u16(o.w * 10); b.u16(o.d * 10); b.i16(o.rot * 10000); b.u16(o.h * 10);
        b.u8(o.kind | (o.first ? 16 : 0) | (o.est ? 32 : 0)); b.u8(Math.min(255, o.levels)); b.u16(o.first ? str(o.name) : 0);
    }
});
section('POIS', (b) => {
    b.u32(pois.length);
    for (const p of pois) { b.u16(p.x * Q); b.u16(p.z * Q); b.u16(str(p.name)); b.u16(str(p.kind)); b.u16(str(p.chain)); b.u32(p.b >= 0 ? blds[p.b].first : 0xffffffff); }
});
section('FEAT', (b) => { b.u32(feats.length); for (const f of feats) { b.u8(f.t); b.u16(f.x * Q); b.u16(f.z * Q); } });
// ------------------------------------------------------------------ real ground heights (optional)
// From the height tiles of `fetch.mjs --dem` (cache/<id>/dem/12_<x>_<y>.png, AWS Terrain Tiles, terrarium:
// height = R * 256 + G + B / 256 - 32768 metres): a raster of 32 m over the area, in decimetres above the
// sea, smoothed once (the tiles are about 30 m a pixel and carry roofs and noise in a city). Left out when
// the land is flat (under 6 m everywhere) or the city says `heights: false`.
{
    const dir = path.join(HERE, 'cache', CITY_ID, 'dem');
    const files = fs.existsSync(dir) && CITYDEF.heights !== false ? fs.readdirSync(dir).filter((f) => /^12_\d+_\d+\.png$/.test(f)) : [];
    if (files.length) {
        const png = (buf) => {
            let p = 8, w = 0, h = 0, ct = 0; const idat = [];
            while (p < buf.length) { const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len); if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || (ct !== 2 && ct !== 6) || d[12]) throw new Error('height tile: not 8-bit RGB'); } else if (type === 'IDAT') idat.push(d); p += 12 + len; }
            const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), line = w * bpp, out = Buffer.alloc(line * h);
            for (let y = 0; y < h; y++) {
                const f = raw[y * (line + 1)], o = y * line, i = y * (line + 1) + 1;
                for (let x = 0; x < line; x++) {
                    const a = x >= bpp ? out[o + x - bpp] : 0, b = y ? out[o - line + x] : 0, c = x >= bpp && y ? out[o - line + x - bpp] : 0;
                    let v = raw[i + x];
                    if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
                    out[o + x] = v & 255;
                }
            }
            return { w, h, bpp, d: out };
        };
        const tiles = new Map();
        for (const f of files) { const [, x, y] = f.match(/^12_(\d+)_(\d+)/); tiles.set(`${x},${y}`, png(fs.readFileSync(path.join(dir, f)))); }
        const N = 2 ** 12;
        const elev = (lat, lon) => {
            const fx = (lon + 180) / 360 * N, r = lat * Math.PI / 180, fy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N;
            const t = tiles.get(`${Math.floor(fx)},${Math.floor(fy)}`); if (!t) return 0;
            const px = Math.min(t.w - 1, Math.floor((fx - Math.floor(fx)) * t.w)), py = Math.min(t.h - 1, Math.floor((fy - Math.floor(fy)) * t.h)), o = (py * t.w + px) * t.bpp;
            return t.d[o] * 256 + t.d[o + 1] + t.d[o + 2] / 256 - 32768;
        };
        const HC = 32, HW = Math.ceil(W / HC) + 1, HH = Math.ceil(H / HC) + 1;
        let g = new Float32Array(HW * HH);
        for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) g[j * HW + i] = Math.max(0, elev(AREA.n - j * HC / KZ, AREA.w + i * HC / KX));
        for (let pass = 0; pass < 2; pass++) { const o = new Float32Array(g.length); for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) { let s2 = 0, n2 = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= HW || y >= HH) continue; s2 += g[y * HW + x]; n2++; } o[j * HW + i] = s2 / n2; } g = o; }
        // (a city far above the sea, `heights: { base: 'min' }` or a number of metres in its module: the heights are taken
        // above that base, so the area's lowest ground is the game's ground level)
        { const hb = CITYDEF.heights && CITYDEF.heights.base; if (hb !== undefined) { let lo = Infinity; for (const v of g) lo = Math.min(lo, v); const base = hb === 'min' ? lo : +hb || 0; for (let k = 0; k < g.length; k++) g[k] = Math.max(0, g[k] - base); log(`heights: base ${base.toFixed(0)} m above the sea taken off`); } }
        // (optional, the city's `heights: 'above-water'`; default: heights above the sea, as before) An inland city's
        // rivers and lakes are not at sea level, but the game's water is one level: with heights above the sea a lake
        // 130 m up would lie at the bottom of a 130 m pit. So the heights become heights above the local water: a
        // smooth surface is laid through the levels of all the water of the map (each water cell keeps the height
        // the tiles give it; between them the surface is the harmonic one, by relaxation) and taken off the ground.
        // Land below that surface (the plain between two lakes) is flat; the hills keep their real rise above it.
        if (CITYDEF.heights === 'above-water') {
            const fixed = new Uint8Array(HW * HH), D = new Float32Array(HW * HH), q = new Int32Array(HW * HH); let qh = 0, qt = 0, lo = 1e9;
            for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) {
                let wet = 0, n = 0;
                for (let b = -2; b <= 1; b++) for (let a = -2; a <= 1; a++) { const ci = Math.floor(i * HC / CELL) + a, cj = Math.floor(j * HC / CELL) + b; if (ci < 0 || cj < 0 || ci >= RW || cj >= RH) continue; n++; if (!isLandC(lab[cj * RW + ci])) wet++; }
                const k = j * HW + i; lo = Math.min(lo, g[k]);
                if (n && wet * 2 >= n) { fixed[k] = 1; D[k] = g[k]; q[qt++] = k; }
            }
            if (!qt) D.fill(lo);
            else {
                // a first guess: the level of the nearest water; then the relaxation
                const seen = fixed.slice();
                while (qh < qt) { const k = q[qh++], i = k % HW; for (const d of [-1, 1, -HW, HW]) { if ((d === -1 && i === 0) || (d === 1 && i === HW - 1)) continue; const nb = k + d; if (nb < 0 || nb >= D.length || seen[nb]) continue; seen[nb] = 1; D[nb] = D[k]; q[qt++] = nb; } }
                for (let it = 0; it < 1500; it++) for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) {
                    const k = j * HW + i; if (fixed[k]) continue;
                    const v = (D[i > 0 ? k - 1 : k + 1] + D[i < HW - 1 ? k + 1 : k - 1] + D[j > 0 ? k - HW : k + HW] + D[j < HH - 1 ? k + HW : k - HW]) / 4;
                    D[k] += 1.9 * (v - D[k]);
                }
            }
            let dmin = 1e9, dmax = -1e9; for (const v of D) { dmin = Math.min(dmin, v); dmax = Math.max(dmax, v); }
            for (let k = 0; k < g.length; k++) { const d = g[k] - D[k]; g[k] = fixed[k] ? 0 : 0.5 * (d + Math.sqrt(d * d + 9)); }
            log(`heights above the local water: ${qh ? 'water levels' : 'no water; the lowest ground'} ${dmin.toFixed(0)} to ${dmax.toFixed(0)} m above the sea`);
        }
        let top = 0; for (const v of g) top = Math.max(top, v);
        if (top >= 6) {
            section('HGHT', (b) => { b.u16(HW); b.u16(HH); b.u16(HC); let prev = 0; for (let k = 0; k < g.length; k++) { const v = Math.round(g[k] * 10), d = v - prev; prev = v; b.vu(d < 0 ? -d * 2 - 1 : d * 2); } });
            log(`heights: ${files.length} tiles, raster ${HW} x ${HH} of ${HC} m, highest ground ${top.toFixed(0)} m`);
        } else log(`heights: the land is flat (highest ${top.toFixed(1)} m): left out`);
    } else log('heights: none (run fetch.mjs --dem for real ground heights)');
}
const head = new Buf();
head.u32(0x4d425353); head.u32(2);           // 'SSBM', version (2: a city of the registry; the layout is version 1's)
head.f64(AREA.w); head.f64(AREA.n); head.f64(KX); head.f64(KZ); head.f64(W); head.f64(H);
{
    const sb = new Buf(); sb.u32(strs.length); for (const s of strs) { const u = Buffer.from(s, 'utf8'); sb.u16(u.length); sb.bytes(u); }
    sec.unshift(['STRS', sb.out()]);
}
head.u32(sec.length);
for (const [tag, data] of sec) { head.bytes(Buffer.from(tag)); head.u32(data.length); head.bytes(data); }
const raw = head.out();
const gz = zlib.gzipSync(raw, { level: 9 });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, gz);
log(`wrote ${path.relative(process.cwd(), OUT)}: ${(gz.length / 1048576).toFixed(2)} MB (${(raw.length / 1048576).toFixed(2)} MB unpacked); ${sec.map(([t, d]) => `${t} ${(d.length / 1024).toFixed(0)} KB`).join(', ')}`);

// ------------------------------------------------------------------ a picture, to look at
const png = arg('png');
if (png) {
    const sc = 2, PW = Math.ceil(W / sc), PH = Math.ceil(H / sc);
    const img = Buffer.alloc(PW * PH * 3);
    const COL = { 0: [40, 90, 140], 1: [214, 208, 196], 2: [120, 180, 100], 3: [240, 220, 160], 4: [170, 170, 175], 5: [60, 120, 170], 6: [70, 130, 70], 7: [190, 190, 190], 8: [140, 200, 110], 9: [150, 170, 130], 10: [110, 170, 90] };
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const c = COL[lab[Math.min(RH - 1, Math.floor(y * sc / CELL)) * RW + Math.min(RW - 1, Math.floor(x * sc / CELL))]]; const o = (y * PW + x) * 3; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; }
    const put = (x, z, c) => { const px = Math.round(x / sc), py = Math.round(z / sc); if (px < 0 || py < 0 || px >= PW || py >= PH) return; const o = (py * PW + px) * 3; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; };
    for (const o of boxes) {
        const ux = Math.cos(o.rot), uz = Math.sin(o.rot);
        const c = o.h > 60 ? [40, 40, 60] : o.h > 20 ? [90, 90, 110] : [150, 130, 120];
        for (let a = -o.w / 2; a <= o.w / 2; a += 1.5) for (let d = -o.d / 2; d <= o.d / 2; d += 1.5) put(o.x + ux * a - uz * d, o.z + uz * a + ux * d, c);
    }
    const RC = { 0: [230, 60, 40], 1: [250, 200, 40], 2: [255, 255, 255], 3: [140, 60, 200], 4: [200, 30, 200], 6: [255, 255, 255] };
    // (round 22: carried pieces drawn last and edged in black, cuttings dark, tunnels cyan)
    const col = (e) => (e.r.tun ? [0, 220, 230] : Math.min(lift[e.a], lift[e.b]) < -1.5 ? [70, 20, 90] : RC[e.cls]);
    for (const pass of [0, 1]) for (const e of ED) { if (!!e.span !== !!pass) continue; const a = ND[e.a], b = ND[e.b]; const n = Math.ceil(e.len / 1), ux = (b.z - a.z) / (e.len || 1), uz = -(b.x - a.x) / (e.len || 1); for (let s = 0; s <= n; s++) { const x = a.x + (b.x - a.x) * s / n, z = a.z + (b.z - a.z) * s / n; if (pass) { put(x + ux * 2, z + uz * 2, [0, 0, 0]); put(x - ux * 2, z - uz * 2, [0, 0, 0]); } put(x, z, col(e)); } }
    for (const n of ND) if (n.signal && n.edges.length >= 3) for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) put(n.x + a, n.z + c, [0, 220, 0]);
    // png encode
    const rows = Buffer.alloc((PW * 3 + 1) * PH);
    for (let y = 0; y < PH; y++) { rows[y * (PW * 3 + 1)] = 0; img.copy(rows, y * (PW * 3 + 1) + 1, y * PW * 3, (y + 1) * PW * 3); }
    const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
    const crc = (b) => { let c = -1; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
    const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
    const ih = Buffer.alloc(13); ih.writeUInt32BE(PW, 0); ih.writeUInt32BE(PH, 4); ih[8] = 8; ih[9] = 2;
    fs.writeFileSync(png, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
    log(`picture ${png} (${PW} x ${PH})`);
}
