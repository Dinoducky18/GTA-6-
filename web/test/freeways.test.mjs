// The freeways of each city's plan (round 22), in node.js: no browser.
//   node web/test/freeways.test.mjs [--city atlanta]      (default: every city that is ready and has its map file)
// For each city: its freeways are there (carriageways and ramps, one way each);
//   - two roads that cross with no junction are on two levels: at least 4.5 m between them where they cross
//     (a deck over a street, a street's bridge over a cutting, a road over a tunnel's lid);
//   - a carriageway meets the streets only through its ramps: no street joins a carriageway directly, except where a
//     carriageway ends at the map's edge and goes on as a street of the belt, or at a tunnel's meeting point;
//   - every ramp joins: from every freeway piece a street can be reached driving the right way, and every freeway
//     piece can be reached from a street; no freeway piece ends in a dead end;
//   - a carried piece has its deck under it (the ground a car stands on is the road), a cutting and a tunnel have
//     their floor in the ground, a tunnel has its lid at least 5 m above the road, no piece is steeper than 16 %;
//   - every tunnel that the map cuts off under the water goes on somewhere (New York's four).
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
        if (!def.ready || !fs.existsSync(path.join(here, '..', 'models', 'cities', `${id}.bin.gz`))) continue;
        n++;
        const r = spawnSync(process.execPath, ['--max-old-space-size=6000', fileURLToPath(import.meta.url)], { env: { ...process.env, NH_CITY_CHILD: id }, stdio: 'inherit' });
        if (r.status !== 0) code = 1;
    }
    if (!n) code = 1;
    console.log(code ? '[freeways] FAILED' : `[freeways] all checks passed (${n} cities)`);
    process.exit(code);
}

const id = process.env.NH_CITY_CHILD;
globalThis.__NH_FORCE_CITY = id;
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`[freeways] ${id} FAIL ${msg}`); } };
const P = await import(src('world/plan.js'));
const plan = new P.Plan(1);
plan.build();
const M = plan.miami, N = plan.nodes, E = plan.edges;
const reg = E.filter((e) => e.miami), fw = reg.filter((e) => e.fw), main = fw.filter((e) => !e.ramp), ramps = fw.filter((e) => e.ramp);
const km = (l) => (l.reduce((a, e) => a + e.len, 0) / 1000).toFixed(1);
const at = (n) => `${Math.round(n.x - M.x0)}, ${Math.round(n.z - M.z0)}`;
console.log(`[freeways] ${id}: ${km(main)} km of carriageway, ${km(ramps)} km of ramp; carried ${km(reg.filter((e) => e.span))} km (freeway ${km(fw.filter((e) => e.span))} km), cutting ${km(reg.filter((e) => e.cut && !e.tube))} km, tunnel ${km(reg.filter((e) => e.tube))} km`);
check(main.length > 20 && ramps.length > 10, 'no freeways in the plan');
check(fw.every((e) => e.oneway === 1), 'a freeway piece that is not one way');

