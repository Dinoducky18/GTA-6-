// Round 20 (AI): the pieces of the AI that are plain numbers, checked without a browser:
//
//   node web/test/ai_units.test.mjs
//
//   grid      ai/grid.js against looking at everything (random points, random questions)
//   routes    ai/worker/planner.js route() against a plain shortest-path search on a street grid with one-way streets and
//             missing streets: the same length of way, a way that really follows streets; a route asked twice is remembered
//   sight     ai/worker/sight.js over a packed snapshot against world/collision.js raycast on the same walls
//   the plan  a player driving down a street with five patrol cars: the two nearest follow, the others get junctions on
//             his way (each its own), every car a way; standing still he is boxed in; lost, the cars spread over distinct
//             junctions round where he was last seen
//   lanes     ai/worker/brain.js advises a lane change round a slower car only when the other lane is clear
//   host      ai/worker/ai_worker.js AiHost answers a batch of messages as the worker would (the fallback's path)
// Also prints how long a route and a plan take here. Exit code 1 on a failure.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(path.resolve(here, '..', 'src', f)).href;
const { Grid } = await import(src('ai/grid.js'));
const { Planner, PIN, PU, PO, ROLE } = await import(src('ai/worker/planner.js'));
const { Sight, SC, SQ, packColliders } = await import(src('ai/worker/sight.js'));
const { Brain, IN, OUT } = await import(src('ai/worker/brain.js'));
const { AiHost } = await import(src('ai/worker/ai_worker.js'));
const { Colliders } = await import(src('world/collision.js'));

let failed = 0, checks = 0;
const ok = (cond, what, extra = '') => { checks++; if (!cond) { failed++; console.log(`  FAIL  ${what} ${extra}`); } };
let seed = 12345;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

// ---------------------------------------------------------------- grid
{
    const g = new Grid(8, 64), n = 600, xs = new Float32Array(n), zs = new Float32Array(n), out = new Int32Array(1024);
    for (let round = 0; round < 3; round++) {
        g.begin(n);
        for (let i = 0; i < n; i++) { xs[i] = (rnd() - 0.5) * 900; zs[i] = (rnd() - 0.5) * 900; g.add(i, xs[i], zs[i]); }
        let missed = 0, any = 0;
        for (let q = 0; q < 300; q++) {
            const x = (rnd() - 0.5) * 900, z = (rnd() - 0.5) * 900, r = 2 + rnd() * 40;
            const k = g.near(x, z, r, out), got = new Set(out.subarray(0, k));
            for (let i = 0; i < n; i++) if ((xs[i] - x) ** 2 + (zs[i] - z) ** 2 < r * r && !got.has(i)) missed++;
            const want = xs.some((_, i) => (xs[i] - x) ** 2 + (zs[i] - z) ** 2 < r * r);
            if (g.any(x, z, r, xs, zs) !== want) any++;
        }
        ok(missed === 0, 'grid: everything within the radius is found', `(missed ${missed})`);
        ok(any === 0, 'grid: "is anything within" agrees with looking at everything', `(${any} wrong)`);
    }
    console.log('[ai_units] grid: 900 questions over 600 points, three builds');
}

// ---------------------------------------------------------------- a street grid
const W = 40, H = 30, PITCH = 110;
const nodes = [], edges = [];
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) nodes.push({ x: i * PITCH + (rnd() - 0.5) * 20, z: j * PITCH + (rnd() - 0.5) * 20, junction: true, signal: (i + j) % 3 === 0, hx: 6, hz: 6, arms: [-1, -1, -1, -1], edges: [] });
const addEdge = (a, b, ew) => {
    if (rnd() < 0.08) return;                                   // a street that is not there
    const e = { id: edges.length, a, b, len: Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z), cls: 0, ew, oneway: rnd() < 0.1 ? (rnd() < 0.5 ? 1 : -1) : 0 };
    edges.push(e); nodes[a].edges.push(e.id); nodes[b].edges.push(e.id);
    if (ew) { nodes[a].arms[1] = e.id; nodes[b].arms[3] = e.id; } else { nodes[a].arms[2] = e.id; nodes[b].arms[0] = e.id; }
};
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (i + 1 < W) addEdge(k, k + 1, true); if (j + 1 < H) addEdge(k, k + W, false); }
const graph = { nodes, edges, laneW: [3.5] };

