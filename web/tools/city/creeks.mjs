// (round 23) A city's creeks and rivers as water: the map's own named waterways (waterway=stream, river, canal) from
// the OpenStreetMap tiles of the city's area (web/tools/city/cache/<id>/) and of any more boxes fetched beside it
// (--extra <name>[,<name>]: cache/<id>/<name>/, e.g. a river just beyond the area), into a small plain-data module,
// web/src/data/cities/creeks/<id>.js, that world/cities/creeks.js lays into the world.
//
//   node web/tools/city/creeks.mjs --city atlanta [--extra river] [--min 600]
//
// Kept: every way with a name whose waterway is a stream, river or canal, joined by name into lines (end to end), each
// line simplified to 4 m; the pieces the map has under a road or a building (tunnel=culvert, or tunnel=yes) are marked,
// so the water goes under there; a line shorter than --min metres in all is left out. Points are degrees x 1e5 from the
// area's north-west corner (lon east, lat south), whole numbers. Map data (c) OpenStreetMap contributors, ODbL.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStore } from './osm.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const id = arg('city', ''); if (!id) { console.error('usage: node web/tools/city/creeks.mjs --city <id>'); process.exit(1); }
const city = (await import(`../../src/data/cities/${id}.js`)).default;
const A = city.area;
const MIN = +arg('min', 600);
const dirs = [path.join(HERE, 'cache', id), ...String(arg('extra', '')).split(',').filter(Boolean).map((n) => path.join(HERE, 'cache', id, n))];
const LATM = ((A.n + A.s) / 2) * Math.PI / 180;
const KX = 111412.84 * Math.cos(LATM) - 93.5 * Math.cos(3 * LATM), KZ = 111132.92 - 559.82 * Math.cos(2 * LATM) + 1.175 * Math.cos(4 * LATM);
const ways = [];
const seen = new Set();
for (const d of dirs) {
    if (!fs.existsSync(d)) { console.error('no cache', d); process.exit(2); }
    const S = loadStore(d);
    for (const w of S.ways.values()) {
        const t = w.tags; if (seen.has(w.id)) continue;
        if (!['stream', 'river', 'canal'].includes(t.waterway) || !t.name) continue;
        const pts = w.nds.map((r) => S.nodes.get(r)).filter(Boolean);
        if (pts.length < 2) continue;
        seen.add(w.id);
        ways.push({ name: t.name, kind: t.waterway, under: t.tunnel === 'culvert' || t.tunnel === 'yes' || t.covered === 'yes', width: parseFloat(t.width) || 0, ids: [w.nds[0], w.nds[w.nds.length - 1]], pts: pts.map((n) => [n.lon, n.lat]) });
    }
}
// join the pieces of one name end to end into lines; each point keeps whether the piece it belongs to runs under something
const byName = new Map();
for (const w of ways) { if (!byName.has(w.name)) byName.set(w.name, []); byName.get(w.name).push(w); }
const M = (p) => [(p[0] - A.w) * KX, (A.n - p[1]) * KZ];
const simplifyKeep = (P, tol) => {
    // Douglas-Peucker, keeping every point where `under` changes
    const n = P.length; if (n <= 2) return P;
    const mark = new Uint8Array(n); mark[0] = mark[n - 1] = 1;
    for (let i = 1; i < n; i++) if (P[i].u !== P[i - 1].u) { mark[i] = 1; mark[i - 1] = 1; }
    const anchors = []; for (let i = 0; i < n; i++) if (mark[i]) anchors.push(i);
    const d = (p, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz; let t = l2 ? ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
    const rec = (a, b) => { let md = 0, mi = -1; for (let i = a + 1; i < b; i++) { const q = d(P[i], P[a], P[b]); if (q > md) { md = q; mi = i; } } if (md > tol) { mark[mi] = 1; rec(a, mi); rec(mi, b); } };
    for (let k = 0; k + 1 < anchors.length; k++) rec(anchors[k], anchors[k + 1]);
    return P.filter((_, i) => mark[i]);
};
const lines = [];
for (const [name, list] of byName) {
    const open = list.map((w) => ({ ids: w.ids.slice(), pts: w.pts.map((p) => ({ p, u: w.under })), kind: w.kind, width: w.width }));
    while (open.length) {
        const cur = open.pop();
        let grew = true;
        while (grew) {
            grew = false;
            for (let k = 0; k < open.length; k++) {
                const o = open[k];
                if (o.ids[0] === cur.ids[1]) { cur.pts.push(...o.pts.slice(1)); cur.ids[1] = o.ids[1]; }
                else if (o.ids[1] === cur.ids[0]) { cur.pts.unshift(...o.pts.slice(0, -1)); cur.ids[0] = o.ids[0]; }
                else if (o.ids[1] === cur.ids[1]) { cur.pts.push(...o.pts.slice(0, -1).reverse()); cur.ids[1] = o.ids[0]; }
                else if (o.ids[0] === cur.ids[0]) { cur.pts.unshift(...o.pts.slice(1).reverse()); cur.ids[0] = o.ids[1]; }
                else continue;
                if (o.kind === 'river') cur.kind = 'river';
                cur.width = Math.max(cur.width, o.width);
                open.splice(k, 1); grew = true; break;
            }
        }
        const P = cur.pts.map((q) => { const m = M(q.p); return { x: m[0], z: m[1], u: q.u, p: q.p }; });
        let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
        if (len < MIN && cur.kind !== 'river') continue;
        const S = simplifyKeep(P, 4);
        lines.push({ name, kind: cur.kind, w: cur.width || (cur.kind === 'river' ? 70 : /creek/i.test(name) && len > 4000 ? 9 : 5), len: Math.round(len), p: S.map((q) => [Math.round((q.p[0] - A.w) * 1e5), Math.round((A.n - q.p[1]) * 1e5), q.u ? 1 : 0]) });
    }
}
lines.sort((a, b) => b.len - a.len);
const out = path.join(HERE, '..', '..', 'src', 'data', 'cities', 'creeks', `${id}.js`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `// (round 23) The creeks and rivers of ${id}, from OpenStreetMap (web/tools/city/creeks.mjs writes this file: do not edit it by hand).
// Each line: its name, kind (stream, river, canal), width in metres, length, and points [lon, lat, under] as degrees x 1e5 east and
// south of the area's north-west corner (under: 1 where the map has the water in a culvert under a road or a building).
// Map data (c) OpenStreetMap contributors, ODbL. Plain data, no imports (node.js reads it too).
export default [
${lines.map((l) => `    ${JSON.stringify(l)},`).join('\n')}
];
`);
const sum = new Map(); for (const l of lines) sum.set(l.name, (sum.get(l.name) || 0) + l.len);
console.log(`${id}: ${lines.length} lines, ${[...sum].map(([n, l]) => `${n} ${(l / 1000).toFixed(1)} km`).slice(0, 30).join(', ')}; ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
for (const l of lines.filter((q) => q.kind === 'river')) { const xs = l.p.map((p) => p[0] / 1e5 * KX), zs = l.p.map((p) => p[1] / 1e5 * KZ); console.log(`  river ${l.name}: x ${Math.round(Math.min(...xs))}..${Math.round(Math.max(...xs))} m from the area's west edge, z ${Math.round(Math.min(...zs))}..${Math.round(Math.max(...zs))} m from its north edge`); }