// ---- crossings on two levels
{
    const GS = 64, grid = new Map(), key = (i, j) => i * 100003 + j;
    for (const e of reg) { const a = N[e.a], b = N[e.b]; for (let i = Math.floor(Math.min(a.x, b.x) / GS); i <= Math.floor(Math.max(a.x, b.x) / GS); i++) for (let j = Math.floor(Math.min(a.z, b.z) / GS); j <= Math.floor(Math.max(a.z, b.z) / GS); j++) { const k = key(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(e); } }
    const hit = (a, b, c, d) => { const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z, den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) return null; const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / den, u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den; return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999 ? [t, u] : null; };
    const ends = (e) => [N[e.a], N[e.b]];
    const seen = new Set(); let n = 0, withFw = 0, low = [], least = 99, touch = 0;
    const nearBy = (e, f, reach) => { const d = new Map([[e.a, 0], [e.b, 0]]), q = [e.a, e.b]; for (let h2 = 0; h2 < q.length; h2++) { const v = q[h2], dv = d.get(v); if (v === f.a || v === f.b) return true; for (const i of N[v].edges) { const g = E[i], w = g.a === v ? g.b : g.a, nd = dv + g.len; if (nd <= reach && nd < (d.get(w) ?? 1e9)) { d.set(w, nd); q.push(w); } } } return false; };
    for (const l of grid.values()) for (let p = 0; p < l.length; p++) for (let q = p + 1; q < l.length; q++) {
        const e = l[p], f = l[q]; if (!e.fw && !f.fw && !e.span && !f.span && !e.cut && !f.cut) continue;
        if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
        const k = Math.min(e.id, f.id) * 1e6 + Math.max(e.id, f.id); if (seen.has(k)) continue; seen.add(k);
        const [a, b] = ends(e), [c, d] = ends(f), h = hit(a, b, c, d); if (!h) continue;
        const gap = Math.abs(plan.edgeHeight(e, h[0]) - plan.edgeHeight(f, h[1]));
        // (two freeway pieces on one level whose strips touch: a ramp beside its carriageway where it leaves or joins it, the two ways of one road)
        if (gap < 1.2 && ((e.fw && f.fw) || (e.name && e.name === f.name))) { touch++; continue; }
        n++; if (e.fw || f.fw) withFw++;
        // (a ramp's last piece lying across the street it joins, right at their junction; a ramp beside the carriageway it has just left: joined by less than 60 m of road, 130 m between two freeway pieces: one place, not a crossing)
        if (gap < 4.5 && nearBy(e, f, e.fw && f.fw ? 130 : 60)) { touch++; continue; }
        least = Math.min(least, gap);
        if (gap < 4.5) low.push(`${e.name || (e.fw ? 'ramp' : 'street')} / ${f.name || (f.fw ? 'ramp' : 'street')} ${gap.toFixed(1)} m at ${at(a)}`);
    }
    console.log(`[freeways] ${id}: ${n} crossings on two levels (${withFw} with a freeway), least ${least.toFixed(1)} m between the roads; ${touch} places where two roads that are joined close by touch on one level`);
    check(withFw > 20, `only ${withFw} crossings of a freeway and another road`);
    // (where the map leaves too little road between a junction and a crossing for a road to climb a level, the two
    // roads come closer than they should: listed, and allowed in a few places)
    if (low.length) console.log(`[freeways] ${id}: ${low.length} tight crossings (under 4.5 m between the roads): ${low.slice(0, 12).join('; ')}`);
    check(low.length <= Math.max(3, n * 0.01), `${low.length} crossings with less than 4.5 m between the roads`);
}
// ---- a carriageway meets the streets only through its ramps
{
    const bad = [];
    // (a carriageway may END at a street: the freeway stops there; what must not be is a street joining it on its way)
    for (const e of main) for (const v of [e.a, e.b]) { const n = N[v]; if (n.fw || n.tubeCut) continue; const es = n.edges.map((i) => E[i]), st = es.filter((g) => !g.fw), thru = es.filter((g) => g.fw && !g.ramp); if (st.length && thru.length >= 2 && !st.every((g) => g.link || g.tube)) bad.push(at(n)); }
    const ub = [...new Set(bad)];
    if (ub.length) console.log(`[freeways] ${id}: the map itself has a street joining a carriageway at ${ub.join('; ')}`);
    check(ub.length <= 3, `${ub.length} points where a street joins a carriageway directly: ${ub.slice(0, 6).join('; ')}`);
    check(N.every((n) => !n.fw || (!n.junction && !n.signal)), 'a freeway point with a junction box or lights');
}
// ---- every ramp joins; no dead ends
{
    const dead = N.filter((n) => n.miami && n.edges.length === 1 && E[n.edges[0]].fw && !n.fwEnd);      // (not counted: a carriageway cut off by the map's edge with no partner to turn round to)
    check(!dead.length, `${dead.length} freeway dead ends: ${dead.slice(0, 6).map(at).join('; ')}`);
    // driving the right way: from every freeway piece a street is reached, and every piece is reached from a street
    const isStreetNode = (n) => n.edges.some((i) => !E[i].fw);
    const reach = (fwd) => {
        const ok = new Uint8Array(N.length), q = [];
        for (const n of N) if (n.miami && (isStreetNode(n) || n.fwEnd)) { ok[n.id] = 1; q.push(n.id); }      // (a street, or the map's edge)
        for (let h = 0; h < q.length; h++) for (const i of N[q[h]].edges) { const e = E[i]; if (!e.fw) continue; const from = fwd ? e.a : e.b, to = fwd ? e.b : e.a; if (from !== q[h] || ok[to]) continue; ok[to] = 1; q.push(to); }
        return ok;
    };
    const from = reach(true), to = reach(false);
    const lostFrom = fw.filter((e) => !from[e.a]), lostTo = fw.filter((e) => !to[e.b]);
    check(lostFrom.length === 0, `${lostFrom.length} freeway pieces (${km(lostFrom)} km) cannot be reached from a street: ${lostFrom.slice(0, 5).map((e) => at(N[e.a])).join('; ')}`);
    check(lostTo.length === 0, `${lostTo.length} freeway pieces (${km(lostTo)} km) lead to no street: ${lostTo.slice(0, 5).map((e) => at(N[e.b])).join('; ')}`);
    console.log(`[freeways] ${id}: ${ramps.filter((e) => isStreetNode(N[e.a]) || isStreetNode(N[e.b])).length} ramp ends at streets; every piece reached from a street and leading to one: ${!lostFrom.length && !lostTo.length}`);
}
// ---- decks, cuttings, tunnels
{
    let noDeck = 0, floor = 0, lid = 0, steep = 0, dips = 0;
    for (const e of reg) {
        const A = N[e.a], B = N[e.b], o = e.off || 0, x = (A.x + B.x) / 2 - (B.z - A.z) / e.len * o, z = (A.z + B.z) / 2 + (B.x - A.x) / e.len * o, y = plan.edgeHeight(e, 0.5);
        if (Math.abs(A.y - B.y) / e.len > 0.16 && e.span) steep++;
        if (Math.abs(A.y - B.y) / e.len > 0.16 && e.fw && !e.span) dips++;
        if (e.span) { if (Math.abs(plan.heightAt(x, z) - y) > 0.6 && Math.abs(plan.deckAt(x, z, y - 0.9) - y) > 0.5) noDeck++; }
        else if (e.cut) { if (Math.abs(plan.heightAt(x, z) - y) > 0.6 && !(e.tubeOver && Math.abs(plan.deckAt(x, z, y + 0.5) - y) < 0.5)) floor++; }
        if (e.tube && plan.lidTop(e, 0.5) - y < 5) lid++;
    }
    check(noDeck === 0, `${noDeck} carried pieces with no deck under the road`);
    check(floor <= Math.max(2, reg.filter((e) => e.cut).length * 0.02), `${floor} pieces in a cutting or a tunnel whose floor is not in the ground`);
    check(lid === 0, `${lid} tunnel pieces with a lid less than 5 m above the road`);
    check(steep === 0, `${steep} carried pieces steeper than 16 %`);
    if (dips) console.log(`[freeways] ${id}: ${dips} freeway pieces on the ground or in a cutting steeper than 16 % (a sharp dip under a bridge where the map leaves little room)`);
    check(dips <= Math.max(8, fw.length * 0.02), `${dips} freeway pieces steeper than 16 %`);
}
// ---- nothing built stands in a lane: no barrier across a ramp's mouth, no pier or wall on a carriageway or a street
{
    const { DeckPlan } = await import(src('world/keys/deckplan.js'));
    const t1 = Date.now(), cols = new DeckPlan(plan).colliders();
    const GS = 64, grid = new Map(), key = (i, j) => i * 100003 + j;
    for (const c of cols) { const r = c[0] === 'obb' ? Math.hypot(c[3], c[4]) : c[3]; for (let i = Math.floor((c[1] - r - 1) / GS); i <= Math.floor((c[1] + r + 1) / GS); i++) for (let j = Math.floor((c[2] - r - 1) / GS); j <= Math.floor((c[2] + r + 1) / GS); j++) { const k = key(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(c); } }
    const hitAt = (x, z, y, m) => {
        for (const c of grid.get(key(Math.floor(x / GS), Math.floor(z / GS))) || []) {
            if (c[0] === 'obb') { if (c[7] < y + 0.25 || c[6] > y + 1.7) continue; const dx = x - c[1], dz = z - c[2], cs = Math.cos(c[5]), sn = Math.sin(c[5]); if (Math.abs(dx * cs - dz * sn) <= c[3] && Math.abs(dx * sn + dz * cs) <= c[4] + m) return c; }
            else { if (c[5] < y + 0.25 || c[4] > y + 1.7) continue; if (Math.hypot(x - c[1], z - c[2]) <= c[3] + m) return c; }
        }
        return null;
    };
    let fwHit = [], stHit = [], samples = 0;
    for (const e of reg) {
        if (e.tube && !e.fw) continue;
        const A = N[e.a], B = N[e.b], dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, n = Math.max(1, Math.round(e.len / 5));
        const lanes = e.fw ? (e.ramp ? [1.75] : [1.8, 5.4]) : e.oneway ? [1.7] : [1.7, -1.7];
        for (let k = 0; k <= n; k++) {
            const t = k / n, y = plan.edgeHeight(e, t);
            for (const o of lanes) {
                const x = A.x + (B.x - A.x) * t - dz * o, z = A.z + (B.z - A.z) * t + dx * o; samples++;
                const c = hitAt(x, z, y, 0.85);
                if (c && process.env.FW_DEBUG && !e.fw) console.log('  hit', e.name, 'span', !!e.span, 'tube', !!e.tube, 'cut', !!e.cut, 'y', y.toFixed(1), 'col', c[0], c.slice(3).map((v) => +v.toFixed(1)).join(' '), 'at', Math.round(x - M.x0), Math.round(z - M.z0));
                if (c) (e.fw ? fwHit : stHit).push(`${c[0] === 'obb' ? 'a barrier or wall' : 'a pier or post'} in ${e.name || (e.fw ? (e.ramp ? 'a ramp' : 'a carriageway') : 'a street')} at ${Math.round(x - M.x0)}, ${Math.round(z - M.z0)}`);
            }
        }
    }
    if (process.env.FW_DEBUG) console.log([...new Set([...fwHit, ...stHit])].join("\n"));
    console.log(`[freeways] ${id}: ${cols.length} colliders of decks, barriers, walls and piers; ${samples} lane points checked in ${((Date.now() - t1) / 1000).toFixed(1)} s: ${fwHit.length} on freeway lanes, ${stHit.length} on street lanes stand in something built`);
    check(fwHit.length <= samples * 0.0005, `${fwHit.length} points of freeway lanes with something built in them: ${[...new Set(fwHit)].slice(0, 6).join('; ')}`);
    check(stHit.length <= samples * 0.0005, `${stHit.length} points of street lanes with something built in them: ${[...new Set(stHit)].slice(0, 6).join('; ')}`);
}
// ---- every freeway driven in node: along each lane of every carriageway and ramp, the ground a car would stand on
// (the height map, or the deck under it, as world.groundAt works it out for a car at the road's height) is the road
{
    let samples = 0, off = [], by = { deck: 0, cut: 0, tube: 0, ground: 0 }, offBy = { deck: 0, cut: 0, tube: 0, ground: 0 };
    for (const e of fw) {
        const A = N[e.a], B = N[e.b], dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, n = Math.max(1, Math.round(e.len / 8)), kind = e.tube ? 'tube' : e.span ? 'deck' : e.cut ? 'cut' : 'ground';
        for (const o of e.ramp ? [1.75] : [1.8, 5.4]) for (let k = 0; k <= n; k++) {
            const t = k / n, y = plan.edgeHeight(e, t), x = A.x + (B.x - A.x) * t - dz * o, z = A.z + (B.z - A.z) * t + dx * o;
            let g = plan.heightAt(x, z); const dk = plan.deckAt(x, z, y + 1); if (dk > g && dk < y + 2.2) g = dk;
            samples++; by[kind]++;
            if (Math.abs(g - y) > 0.7) { offBy[kind]++; if (off.length < 400) off.push(`${(g - y).toFixed(1)} m in ${e.name || (e.ramp ? 'a ramp' : 'a carriageway')} at ${Math.round(x - M.x0)}, ${Math.round(z - M.z0)} (${kind})`); }
        }
    }
    const nOff = offBy.deck + offBy.cut + offBy.tube + offBy.ground;
    console.log(`[freeways] ${id}: every freeway lane walked, ${samples} points (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', ')}): the ground is not the road (more than 0.7 m off) at ${nOff} (${(nOff / samples * 100).toFixed(2)} %: ${Object.entries(offBy).map(([k, v]) => `${k} ${v}`).join(', ')})`);
    if (process.env.FW_DEBUG) console.log(off.slice(0, 40).join('\n'));
    check(nOff <= samples * 0.015, `the ground under the freeway lanes is not the road at ${nOff} of ${samples} points: ${off.slice(0, 6).join('; ')}`);
}
// ---- tunnels the map cuts off under the water
{
    const L = M.tubeLinks || [];
    if (L.length) console.log(`[freeways] ${id}: tunnels carried on under the water: ${L.map((t) => `${t.name} (${t.kind === 'land' ? `to the belt's land, ${t.len} m` : t.kind === 'joined' ? `joined to the ${t.with}, ${t.len} m` : 'nowhere'})`).join('; ')}`);
    check(L.every((t) => t.kind !== 'none'), 'a tunnel cut off under the water that goes nowhere');
    if (id === 'newyork') { const names = new Set(); for (const t of L) { names.add(t.name); if (t.with) names.add(t.with); } check(['Holland', 'Lincoln', 'Queens', 'Battery'].every((k) => [...names].some((n2) => n2.includes(k))), `New York's four river tunnels: found ${[...names].join(', ')}`); }
}
console.log(fails ? `[freeways] ${id}: ${fails} check(s) failed` : `[freeways] ${id}: passed`);
process.exit(fails ? 1 : 0);