// ---------------------------------------------------------------- routes
{
    const P = new Planner(graph);
    // the reference: Dijkstra with arrays, no cleverness
    const adj = nodes.map(() => []);
    for (const e of edges) { if (!e.oneway || e.oneway > 0) adj[e.a].push([e.b, e.len]); if (!e.oneway || e.oneway < 0) adj[e.b].push([e.a, e.len]); }
    const ref = (a, b) => {
        const d = new Float64Array(nodes.length).fill(Infinity), done = new Uint8Array(nodes.length); d[a] = 0;
        for (;;) { let c = -1, bd = Infinity; for (let i = 0; i < d.length; i++) if (!done[i] && d[i] < bd) { bd = d[i]; c = i; } if (c < 0 || c === b) break; done[c] = 1; for (const [nb, l] of adj[c]) if (d[c] + l < d[nb]) d[nb] = d[c] + l; }
        return d[b];
    };
    let wrong = 0, broken = 0, none = 0;
    const t0 = performance.now();
    const pairs = [];
    for (let q = 0; q < 150; q++) pairs.push([Math.floor(rnd() * nodes.length), Math.floor(rnd() * nodes.length)]);
    let tRoute = 0;
    for (const [a, b] of pairs) {
        const t = performance.now(); const len = P.route(a, b, 1e6); tRoute += performance.now() - t;
        const want = ref(a, b);
        if (!len) { if (Number.isFinite(want)) none++; continue; }
        let sum = 0;
        for (let k = 1; k < len; k++) { const u = P.path[k - 1], v = P.path[k]; const hop = adj[u].find((x) => x[0] === v); if (!hop) { broken++; break; } sum += hop[1]; }
        if (P.path[0] !== a || P.path[len - 1] !== b) broken++;
        if (Math.abs(sum - want) > 0.01 * want + 0.5) wrong++;
    }
    ok(wrong === 0, 'routes: the shortest way is found', `(${wrong} of 150 longer than the shortest)`);
    ok(broken === 0, 'routes: a way follows streets, the right way down one-way streets, from the start to the end', `(${broken} broken)`);
    ok(none === 0, 'routes: a way is found whenever there is one', `(${none} not found)`);
    const before = P.stats.cached; P.route(pairs[3][0], pairs[3][1]); ok(P.stats.cached === before + 1, 'routes: a route asked again is remembered');
    // nearest junction
    let nn = 0;
    for (let q = 0; q < 400; q++) { const x = rnd() * W * PITCH, z = rnd() * H * PITCH; const got = P.nearestNode(x, z); let best = 0, bd = 1e18; for (let i = 0; i < nodes.length; i++) { if (!nodes[i].edges.length) continue; const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2; if (d < bd) { bd = d; best = i; } } if (got !== best) nn++; }
    ok(nn === 0, 'routes: the nearest junction is the nearest', `(${nn} of 400 wrong)`);
    console.log(`[ai_units] routes: 150 ways over ${nodes.length} junctions, ${(tRoute / 150).toFixed(3)} ms each (whole check ${(performance.now() - t0).toFixed(0)} ms with the reference search)`);
}

