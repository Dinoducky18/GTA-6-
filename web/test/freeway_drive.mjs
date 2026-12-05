// A drive along a city's main freeway (round 22), end to end in both directions, and along the street under it.
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=atlanta node web/test/freeway_drive.mjs [--speed 40] [--draw 8] [--km 0]
// The main freeway: the name with the most carriageway in the plan; each of its two carriageways is followed from
// where it starts to where it ends (on through its other names where it carries on). The player's car is carried
// along the lane at --speed m/s (the helper of the round 20 drives: 30 steps a second of game time), at the road's
// own height. Twice a second of game time the test notes
//   - the ground under the car: it must be the road (within 0.7 m of the road's height: on a deck, in a cutting, in
//     a tunnel), never the street below a deck, never water;
//   - the road the game finds at the car's height (plan.nearestRoadAt): it must be a freeway piece;
//   - the traffic: cars on freeway pieces and cars on streets.
// Then the street under it: a street that passes under one of the freeway's decks is driven 150 m each way through
// the crossing: the ground must be the street (not the deck over it), the road found at the car's height must be a
// street, and the deck must be overhead at the crossing.
// Last, a drive under the car's own power (the autopilot of the round 20 drives): from a street up an on-ramp, 1.2 km
// of carriageway and down the next off-ramp: the car must reach the end without being wrecked, thrown out, put back on
// the route more than once or dropping below the road.
// Fails when: the ground is not the road for more than 1 % of the samples of a drive; the road found is the wrong
// one for more than 2 %; no traffic was ever seen on the freeway or on the streets; a page error.
// Pictures into web/test/shots/r22/freeways/<city>_drive_<n>.jpg.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CITY, openCity, play } from './lib/city.mjs';
import { DRIVE } from './lib/drive.mjs';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const SPEED = +arg('speed', 40), DRAW = +arg('draw', 8), KM = +arg('km', 0), ONLY = arg('only', ''), VERBOSE = process.argv.includes('--verbose');
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots', 'r22', 'freeways');
fs.mkdirSync(dir, { recursive: true });
let code = 0, o = null;
const fail = (m) => { console.log(`[freeway_drive] FAIL ${m}`); code = 1; };
try {
    o = await openCity(CITY);
    const page = o.page;
    await play(page);
    await page.evaluate(DRIVE);
    // the drives: the two carriageways of the main freeway, and a street under it
    const plan = await page.evaluate((KM) => {
        const g = window.__NH, plan = g.world.plan, N = plan.nodes, E = plan.edges, D = window.__D;
        const main = E.filter((e) => e.miami && e.fw && !e.ramp);
        const byName = new Map(); for (const e of main) byName.set(e.name || '', (byName.get(e.name || '') || 0) + e.len);
        let name = '', best = 0; for (const [k, v] of byName) if (k && v > best) { best = v; name = k; }
        // chains: from each piece of that name that no piece of the same name leads into, on along the carriageway
        const nextOf = (e) => { let pick = null; for (const i of N[e.b].edges) { const f = E[i]; if (f === e || !f.fw || f.ramp || f.a !== e.b) continue; if (!pick || (f.name === e.name && pick.name !== e.name)) pick = f; } return pick; };
        const named = main.filter((e) => e.name === name), fed = new Set(); for (const e of named) { const n = nextOf(e); if (n) fed.add(n.id); }
        const chains = [];
        for (const s of named) {
            if (fed.has(s.id)) continue;
            const list = [], seen = new Set(); let len = 0;
            for (let e = s; e && !seen.has(e.id); e = nextOf(e)) { seen.add(e.id); list.push(e); len += e.len; }
            chains.push({ list, len });
        }
        chains.sort((a, b) => b.len - a.len);
        const dirOf = (c) => { const A = N[c.list[0].a], B = N[c.list[c.list.length - 1].b], l = Math.hypot(B.x - A.x, B.z - A.z) || 1; return [(B.x - A.x) / l, (B.z - A.z) / l]; };
        const first = chains[0], d0 = dirOf(first), second = chains.find((c) => { const d = dirOf(c); return c !== first && d[0] * d0[0] + d[1] * d0[1] < -0.3; });
        const lanePts = (list) => { const pts = []; for (const e of list) { const A = N[e.a], B = N[e.b], rx = -(B.z - A.z) / e.len, rz = (B.x - A.x) / e.len, n = Math.max(1, Math.round(e.len / 25)); for (let k = pts.length ? 1 : 0; k <= n; k++) { const t = k / n; pts.push({ x: A.x + (B.x - A.x) * t + rx * 1.8, z: A.z + (B.z - A.z) * t + rz * 1.8, y: plan.edgeHeight(e, t), e: e.id }); } } return pts; };
        const drives = [first, second].filter(Boolean).map((c, k) => { let list = c.list; if (KM) { let l = 0; list = list.filter((e) => (l += e.len) < KM * 1000 + e.len); } return { kind: 'freeway', label: `${name}, carriageway ${k + 1}`, len: Math.round(list.reduce((a, e) => a + e.len, 0)), pieces: list.length, decks: list.filter((e) => e.span).length, cuts: list.filter((e) => e.cut && !e.tube).length, tubes: list.filter((e) => e.tube).length, pts: lanePts(list) }; });
        // a street under one of its decks: the crossing with the most room, 150 m of the street each way
        let under = null;
        for (const e of first.list) {
            if (!e.span) continue;
            const A = N[e.a], B = N[e.b];
            const nr = g.world.plan.miami.nearestEdge(plan, (A.x + B.x) / 2 - (B.z - A.z) / e.len * e.off, (A.z + B.z) / 2 + (B.x - A.x) / e.len * e.off, 30, (f) => f.fw || f.span || f.tube || f.cut || f.len < 30);
            if (!nr) continue;
            const gap = plan.edgeHeight(e, 0.5) - plan.edgeHeight(nr.edge, nr.t);
            if (gap > 4.5 && (!under || gap > under.gap)) under = { gap, deck: e, st: nr.edge, x: nr.x, z: nr.z };
        }
        if (under) {
            // (the street's own line: from the crossing along it both ways, on through the street that runs straightest on at each junction, 150 m each way)
            const st = under.st, pts = [];
            const walk = (e, from, room) => { const out = []; let cur = e, at = from; while (room > 0) { const to = cur.a === at ? cur.b : cur.a; out.push(N[to]); room -= cur.len; let nx = null, bd = -0.5; for (const i of N[to].edges) { const f = E[i]; if (f === cur || f.fw || f.tube) continue; const o = N[f.a === to ? f.b : f.a], d = ((N[to].x - N[at].x) * (o.x - N[to].x) + (N[to].z - N[at].z) * (o.z - N[to].z)) / (cur.len * f.len); if (d > bd) { bd = d; nx = f; } } if (!nx) break; at = to; cur = nx; } return out; };
            const line = [...walk(st, st.b, 150).reverse(), ...walk(st, st.a, 150)];
            for (let k = 0; k + 1 < line.length; k++) { const a = line[k], b = line[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, n = Math.max(1, Math.round(l / 10)); for (let q = k ? 1 : 0; q <= n; q++) { const t = q / n, x = a.x + (b.x - a.x) * t - (b.z - a.z) / l * 2, z = a.z + (b.z - a.z) * t + (b.x - a.x) / l * 2; pts.push({ x, z, y: a.y + (b.y - a.y) * t, e: -1 }); } }
            drives.push({ kind: 'street', label: `${st.name || 'a street'} under the ${under.deck.name || 'freeway'} (${under.gap.toFixed(1)} m below the deck)`, len: Math.round(pts.reduce((a, p, k) => a + (k ? Math.hypot(p.x - pts[k - 1].x, p.z - pts[k - 1].z) : 0), 0)), pieces: 1, decks: 0, cuts: 0, tubes: 0, pts, cross: { x: under.x, z: under.z } });
        }
        // a drive under the car's own power (not carried): from a street up an on-ramp, about 1.2 km of carriageway, down
        // the next off-ramp to a street: the junction where the ramp leaves the street, the ramp's slope, the deck, the
        // barriers and the ramp's mouths are all driven through
        let own = null;
        for (const e of first.list) {
            if (own) break;
            for (const i of N[e.a].edges) {
                const r0 = E[i]; if (!r0.fw || !r0.ramp || r0.b !== e.a) continue;
                // back up the ramp to its street
                const up = [r0]; let at = r0.a, ok = false;
                for (let k = 0; k < 40; k++) { if (N[at].edges.some((j) => !E[j].fw)) { ok = true; break; } const p = N[at].edges.map((j) => E[j]).find((f) => f.fw && f.b === at); if (!p) break; up.push(p); at = p.a; }
                if (!ok) continue;
                // on along the carriageway, then off by the first ramp after 1.2 km that reaches a street
                const fwdList = []; let cur = e, len = 0, down = null;
                for (let k = 0; k < 200 && cur && !down; k++) {
                    fwdList.push(cur); len += cur.len;
                    if (len > 1200) for (const j of N[cur.b].edges) { const r1 = E[j]; if (!r1.fw || !r1.ramp || r1.a !== cur.b) continue; const dn = [r1]; let a2 = r1.b, ok2 = false; for (let q = 0; q < 40; q++) { if (N[a2].edges.some((m) => !E[m].fw)) { ok2 = true; break; } const nx = N[a2].edges.map((m) => E[m]).find((f) => f.fw && f.a === a2); if (!nx) break; dn.push(nx); a2 = nx.b; } if (ok2) { down = dn; break; } }
                    if (!down) cur = nextOf(cur);
                }
                if (!down) continue;
                const list = [...up.reverse(), ...fwdList, ...down];
                const pts = [{ x: N[list[0].a].x, z: N[list[0].a].z, y: N[list[0].a].y, cls: list[0].cls, e: list[0].id }];
                for (const f of list) pts.push({ x: N[f.b].x, z: N[f.b].z, y: N[f.b].y, cls: f.cls, e: f.id });
                own = { kind: 'driven', label: `driven: up a ramp, ${Math.round(len)} m of the ${name}, down a ramp`, len: Math.round(list.reduce((a, f) => a + f.len, 0)), pieces: list.length, decks: list.filter((f) => f.span).length, cuts: list.filter((f) => f.cut && !f.tube).length, tubes: list.filter((f) => f.tube).length, pts };
                break;
            }
        }
        if (own) drives.push(own);
        window.__FD = { drives, name };
        return { name, drives: drives.map((d) => ({ kind: d.kind, label: d.label, len: d.len, pieces: d.pieces, decks: d.decks, cuts: d.cuts, tubes: d.tubes })) };
    }, KM);
    console.log(`[freeway_drive] ${CITY}: the main freeway is the ${plan.name}`);
    if (plan.drives.filter((d) => d.kind === 'freeway').length < 2) fail('no second carriageway found for the way back');
    if (!plan.drives.some((d) => d.kind === 'street')) fail('no street found under one of its decks');
    let shot = 0, fwCars = 0, stCars = 0;
    for (let k = 0; k < plan.drives.length; k++) {
        const d = plan.drives[k];
        if (ONLY && d.kind !== ONLY) continue;
        await page.evaluate(([k, SPEED, DRAW]) => {
            const D = window.__D, g = window.__NH, FD = window.__FD, dr = FD.drives[k], plan = g.world.plan;
            D.car();
            if (g.ownCar && g.ownCar.repair) g.ownCar.repair();      // (each leg starts with a whole car: the carried legs before it may have knocked it about)
            const p0 = dr.pts[0]; g.vehicle.place(p0.x, g.world.groundAt(p0.x, p0.z, p0.y + 1), p0.z, Math.atan2(dr.pts[1].x - p0.x, dr.pts[1].z - p0.z));
            D.fixedStep(30); D.record(DRAW); D.outs = 0; D.replaced = 0; D.repairs = 0; D.unstuck = 0;
            if (dr.kind === 'driven') { D.follow(dr.pts, 1, true); D.railS = 0; } else { D.rail(dr.pts, dr.kind === 'street' ? 12 : SPEED); D.railI = 0; }
            D.on = true; D.fell = 0; D.farOff = 0;
            D.samples = []; D.t = 0; D.fwCars = 0; D.stCars = 0;
            D.onFrame = () => {
                D.t += 1 / 30; if (D.t < 0.5) return; D.t = 0;
                const v = g.vehicle; if (!v || D.done) return;
                const w = g.world, x = v.pos.x, z = v.pos.z, i = Math.min(dr.pts.length - 2, (dr.kind === 'driven' ? D.at : D.railI) || 0), a = dr.pts[i], b = dr.pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (l * l)));
                const want = a.y + (b.y - a.y) * t, gy = w.groundAt(x, z, v.pos.y + 1), nr = plan.nearestRoadAt(x, z, v.pos.y, 30);
                let fw = 0, st = 0; const A = g.traffic.agents; for (let q = 0; q < A.length; q++) { const e = A[q].edge; if (e && e.fw) fw++; else st++; }
                D.fwCars = Math.max(D.fwCars, fw); D.stCars = Math.max(D.stCars, st);
                if (dr.kind === 'driven') { let s2 = 0; for (let q = 0; q < i; q++) s2 += Math.hypot(dr.pts[q + 1].x - dr.pts[q].x, dr.pts[q + 1].z - dr.pts[q].z); D.railS = s2 + l * t; if (v.pos.y < want - 1.5) D.fell++; const lat = Math.abs(-(x - a.x) * (b.z - a.z) / l + (z - a.z) * (b.x - a.x) / l); if (lat > 14) D.farOff++; }
                D.samples.push({ s: Math.round(D.railS), off: +(gy - want).toFixed(2), wet: w.waterLevelAt(x, z) > gy + 0.3, road: nr ? (nr.edge.fw ? 'fw' : 'st') : 'none', name: nr ? nr.edge.name : '', over: +(plan.deckAt(x, z) - gy).toFixed(1), kind: a.e >= 0 ? (plan.edges[a.e].tube ? 'tube' : plan.edges[a.e].span ? 'deck' : plan.edges[a.e].cut ? 'cut' : 'ground') : 'street', x: Math.round(x), z: Math.round(z), fw, st });
            };
        }, [k, SPEED, DRAW]);
        let lastS = -1e9;
        for (let q = 0; q < (d.kind === 'driven' ? 700 : 2400); q++) {
            await page.waitForTimeout(1500);
            const st = await page.evaluate(() => { const g = window.__NH, D = window.__D, v = g.vehicle; return { done: D.done, s: Math.round(D.railS), state: g.state, x: v ? Math.round(v.pos.x) : 0, z: v ? Math.round(v.pos.z) : 0, y: v ? +v.pos.y.toFixed(1) : 0, sp: v ? +(v.speed || 0).toFixed(1) : 0, stuck: D.unstuck || 0, rep: D.replaced || 0, why: (D.why || '').slice(-80), near: v && (v.speed || 0) < 0.5 ? [...g.world.colliders.query(v.pos.x, v.pos.z, 4.5)].filter((c) => c.alive && c.y1 > v.pos.y - 0.3 && c.y0 < v.pos.y + 1.6).map((c) => `${['box', 'obb', 'circle'][c.type] ?? c.type} ${Math.round(c.x - v.pos.x)},${Math.round(c.z - v.pos.z)} ${c.hx.toFixed(1)}x${c.hz.toFixed(1)} y ${c.y0.toFixed(1)}..${c.y1.toFixed(1)}${c.bridge ? ' deck' : ''}${c.tree ? ' tree' : ''}${c.prop !== undefined ? ' prop' : ''}`).join(' | ') : '', gnd: v ? [g.world.groundAt(v.pos.x, v.pos.z, v.pos.y + 1).toFixed(2), g.world.plan.heightAt(v.pos.x, v.pos.z).toFixed(2)].join('/') : '' }; });
            if (VERBOSE && q % 8 === 0) { console.log(`   ${d.kind} at ${st.s} m: car ${st.x}, ${st.z}, y ${st.y}, ${st.sp} m/s, backed out ${st.stuck}, put back ${st.rep} ${st.why} ground ${st.gnd} ${st.near ? 'colliders: ' + st.near : ''}`); if (q % 40 === 8) await page.screenshot({ path: path.join(dir, `${CITY}_debug_${q}.jpg`), type: 'jpeg', quality: 70 }); }
            if (st.s - lastS > Math.max(140, d.len / 3.2)) { lastS = st.s; await page.screenshot({ path: path.join(dir, `${CITY}_drive_${++shot}.jpg`), type: 'jpeg', quality: 80 }); }
            if (st.done || st.state !== 'playing') break;
        }
        const r = await page.evaluate(() => { const D = window.__D; D.on = false; D.onFrame = null; D.pts = null; return { samples: D.samples, fw: D.fwCars, st: D.stCars, s: Math.round(D.railS), outs: D.outs || 0, replaced: D.replaced || 0, repairs: D.repairs || 0, unstuck: D.unstuck || 0, fell: D.fell || 0, farOff: D.farOff || 0, done: D.done }; });
        const S = r.samples, n = S.length || 1;
        fwCars = Math.max(fwCars, r.fw); stCars = Math.max(stCars, r.st);
        const offBad = S.filter((s) => Math.abs(s.off) > 0.7), wet = S.filter((s) => s.wet), wrong = S.filter((s) => s.road !== (d.kind === 'freeway' ? 'fw' : 'st'));
        const kinds = {}; for (const s of S) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
        console.log(`[freeway_drive] ${d.label}: ${d.len} m in ${d.pieces} pieces (${d.decks} on a deck, ${d.cuts} in a cutting, ${d.tubes} in a tunnel); driven ${r.s} m, ${S.length} samples (${Object.entries(kinds).map(([k2, v]) => `${k2} ${v}`).join(', ')}); ground not the road ${offBad.length}, over water ${wet.length}, wrong road found ${wrong.length}; most traffic seen at once: ${r.fw} on the freeway, ${r.st} on streets`);
        if (d.kind === 'driven') {
            console.log(`[freeway_drive] ${d.label}: reached the end ${r.done}; thrown out or wrecked ${r.outs}, put back on the route ${r.replaced}, backed out of something ${r.unstuck}, mended ${r.repairs}; samples below the road ${r.fell}, far off the route ${r.farOff}`);
            if (!r.done) fail(`${d.label}: the car did not reach the end (at ${r.s} m of ${d.len})`);
            if (r.outs || r.replaced > 1 || r.fell > 2) fail(`${d.label}: the car was thrown out ${r.outs} times, put back ${r.replaced} times, below the road at ${r.fell} samples`);
            continue;
        }
        if (r.s < d.len * 0.97) fail(`${d.label}: the drive stopped at ${r.s} m of ${d.len}`);
        if (offBad.length > n * 0.01) fail(`${d.label}: the ground under the car is not the road at ${offBad.length} of ${n} samples: ${offBad.slice(0, 5).map((s) => `${s.off} m at ${s.x}, ${s.z} (${s.kind})`).join('; ')}`);
        if (wet.length) fail(`${d.label}: water at the car at ${wet.length} samples: ${wet.slice(0, 4).map((s) => `${s.x}, ${s.z} (${s.kind})`).join('; ')}`);
        if (wrong.length > n * 0.02) fail(`${d.label}: the road found at the car's height is the wrong one at ${wrong.length} of ${n} samples: ${wrong.slice(0, 5).map((s) => `${s.road} "${s.name}" at ${s.x}, ${s.z} (${s.kind})`).join('; ')}`);
        if (d.kind === 'street' && !S.some((s) => s.over > 4)) fail(`${d.label}: no deck was overhead on the way`);
    }
    console.log(`[freeway_drive] traffic: up to ${fwCars} cars on freeway pieces and ${stCars} on streets at once`);
    if (fwCars < 1) fail('no traffic was seen on the freeway');
    if (stCars < 1) fail('no traffic was seen on the streets');
} catch (e) { console.log(`[freeway_drive] ${String(e.message).split('\n').slice(0, 3).join(' ')}`); code = 1; }
if (o) { if (o.errors.length) { console.log(`[freeway_drive] page errors (${o.errors.length}): ${o.errors.slice(0, 6).join(' | ')}`); code = 1; } await o.browser.close(); }
console.log(code ? '[freeway_drive] FAILED' : '[freeway_drive] passed');
process.exit(code);
