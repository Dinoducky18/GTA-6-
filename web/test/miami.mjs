// The Miami quarter (world/miami/): checks in node.js, then a drive and pictures in the game.
//
//   node web/test/miami.mjs [--html web/dist/SBS-SandboxSimulator-lite.html] [--quality low|high]
//        [--node 1]        only the checks in node.js
//        [--shots 0]       no pictures
//        [--drive 0]       no drive
//        [--only a,b]      only these pictures
//
// In node.js: the plan builds with the quarter; its streets are one network with the old
// map (every junction reachable from the island, over the causeways); every junction has
// at most one road to each side and every road is listed at both ends; real streets are
// where they are (Ocean Drive, Collins Avenue, Brickell Avenue, Biscayne Boulevard, Calle
// Ocho, Flagler Street) and the neighbourhoods are named; a route for a car from Brickell
// to Ocean Drive goes over the MacArthur Causeway; buildings, named places, street signs
// and the longest step of building a chunk of Downtown, Brickell and South Beach.
//
// In the game: the player's car is put on Brickell Avenue and a waypoint is set on Ocean
// Drive. For the first 70 s of game time (--physics) a simple autopilot drives it on the
// car's own physics, steering for a point ahead on the GPS route in the right-hand lane
// (throttle, brake and steering as a player's keys would give them; a car stuck for 10 s is
// put back on the route 15 m on, and counted); the rest of the way the car is carried
// along the GPS route at 54 km/h, set on the ground every frame (the autopilot is not a
// driver: it does not stop for lights or traffic). The test notes the districts and
// streets passed, that the route and the drive go over the MacArthur Causeway, and that
// the car arrives. Then pictures
// (web/test/shots/miami_<quality>_<name>.jpg, no HUD) of Ocean Drive, Brickell, Downtown
// from the bay, Little Havana (Calle Ocho), Wynwood and the causeway, by day and by night,
// with the draw calls and triangles of each view.
// Exit code 0 when every check passes.

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`[miami] FAIL ${msg}`); } };
const log = (m) => console.log(`[miami] ${m}`);