// ---------------------------------------------------------------- sight
{
    const cols = new Colliders(-600, -600, 600, 600);
    for (let i = 0; i < 900; i++) {
        const x = (rnd() - 0.5) * 1000, z = (rnd() - 0.5) * 1000, k = rnd();
        const opts = rnd() < 0.1 ? { breakable: true } : {};
        if (k < 0.5) cols.addBox(x, z, 3 + rnd() * 14, 3 + rnd() * 14, 0, rnd() < 0.2 ? 0.6 : 4 + rnd() * 30, opts);
        else if (k < 0.8) cols.addOBB(x, z, 2 + rnd() * 10, 2 + rnd() * 10, rnd() * 3.14, 0, 3 + rnd() * 20, opts);
        else cols.addCircle(x, z, 0.3 + rnd() * 3, 0, 2 + rnd() * 9, opts);
    }
    const packed = new Float32Array(2000 * SC), n = packColliders(cols.query(0, 0, 590), packed);
    const S = new Sight(); S.set(packed, n);
    const q = new Float32Array(400 * SQ), out = new Float32Array(400);
    let wrong = 0, blocked = 0;
    for (let i = 0; i < 400; i++) {
        const o = i * SQ;
        q[o] = (rnd() - 0.5) * 800; q[o + 1] = 1 + rnd() * 2; q[o + 2] = (rnd() - 0.5) * 800;
        q[o + 3] = q[o] + (rnd() - 0.5) * 300; q[o + 4] = 1 + rnd() * 2; q[o + 5] = q[o + 2] + (rnd() - 0.5) * 300; q[o + 6] = rnd() < 0.5 ? 1.0 : 2.5;
    }
    S.answer(q, 400, out);
    for (let i = 0; i < 400; i++) {
        const o = i * SQ;
        const want = cols.raycast(q[o], q[o + 1], q[o + 2], q[o + 3], q[o + 4], q[o + 5], q[o + 6]);
        if (want < 1) blocked++;
        if (Math.abs(want - out[i]) > 1e-3) wrong++;
    }
    ok(wrong === 0, 'sight: the snapshot answers as the walls themselves do', `(${wrong} of 400 differ)`);
    ok(blocked > 80 && blocked < 380, 'sight: the lines tried are a mix of clear and blocked', `(${blocked} blocked)`);
    console.log(`[ai_units] sight: 400 lines over ${n} packed walls (of ${cols.list.length}; low and breakable ones left out), ${blocked} blocked, ${(S.stats.ms / 400 * 1000).toFixed(1)} microseconds a line`);
}