// ------------------------------------------------------------------ node.js
{
    const { Plan, DISTRICTS, ROAD_BY_ID } = await import(src('world/plan.js'));
    const { populate } = await import(src('world/lots.js'));
    const { toGame, MIAMI } = await import(src('world/miami/consts.js'));
    const { RouteSearch } = await import(src('game/nav.js')).catch(() => ({}));
    const t0 = Date.now();
    const plan = new Plan(1); plan.build();
    const C = populate(plan, 1, {});
    const M = plan.miami;
    check(!!M, 'no Miami map data (web/models/miami/miami.bin.gz)');
    if (!M) process.exit(1);
    const D = M.data;
    log(`plan and content in ${((Date.now() - t0) / 1000).toFixed(1)} s; land km2 ${JSON.stringify(plan.countyAreas)} (the quarter adds ${(plan.countyAreas[0] - 39.52).toFixed(1)} to Meridian County's 39.52)`);
    log(`the quarter: ${(MIAMI.w / 1000).toFixed(2)} x ${(MIAMI.h / 1000).toFixed(2)} km at (${MIAMI.x0}, ${MIAMI.z0}); streets: ${plan.nodes.length - M.nodeBase} junctions and bends, ${plan.edges.length - M.edgeBase} roads (lattice before it: ${M.nodeBase}, ${M.edgeBase}); buildings ${D.bld.n} boxes; named places ${D.pois.length}; trees ${D.feats.filter((f) => f.t === 2).length}, cranes ${D.feats.filter((f) => f.t === 1).length}`);
    // (the other counties and the Keys as the build before the quarter has them)
    check(plan.countyAreas[1] === 40.68 && plan.countyAreas[2] === 31.4 && plan.countyAreas[3] === 4.94, `the suburban and rural counties or the Keys changed: ${plan.countyAreas}`);
    // one network
    const seen = new Uint8Array(plan.nodes.length), st = [0]; seen[0] = 1;
    while (st.length) { const v = st.pop(); for (const ei of plan.nodes[v].edges) { const e = plan.edges[ei], w = e.a === v ? e.b : e.a; if (!seen[w]) { seen[w] = 1; st.push(w); } } }
    let mi = 0, reach = 0;
    for (let k = M.nodeBase; k < plan.nodes.length; k++) { mi++; if (seen[k]) reach++; }
    check(reach === mi, `${mi - reach} of the quarter's junctions cannot be reached from the island`);
    log(`causeways to the Keys: ${M.links.map((l) => `${l.name} (${Math.round(Math.hypot(l.to.x - l.from.x, l.to.z - l.from.z))} m)`).join(', ')}`);
    check(M.links.length === 2, 'the two causeways across the strait are not both there');
    // arms
    let badArm = 0, shortSpan = 0, signals = 0;
    for (let k = M.nodeBase; k < plan.nodes.length; k++) {
        const n = plan.nodes[k];
        const listed = n.arms.filter((a) => a >= 0);
        if (listed.length !== n.edges.length || new Set(listed).size !== listed.length) badArm++;
        if (n.signal) signals++;
    }
    for (let k = M.edgeBase; k < plan.edges.length; k++) {
        const e = plan.edges[k], A = plan.nodes[e.a], B = plan.nodes[e.b];
        if (A.arms[e.ew ? 1 : 2] !== e.id || B.arms[e.ew ? 3 : 0] !== e.id) badArm++;
        const hs = A.junction ? (e.ew ? A.hx : A.hz) : 0, he = B.junction ? (e.ew ? B.hx : B.hz) : 0;
        if (e.len - hs - he < 1) shortSpan++;
    }
    check(badArm === 0, `${badArm} junctions or roads with arms that do not match`);
    log(`junctions with lights ${signals}; roads shorter than their junctions leave (drawn as the junction alone) ${shortSpan} of ${plan.edges.length - M.edgeBase}`);
    check(shortSpan < (plan.edges.length - M.edgeBase) * 0.03, 'too many roads shorter than their junctions');
    const cls = {}; for (let k = M.edgeBase; k < plan.edges.length; k++) { const n = ROAD_BY_ID[plan.edges[k].cls].name; cls[n] = (cls[n] || 0) + 1; }
    log(`road classes: ${JSON.stringify(cls)}; one way ${plan.edges.slice(M.edgeBase).filter((e) => e.oneway).length}`);
    // real places
    const streets = [
        ['Ocean Drive', 25.7790, -80.1310], ['Collins Avenue', 25.7830, -80.1312], ['Brickell Avenue', 25.7640, -80.1910], ['Biscayne Boulevard', 25.7800, -80.1888],
        ['Southwest 8th Street', 25.7658, -80.2160], ['Flagler Street', 25.7741, -80.1960], ['MacArthur Causeway', 25.7811, -80.1720], ['Washington Avenue', 25.7810, -80.1330],
    ];
    for (const [name, lat, lon] of streets) {
        const [x, z] = toGame(lat, lon), nr = plan.nearestRoad(x, z, 80);
        const got = nr ? nr.edge.name : '(none)';
        check(nr && got.includes(name.replace(/^(North|South)(east|west)? /, '')), `${name}: the nearest street is ${got}`);
        log(`  ${name}: nearest street "${got}" ${nr ? nr.dist.toFixed(0) + ' m' : ''}`);
    }
    const places = [['South Beach', 25.7800, -80.1320], ['Brickell', 25.7615, -80.1935], ['Downtown', 25.7745, -80.1925], ['Little Havana', 25.7690, -80.2140], ['Wynwood', 25.8010, -80.1990], ['Star Island', 25.7775, -80.1527], ['PortMiami', 25.7735, -80.1650], ['Watson Island', 25.7840, -80.1765]];
    for (const [name, lat, lon] of places) { const [x, z] = toGame(lat, lon), d = plan.districtNear(x, z); check(DISTRICTS[d] && DISTRICTS[d].name === name, `${name} is named ${DISTRICTS[d] && DISTRICTS[d].name}`); }
    log(`neighbourhoods: ${DISTRICTS.filter((d) => d.miami).map((d) => d.name).join(', ')}`);
    // a car's route from Brickell to Ocean Drive
    if (RouteSearch) {
        const [ax, az] = toGame(25.7640, -80.1915), [bx, bz] = toGame(25.7790, -80.1310);
        const q = new RouteSearch(plan);
        const ok = q.begin(ax, az, bx, bz, true, 0, -1) && q.step(200000) === 'done';
        check(ok, 'no route by car from Brickell to Ocean Drive');
        if (ok) {
            const pts = q.points([]);
            let len = 0, over = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
            const names = [];
            for (const p of pts) { const nr = plan.nearestRoad(p.x, p.z, 20); const n = nr && nr.edge.name; if (n && names[names.length - 1] !== n) names.push(n); if (n === 'MacArthur Causeway') over++; }
            check(over > 0, 'the route from Brickell to Ocean Drive does not take the MacArthur Causeway');
            log(`route Brickell -> Ocean Drive: ${(len / 1000).toFixed(1)} km, ${pts.length} points, by ${names.slice(0, 14).join(' > ')}`);
        }
    }
    // chunks
    const KEYS = ['boxes', 'plain', 'gables', 'trees', 'props', 'parked', 'msigns', 'containers'];
    for (const [name, lat, lon] of [['Downtown', 25.7745, -80.1890], ['Brickell', 25.7640, -80.1915], ['South Beach', 25.7790, -80.1310], ['Little Havana', 25.7655, -80.2165], ['PortMiami', 25.7765, -80.1720]]) {
        const [x, z] = toGame(lat, lon);
        const tot = Object.fromEntries(KEYS.map((k) => [k, 0]));
        let longest = 0, ids = [];
        for (let rep = 0; rep < 2; rep++) {
            const ids2 = [];
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                const ch = C.newChunk(Math.floor(x / 200) + di, Math.floor(z / 200) + dj);
                for (;;) { const a = performance.now(); const d = C.stepChunk(ch); if (rep) longest = Math.max(longest, performance.now() - a); if (d) break; }
                C.plantChunk(ch);
                if (!rep) for (const k of KEYS) tot[k] += (ch[k] || []).length;
                for (const b of ch.boxes) ids2.push(b.id);
            }
            if (rep) check(JSON.stringify(ids2) === JSON.stringify(ids), `${name}: building ids change when the chunks are built again`); else ids = ids2;
        }
        const named = new Set(); for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ch = C.newChunk(Math.floor(x / 200) + di, Math.floor(z / 200) + dj); while (!C.stepChunk(ch)); for (const s of ch.msigns || []) if (s.look < 2) named.add(s.text); }
        log(`${name}, 3 x 3 chunks: ${KEYS.map((k) => `${k} ${tot[k]}`).join(', ')}; longest step ${longest.toFixed(2)} ms; names e.g. ${[...named].slice(0, 6).join(', ')}`);
        check(tot.boxes > (name === 'PortMiami' ? 5 : 20), `${name}: almost no buildings`);
        check(longest < 8, `${name}: a step of building a chunk took ${longest.toFixed(1)} ms`);
    }
    if (arg('node', '0') === '1') { console.log(fails ? `[miami] ${fails} check(s) failed` : '[miami] all checks passed'); process.exit(fails ? 1 : 0); }
}

// ------------------------------------------------------------------ in the game
const require = createRequire(import.meta.url);
const playwright = require('playwright');
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
const quality = arg('quality', 'low');
const W = 960, H = 540;
const outDir = path.join(here, 'shots');
fs.mkdirSync(outDir, { recursive: true });
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required'] });
const kill = setTimeout(() => { console.error('[miami] timed out'); process.exit(3); }, Number(arg('minutes', 40)) * 60000);
try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const preset = { low: { resScale: 0.6, shadows: false, drawDistance: 700 }, high: { resScale: 1, shadows: true, drawDistance: 1400 } }[quality];
    await page.addInitScript((s) => {
        try {
            s.device = { v: 1, raw: 'test', name: 'test', kind: 'test', cores: 4, memory: 8, base: 3, tier: 3, ms: 5, why: [], chosen: {}, stepped: null };
            s.manual = { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, effects: true, autoRes: true };
            for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
            for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
        } catch (e) { /* ignore */ }
    }, { quality, ...preset, autoRes: false, weather: 'clear', traffic: 1, people: 1 });
    const problems = [];
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href, { timeout: 600000 });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    log(`${path.basename(html)} (${(fs.statSync(html).size / 1048576).toFixed(1)} MB), quality ${quality}: title after ${((Date.now() - t0) / 1000).toFixed(1)} s; build log ${await page.evaluate(() => window.__NH.world.buildLog.join(', '))}`);
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.click('#btn-play', { force: true, timeout: 300000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 600000 }); };
    const settle = async () => { for (let k = 0; k < 600; k++) { if (await page.evaluate(() => { const s = window.__NH.world.stream; return !s || s.idle; })) return; await waitFrames(2); } };
    const where = (lat, lon) => [-5063 + (lon + 80.232) * 100303.4, 6600 + (25.815 - lat) * 110784.4];

    // ---- the drive
    if (arg('drive', '1') === '1') {
        const [ax, az] = where(25.7600, -80.1925), [bx, bz] = where(25.7790, -80.1310);
        const start = await page.evaluate(([ax, az, bx, bz]) => {
            const g = window.__NH, plan = g.world.plan;
            g.noDraw = true;
            if (g.mode !== 'drive') g.enterVehicle(g.ownCar, true);
            const nr = plan.nearestRoad(ax, az, 200), e = nr.edge, A = plan.nodes[e.a], B = plan.nodes[e.b];
            // heading north along Brickell Avenue, in the right-hand lane
            let dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len; if (dz > 0) { dx = -dx; dz = -dz; }
            const x = nr.x - dz * 2.5, z = nr.z + dx * 2.5;
            g.world.focus(x, z); g.world.focus(null);
            g.vehicle.place(x, plan.roadHeightOnEdge(e, x, z), z, Math.atan2(dx, dz));
            g.hour = 11; g.settings.dayMinutes = 100000;
            // the autopilot: a point ahead on the GPS route, steering and pedals as keys would give them
            window.__pilot = (p, sp, yaw, pts, index) => {
                const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
                // (where the car is on the route, looked for over a stretch of it: the guidance's own index can lag after the car is put back)
                { let bd = 1e18; for (let k = Math.max(0, index - 3); k < Math.min(pts.length - 1, index + 40); k++) { const A = pts[k], B = pts[k + 1], ux = B.x - A.x, uz = B.z - A.z, l2 = ux * ux + uz * uz || 1; let t = ((p.x - A.x) * ux + (p.z - A.z) * uz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = (A.x + ux * t - p.x) ** 2 + (A.z + uz * t - p.z) ** 2; if (d < bd) { bd = d; index = k; } } }
                // the point to steer for: 6 m + 0.6 s ahead along the route
                // (in the right-hand lane: 2 m right of the route's line, so that a turn does not cut the corner)
                let i = index, need = 5 + sp * 0.5, ax0 = p.x, az0 = p.z, tx = pts[pts.length - 1].x, tz = pts[pts.length - 1].z;
                for (; i < pts.length - 1; i++) { const a0 = pts[i], b = pts[i + 1], l = Math.hypot(b.x - ax0, b.z - az0); if (l >= need) { const sl = Math.hypot(b.x - a0.x, b.z - a0.z) || 1, ux = (b.x - a0.x) / sl, uz = (b.z - a0.z) / sl; tx = ax0 + (b.x - ax0) * need / l - uz * 2; tz = az0 + (b.z - az0) * need / l + ux * 2; break; } need -= l; ax0 = b.x; az0 = b.z; }
                const err = wrap(Math.atan2(tx - p.x, tz - p.z) - yaw);
                // the sharpest turn coming up within 15 m + 2.4 s: slow for it in time
                let turn = 0, dist = 0, L = 15 + sp * 2.4, qx = p.x, qz = p.z;
                for (let k = index; k < pts.length - 1 && dist < L; k++) {
                    const b = pts[k + 1], l = Math.hypot(b.x - qx, b.z - qz);
                    if (l > 0.5) turn = Math.max(turn, Math.abs(wrap(Math.atan2(b.x - qx, b.z - qz) - yaw)) * (dist < 4 ? 0.6 : 1));
                    dist += l; qx = b.x; qz = b.z;
                }
                const want = turn > 1.0 ? 4.5 : turn > 0.6 ? 6.5 : turn > 0.3 ? 9 : 13;
                return { steer: Math.max(-1, Math.min(1, -err * 2.0)), throttle: sp < want ? 0.7 : 0, brake: sp > want + 1.2 ? Math.min(1, (sp - want) / 4) : 0, err };
            };
            const T = window.__drive = { log: [], names: [], districts: [], causeway: 0, arrived: false, maxOff: 0, t0: g.realTime, stuck: 0, lastP: null };
            const inp = g.input, poll = inp.poll.bind(inp);
            inp.poll = () => {
                poll();
                if (!T.on) return;
                const v = g.vehicle, nav = g.nav, pts = nav.path, s = inp.state;
                if (T.rail && v) {
                    // the rest of the way along the GPS route at 54 km/h, the car set on the ground every frame
                    const P = T.rail, dt = Math.min(0.1, g.rawDt || 1 / 60);
                    T.s += 15 * dt;
                    while (T.k < P.length - 2 && T.s > T.cum[T.k + 1]) T.k++;
                    const A = P[T.k], B = P[T.k + 1], l = T.cum[T.k + 1] - T.cum[T.k] || 1, f = Math.min(1, (T.s - T.cum[T.k]) / l);
                    const x = A.x + (B.x - A.x) * f, z = A.z + (B.z - A.z) * f, yaw = Math.atan2(B.x - A.x, B.z - A.z);
                    v.place(x, g.world.groundAt(x, z), z, yaw); v.vel.set(Math.sin(yaw) * 15, 0, Math.cos(yaw) * 15);
                    s.throttle = 0; s.brake = 0; s.steer = 0;
                    return;
                }
                if (!v || pts.length < 2) { s.throttle = 0; s.brake = 1; return; }
                const R = window.__pilot(v.pos, v.speed, v.yaw, pts, nav.index);
                (T.hist || (T.hist = [])).push([+g.realTime.toFixed(1), Math.round(v.pos.x), Math.round(v.pos.z), +(v.speed * 3.6).toFixed(0), +R.err.toFixed(2), +R.steer.toFixed(2), R.throttle, +R.brake.toFixed(2), nav.index, pts.length, g.nav.searching ? 1 : 0]); if (T.hist.length > 400) T.hist.splice(0, 200);
                s.steer = R.steer; s.throttle = R.throttle; s.brake = R.brake; s.handbrake = 0;
            };
            g.nav.setWaypoint(bx, bz, 'Ocean Drive');
            return { x: Math.round(x), z: Math.round(z), street: g.nav.streetAt(x, z) };
        }, [ax, az, bx, bz]);
        log(`drive: the car on ${start.street} at (${start.x}, ${start.z}), waypoint on Ocean Drive`);
        await page.waitForFunction(() => window.__NH.nav.path.length > 2 && !window.__NH.nav.searching, null, { timeout: 120000 });
        const route = await page.evaluate(() => {
            const g = window.__NH, plan = g.world.plan, pts = g.nav.path, names = [];
            let over = 0; for (const p of pts) { const nr = plan.nearestRoad(p.x, p.z, 20); const n = nr && nr.edge.name; if (n && names[names.length - 1] !== n) names.push(n); if (n === 'MacArthur Causeway') over++; }
            return { len: g.nav.total, n: pts.length, names, over };
        });
        log(`GPS route: ${(route.len / 1000).toFixed(1)} km, ${route.n} points: ${route.names.join(' > ')}`);
        check(route.over > 0, 'the GPS route does not take the MacArthur Causeway');
        await page.evaluate(() => { window.__drive.on = true; });
        const tDrive = Date.now();
        let railed = false;
        for (let k = 0; k < 2400; k++) {
            await page.waitForTimeout(500);
            const s = await page.evaluate(() => {
                const g = window.__NH, T = window.__drive;
                // (thrown out of the car in a crash: back in, back on the road)
                if (g.mode !== 'drive' || !g.vehicle) { (T.outWhy || (T.outWhy = [])).push([+g.realTime.toFixed(1), g.mode, g.vehicle ? g.vehicle.type : null, g.ownCar ? Math.round(g.ownCar.pos.x) + ',' + Math.round(g.ownCar.pos.z) : null]); g.enterVehicle(g.ownCar, true); if (!T.rail && g.resetVehicle) g.resetVehicle(); T.resets = (T.resets || 0) + 1; T.out = (T.out || 0) + 1; }
                if (!g.vehicle) return { left: 1e9, x: 0, z: 0, kmh: 0, t: g.realTime - T.t0, mode: g.mode, resets: T.resets || 0, st: '' };
                const v = g.vehicle, p = v.pos;
                const st = g.nav.streetAt(p.x, p.z), dn = g.world.districtName(p.x, p.z);
                if (st && T.names[T.names.length - 1] !== st) T.names.push(st);
                if (dn && T.districts[T.districts.length - 1] !== dn) T.districts.push(dn);
                if (st === 'MacArthur Causeway') T.causeway++;
                T.maxOff = Math.max(T.maxOff, g.nav.offDist || 0);
                const left = g.nav.target ? Math.hypot(g.nav.target.x - p.x, g.nav.target.z - p.z) : 0;
                // (a car that has not moved 2 m in 8 s of game time is put back on the road, as the game's reset key does)
                if (!T.rail && (!T.lastP || g.realTime - T.lastP.t > 10)) {
                    if (T.lastP && Math.hypot(p.x - T.lastP.x, p.z - T.lastP.z) < 8) { if (!T.firstHist) T.firstHist = T.hist.filter((_, i) => i % 15 === 0).slice(-20);
                        T.stuckAt = (T.stuckAt || []).concat([[Math.round(p.x), Math.round(p.z), g.nav.streetAt(p.x, p.z), (g.traffic ? g.traffic.agents : []).filter((a) => Math.hypot(a.x - p.x, a.z - p.z) < 12).length]]);
                        // put back on the route 15 m further on (a reset where it stands would leave it against the same thing)
                        const pts = g.nav.path; let i = Math.max(0, g.nav.index), need = 15, ax = p.x, az = p.z, done = false;
                        for (; i < pts.length - 1 && !done; i++) { const b = pts[i + 1], l = Math.hypot(b.x - ax, b.z - az); if (l >= need && l > 0.1) { const x = ax + (b.x - ax) * need / l, z = az + (b.z - az) * need / l; g.vehicle.place(x, g.world.groundAt(x, z), z, Math.atan2(b.x - ax, b.z - az)); done = true; } else { need -= l; ax = b.x; az = b.z; } }
                        if (!done) g.resetVehicle();
                        T.resets = (T.resets || 0) + 1; }
                    T.lastP = { x: p.x, z: p.z, t: g.realTime };
                }
                return { left, x: p.x, z: p.z, kmh: v.speed * 3.6, t: g.realTime - T.t0, mode: g.mode, resets: T.resets || 0, st };
            });
            if (!railed && s.t > Number(arg('physics', 70))) {
                railed = true;
                const r = await page.evaluate(() => {
                    const g = window.__NH, T = window.__drive, p = g.vehicle.pos, P = g.nav.path.slice();
                    T.cum = [0]; for (let i = 1; i < P.length; i++) T.cum.push(T.cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
                    let bd = 1e18, bk = 0, bs = 0;
                    for (let i = 0; i < P.length - 1; i++) { const A = P[i], B = P[i + 1], ux = B.x - A.x, uz = B.z - A.z, l2 = ux * ux + uz * uz || 1; let t = ((p.x - A.x) * ux + (p.z - A.z) * uz) / l2; t = Math.max(0, Math.min(1, t)); const d = (A.x + ux * t - p.x) ** 2 + (A.z + uz * t - p.z) ** 2; if (d < bd) { bd = d; bk = i; bs = T.cum[i] + t * Math.sqrt(l2); } }
                    T.k = bk; T.s = bs; T.rail = P; T.physicsKm = bs / 1000;
                    return { km: bs / 1000, total: T.cum[T.cum.length - 1] / 1000, resets: T.resets || 0 };
                });
                log(`  driven by the autopilot on the car's physics: ${r.km.toFixed(2)} km of the route's ${r.total.toFixed(2)} km (resets ${r.resets}); the rest along the route at 54 km/h`);
            }
            if (k % 10 === 0) log(`  ${s.t.toFixed(0)} s game time: ${Math.round(s.left)} m to go (straight line), ${s.kmh.toFixed(0)} km/h on ${s.st || '?'} (${Math.round(s.x)}, ${Math.round(s.z)}), resets ${s.resets}`);
            if (s.left < 40 || (Date.now() - tDrive) > Number(arg('drivemin', 30)) * 60000) break;
        }
        const d = await page.evaluate(() => { const g = window.__NH, T = window.__drive, p = (g.vehicle || g.ownCar).pos; T.on = false; g.noDraw = false; return { left: g.nav.target ? Math.hypot(g.nav.target.x - p.x, g.nav.target.z - p.z) : 0, names: T.names, districts: T.districts, causeway: T.causeway, t: g.realTime - T.t0, maxOff: T.maxOff, resets: T.resets || 0, out: T.out || 0, outWhy: (T.outWhy || []).slice(0, 12), stuckAt: T.stuckAt || [], firstHist: T.firstHist || [] }; });
        log(`drive: ${d.t.toFixed(0)} s of game time, ${Math.round(d.left)} m from Ocean Drive at the end, resets ${d.resets} (out of the car ${d.out}${d.out ? ': ' + JSON.stringify(d.outWhy) : ''}), furthest off the route ${d.maxOff.toFixed(0)} m`);
        log(`  districts passed: ${d.districts.join(' > ')}`);
        log(`  streets passed: ${d.names.join(' > ')}`);
        if (d.firstHist.length) log(`  before the first stop [t, x, z, km/h, err, steer, throttle, brake, index, points, searching]: ${JSON.stringify(d.firstHist)}`);
        if (d.stuckAt.length) log(`  stuck and put back on the road at: ${d.stuckAt.map((q) => `(${q[0]}, ${q[1]}) ${q[2]}, ${q[3]} cars near`).join('; ')}`);
        check(d.left < 60, `the car did not get to Ocean Drive (${Math.round(d.left)} m left)`);
        check(d.causeway > 0, 'the car did not drive over the MacArthur Causeway');
        check(d.districts.includes('South Beach') && d.districts.includes('Brickell'), 'the drive did not pass from Brickell to South Beach');
    }

    // ---- pictures
    if (arg('shots', '1') === '1') {
        await page.evaluate(() => { const g = window.__NH; g.noDraw = false; const h = document.getElementById('hud'); if (h) h.style.visibility = 'hidden'; for (const id of ['minimap', 'toasts', 'messages']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } });
        // name, street to stand on (or '' for a fixed spot), lat, lon, height, look towards lat, lon (with a street: the way along it nearest that), pitch
        const VIEWS = [
            ['oceandrive', 'Ocean Drive', 25.7790, -80.1310, 2.2, 25.7850, -80.1310, 0.0],
            ['brickell', 'Brickell Avenue', 25.7612, -80.1922, 2.2, 25.7700, -80.1900, 0.06],
            ['downtown_bay', '', 25.7885, -80.1825, 32, 25.7745, -80.1910, -0.04],
            ['littlehavana', 'Southwest 8th Street', 25.7658, -80.2175, 2.2, 25.7658, -80.2100, 0.0],
            ['wynwood', 'Northwest 2nd Avenue', 25.7990, -80.1993, 2.2, 25.8050, -80.1993, 0.0],
            ['causeway', 'MacArthur Causeway', 25.7811, -80.1720, 9, 25.7760, -80.1450, -0.03],
        ];
        const only = arg('only', '');
        for (const [name, street, lat, lon, hgt, tlat, tlon, pitch] of VIEWS) {
            for (const hour of [13, 22]) {
                const tag = `${name}_${hour === 13 ? 'day' : 'night'}`;
                if (only && !only.split(',').some((o) => tag.startsWith(o))) continue;
                const [x, z] = where(lat, lon), [tx, tz] = where(tlat, tlon);
                const info = await page.evaluate(([x, z, tx, tz, hgt, pitch, hour, street]) => {
                    const g = window.__NH, plan = g.world.plan;
                    let cx = x, cz = z, yaw = Math.atan2(tx - x, tz - z);
                    if (street) {
                        // on that street (its nearest stretch), in the right-hand lane, looking along it the way of the target
                        let best = null;
                        for (const e of plan.edges) { if (!e.miami || e.name !== street) continue; const A = plan.nodes[e.a], B = plan.nodes[e.b]; const d = Math.hypot((A.x + B.x) / 2 - x, (A.z + B.z) / 2 - z); if (!best || d < best.d) best = { e, A, B, d }; }
                        if (best) {
                            let { A, B } = best; if ((B.x - A.x) * (tx - x) + (B.z - A.z) * (tz - z) < 0) [A, B] = [B, A];
                            const l = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / l, uz = (B.z - A.z) / l;
                            cx = A.x + ux * l * 0.2 - uz * 2.5; cz = A.z + uz * l * 0.2 + ux * 2.5; yaw = Math.atan2(ux, uz);
                        }
                    }
                    // (the player's car 30 m behind the camera on the road: left in the bay, it would sink and the screen fade)
                    if (g.mode === 'drive' && g.vehicle) { const bx = cx - Math.sin(yaw) * 30, bz = cz - Math.cos(yaw) * 30; g.vehicle.place(bx, g.world.groundAt(bx, bz), bz, yaw); }
                    g.debugCam = { x: cx, y: Math.max(0, g.world.groundAt(cx, cz)) + hgt, z: cz, yaw, pitch };
                    g.hour = hour; g.settings.dayMinutes = 100000;
                    g.world.weather.setting = 'clear'; g.world.weather.set('clear', true);
                    return { street: g.nav.streetAt(cx, cz), district: g.world.districtName(cx, cz) };
                }, [x, z, tx, tz, hgt, pitch, hour, street]);
                await waitFrames(3); await settle(); await waitFrames(10);
                const file = path.join(outDir, `miami_${quality}_${tag}.jpg`);
                await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 600000 });
                const st = await page.evaluate(() => { const g = window.__NH, fs = window.__NH_frameStats, i = g.renderer.info; return { calls: fs ? fs.calls : i.render.calls, tris: fs ? fs.triangles : i.render.triangles }; });
                log(`picture ${path.basename(file)}: ${info.district}${info.street ? ', ' + info.street : ''}; draws ${st.calls}, triangles ${(st.tris / 1000).toFixed(0)}k`);
            }
        }
    }
    if (problems.length) { for (const p of problems.slice(0, 8)) console.log(`[miami] PROBLEM ${p.slice(0, 600)}`); check(false, `${problems.length} errors in the page`); }
} catch (e) {
    fails++;
    console.error('[miami] failed:', e.message);
} finally {
    clearTimeout(kill);
    await browser.close();
}
console.log(fails ? `[miami] ${fails} check(s) failed` : '[miami] all checks passed');
process.exit(fails ? 1 : 0);