// ---------------------------------------------------------------- the plan
{
    const P = new Planner(graph);
    const N = (i, j) => nodes[j * W + i];
    const inp = new Float32Array(PIN + 8 * PU), out = new Float32Array(8 * PO), paths = new Int32Array(1024);
    const player = N(10, 12);
    const fill = (seen, vx, vz, lostFor, units) => {
        inp.fill(0);
        inp[0] = player.x + 30; inp[1] = player.z; inp[2] = vx; inp[3] = vz; inp[4] = 3; inp[5] = seen ? 1 : 0; inp[6] = player.x + 30; inp[7] = player.z; inp[8] = lostFor; inp[9] = units.length; inp[10] = 100; inp[11] = vx || 20; inp[12] = vz;
        units.forEach((u, i) => { const o = PIN + i * PU; inp[o] = u[0]; inp[o + 1] = u[1]; inp[o + 4] = 1 | 4; inp[o + 5] = -1; inp[o + 6] = i + 1; });
    };
    // driving east at 22 m/s; two cars close behind, three further off (one ahead of him, two to the sides)
    const units = [[player.x - 30, player.z], [player.x - 60, player.z + 5], [N(15, 12).x, N(15, 12).z + 20], [N(12, 9).x, N(12, 9).z], [N(13, 15).x, N(13, 15).z]];
    fill(true, 22, 0, 0, units);
    let t0 = performance.now(); let pn = P.plan(inp, units.length, out, paths); const tPlan = performance.now() - t0;
    const roles = units.map((_, i) => out[i * PO]);
    ok(roles[0] === ROLE.PURSUE && roles[1] === ROLE.PURSUE, 'plan: the two nearest cars follow him', JSON.stringify(roles));
    const cut = [2, 3, 4].filter((i) => roles[i] === ROLE.CUTOFF);
    ok(cut.length >= 2, 'plan: cars further off cut him off', JSON.stringify(roles));
    const targets = cut.map((i) => out[i * PO + 3]);
    ok(new Set(targets).size === targets.length, 'plan: each cut-off car has its own junction', JSON.stringify(targets));
    ok(cut.every((i) => out[i * PO + 1] > player.x + 30), 'plan: the cut-off junctions are ahead of him, on his way', JSON.stringify(cut.map((i) => (out[i * PO + 1] - player.x) | 0)));
    ok(units.every((_, i) => out[i * PO + 5] > 0), 'plan: every car has a way', JSON.stringify(units.map((_, i) => out[i * PO + 5])));
    let wayOk = true;
    for (let i = 0; i < units.length; i++) { const s = out[i * PO + 4], l = out[i * PO + 5]; if (paths[s + l - 1] !== out[i * PO + 3]) wayOk = false; for (let k = 1; k < l; k++) { const a = paths[s + k - 1], b = paths[s + k]; if (!edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))) wayOk = false; } }
    ok(wayOk && pn > 0, 'plan: each way ends at its car\'s junction and follows streets');
    // a car that already has the way to its junction is not sent it again
    units.forEach((_, i) => { const o = PIN + i * PU; inp[o + 4] = 1; inp[o + 5] = out[i * PO + 3]; });
    pn = P.plan(inp, units.length, out, paths);
    ok(pn === 0, 'plan: a car that has its way is not sent it again', `(${pn} junction ids sent)`);
    // standing still: boxed in
    const close = [[player.x + 10, player.z + 20], [player.x + 60, player.z - 15], [player.x + 30, player.z + 40], [player.x - 20, player.z - 30], [player.x + 80, player.z + 30]];
    fill(true, 0, 0, 0, close);
    P.plan(inp, close.length, out, paths);
    const r2 = close.map((_, i) => out[i * PO]);
    ok(r2.filter((r) => r === ROLE.BOX).length >= 3, 'plan: standing still he is boxed in (a side each)', JSON.stringify(r2));
    const slots = close.map((_, i) => [out[i * PO + 1], out[i * PO + 2]]).filter((_, i) => r2[i] === ROLE.BOX);
    let apart = true; for (let a = 0; a < slots.length; a++) for (let b = a + 1; b < slots.length; b++) if (Math.hypot(slots[a][0] - slots[b][0], slots[a][1] - slots[b][1]) < 4) apart = false;
    ok(apart, 'plan: the places round him are apart from each other');
    // just lost, and he was going fast: a hot pursuit along his road (nobody searches yet)
    fill(false, 0, 0, 4, units);
    P.plan(inp, units.length, out, paths);
    const rh = units.map((_, i) => out[i * PO]);
    ok(rh.every((r) => r !== ROLE.SEARCH) && rh.some((r) => r === ROLE.CUTOFF), 'plan: just lost, he is chased along the road he was on', JSON.stringify(rh));
    // lost for twenty seconds
    fill(false, 0, 0, 20, units);
    P.plan(inp, units.length, out, paths);
    const r3 = units.map((_, i) => out[i * PO]);
    ok(r3.every((r) => r === ROLE.SEARCH), 'plan: lost, every car searches', JSON.stringify(r3));
    const st = units.map((_, i) => out[i * PO + 3]);
    ok(new Set(st).size === st.length, 'plan: each car searches a different junction', JSON.stringify(st));
    ok(units.every((_, i) => Math.hypot(out[i * PO + 1] - inp[6], out[i * PO + 2] - inp[7]) < 330), 'plan: the search is round where he was last seen');
    ok(units.every((_, i) => out[i * PO + 6] > 0), 'plan: searching cars drive slowly');
    console.log(`[ai_units] the plan: five cars ${tPlan.toFixed(2)} ms the first time (five routes); roles driving ${JSON.stringify(roles)}, standing ${JSON.stringify(r2)}, lost ${JSON.stringify(r3)}`);
}

// ---------------------------------------------------------------- lanes
{
    const g2 = { nodes: [{ x: 0, z: 0, junction: true, signal: false, hx: 6, hz: 6, arms: [-1, 0, -1, -1] }, { x: 400, z: 0, junction: true, signal: false, hx: 6, hz: 6, arms: [-1, -1, -1, 0] }], edges: [{ a: 0, b: 1, len: 400, cls: 0, ew: true }], laneW: [3.5] };
    const B = new Brain(g2);
    const car = (buf, i, s, lane, v, vmax) => { const o = i * IN; buf[o] = s; buf[o + 1] = (lane + 0.5) * 3.5; buf[o + 2] = Math.PI / 2; buf[o + 3] = v; buf[o + 4] = 4.6; buf[o + 5] = 0; buf[o + 6] = 0; buf[o + 7] = 1; buf[o + 8] = lane; buf[o + 9] = 1e4; buf[o + 10] = -1; buf[o + 11] = -1; buf[o + 12] = -1; buf[o + 13] = 0; buf[o + 14] = 0; buf[o + 15] = s; buf[o + 16] = vmax; buf[o + 17] = 2; buf[o + 18] = 394 - s; buf[o + 19] = -1; };
    const buf = new Float32Array(8 * IN), ids = new Float64Array(8), out = new Float32Array(8 * OUT);
    for (let i = 0; i < 8; i++) ids[i] = i + 1;
    // a fast car behind a slow one, the other lane empty
    car(buf, 0, 100, 0, 9, 16); car(buf, 1, 112, 0, 5, 6);
    B.decide(buf, ids, 2, out, 0.016);
    ok(out[0] === 1, 'lanes: the car behind is the slow car\'s follower', `(leader ${out[0]})`);
    ok(out[4] === 1, 'lanes: round a slower car when the other lane is clear', `(advice ${out[4]})`);
    ok(out[OUT + 4] === -1, 'lanes: the slow car in front stays where it is', `(advice ${out[OUT + 4]})`);
    // a car beside it in the other lane
    car(buf, 2, 103, 1, 9, 12);
    B.decide(buf, ids, 3, out, 0.016);
    ok(out[4] === -1, 'lanes: not when a car is beside it in the other lane', `(advice ${out[4]})`);
    // a car coming up fast behind in the other lane
    car(buf, 2, 82, 1, 20, 22);
    B.decide(buf, ids, 3, out, 0.016);
    ok(out[4] === -1, 'lanes: not in front of a car coming up fast behind', `(advice ${out[4]})`);
    // far behind: clear again
    car(buf, 2, 40, 1, 10, 12);
    B.decide(buf, ids, 3, out, 0.016);
    ok(out[4] === 1, 'lanes: again when that car is far behind', `(advice ${out[4]})`);
    // the lane for the turn ahead
    car(buf, 0, 330, 0, 9, 12); buf[19] = 1; car(buf, 1, 20, 0, 5, 6); car(buf, 2, 40, 1, 10, 12);
    B.decide(buf, ids, 3, out, 0.016);
    ok(out[4] === 1, 'lanes: into the kerb lane before a right turn', `(advice ${out[4]})`);
    console.log('[ai_units] lanes: seven cases');
}

// ---------------------------------------------------------------- the host (what the worker runs; what the fallback runs)
{
    const got = [];
    const host = new AiHost((m) => got.push(m));
    host.handle({ k: 'init', graph, tune: { police: { chasers: 1 }, traffic: { laneSlowBy: 2 } } });
    ok(got.length === 1 && got[0].k === 'ready', 'host: ready after the graph');
    ok(host.planner.tune.chasers === 1 && host.brain.tune.laneSlowBy === 2, 'host: the tuning sent with the graph is taken');
    host.handle({ k: 'tune', tune: { police: { chasers: 2 } } });
    ok(host.planner.tune.chasers === 2, 'host: a changed number is taken');
    const buf = new Float32Array(4 * IN), ids = new Float64Array(4), out = new Float32Array(4 * OUT);
    host.handle({ k: 'brain', buf, ids, out, n: 0, dt: 0.016, seq: 7 });
    host.handle({ k: 'route', id: 5, ax: 0, az: 0, bx: 20 * PITCH, bz: 10 * PITCH });
    const q = new Float32Array(SQ), so = new Float32Array(1), slots = new Int32Array(1);
    host.handle({ k: 'cols', c: new Float32Array(SC), n: 0 });
    host.handle({ k: 'sight', q, out: so, slots, n: 1, seq: 1 });
    const kinds = got.map((m) => m.k).join(',');
    ok(kinds === 'ready,brain,route,cols,sight', 'host: each message is answered in turn', kinds);
    ok(got[1].seq === 7 && got[2].id === 5 && got[2].path.length > 5 && so[0] === 1, 'host: the answers carry what was asked');
    console.log('[ai_units] host: five messages');
}

console.log(failed ? `[ai_units] FAILED: ${failed} of ${checks} checks` : `[ai_units] passed: ${checks} checks`);
process.exit(failed ? 1 : 0);
