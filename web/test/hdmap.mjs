// (HD map) The HD edition's bigger map (world/hd/): checks in node.js and in the browser.
//
//   node web/test/hdmap.mjs --node 1                       node.js only (no browser)
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/hdmap.mjs [--parts node,world,gps,life,map,save,drive]
//
// The file is opened with ?hd=1 (core/edition.js isHD(): the Full and lite files are HD with it, until the HD
// edition's own file is built), except where a part says otherwise.
//
//   node    the plan with HD on, in node.js: the 15 new districts exist with land, the new land adds 50 to 80 %
//           of land, every new district is reached by road from Downtown Core (one network: the Banyan Bridge
//           and the Sunrise Causeway join it to the Miami quarter), the airport has its runway's field, the
//           marina its canals, Tallow Lake is water; and every place of the map as it was (districts, roads,
//           activities, ramps, postcards, packages, stores, shops, side jobs, property) keeps its id and its
//           place in HD (planned again in a child node.js without HD and compared)
//   world   the game starts with ?hd=1; in each new district the land streams in (buildings and streets),
//           the district's name is shown
//   gps     the GPS routes from Downtown Miami into Orange Hollow and to Sawtooth Field, by road
//   life    traffic and people round the player in the new city and in the country
//   map     the full-screen map (M) and the minimap cover the new land; the new land's markers are on the map
//   save    an old save (made without HD) loads in HD where it was; a save made in Calle Verde loads there
//           after a reload; that save opened without HD starts at the usual spot without an error
//   drive   a car driven by its own physics on the Sunrise Motorway for 5 s
// Exit code 0 when every check passes.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const src = (p) => pathToFileURL(path.join(here, '..', 'src', p)).href;
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`[hdmap] FAIL ${msg}`); } else console.log(`[hdmap] ok   ${msg}`); };
const log = (m) => console.log(`[hdmap] ${m}`);

// ---------------------------------------------------------------- the digest (child process)
// node hdmap.mjs --digest out.json [--hd 1]: what the map plans, for the comparison of the node part
if (arg('digest', '')) {
    if (arg('hd', '0') === '1') globalThis.__NH_FORCE_HD = true;
    const P = await import(src('world/plan.js'));
    const { populate } = await import(src('world/lots.js'));
    const plan = new P.Plan(1); plan.build();
    const C = populate(plan, 1, {});
    const r1 = (v) => Math.round(v * 10) / 10;
    const D = {};
    D.districts = P.DISTRICTS.map((d) => [d.id, d.name, d.kind]);
    D.edges = plan.edges.map((e) => { const A = plan.nodes[e.a], B = plan.nodes[e.b]; return [e.id, r1(A.x), r1(A.z), r1(B.x), r1(B.z), e.cls]; });
    for (const k of Object.keys(C.spots)) D['spots.' + k] = (C.spots[k] || []).map((s) => [r1(s.x), r1(s.z), s.name || s.kind || '']);
    D.places = (C.places || []).map((p) => [p.name, r1(p.x), r1(p.z)]);
    const { planSites } = await import(src('game/actsites.js'));
    const S = planSites(plan, C, {});
    D.sites = S.sites.map((s) => [s.id, s.kind, r1(s.x), r1(s.z), s.name]);
    D.ramps = S.ramps.map((s) => [s.id, r1(s.x), r1(s.z)]);
    D.cards = S.cards.map((s) => [s.id, r1(s.x), r1(s.z)]);
    D.packages = S.packages.map((s) => [s.id, r1(s.x), r1(s.z)]);
    const ex = S.sites.map((s) => ({ x: s.x, z: s.z }));
    D.style = (await import(src('game/stylesites.js'))).planStyleSites(plan, { existing: ex }).map((s) => [s.id, r1(s.x), r1(s.z)]);
    D.stores = (await import(src('game/storesites.js'))).planStoreSites(plan, { existing: ex }).map((s) => [s.id, r1(s.x), r1(s.z)]);
    D.side = (await import(src('game/sidesites.js'))).planSide(plan, C, S.sites).map((s) => [s.id, s.kind, r1(s.x), r1(s.z)]);
    D.prop = (await import(src('game/propsites.js'))).planProperty(plan, C, { existing: ex, sites: S.sites }).map((s) => [s.id, r1(s.x), r1(s.z)]);
    fs.writeFileSync(arg('digest'), JSON.stringify(D));
    process.exit(0);
}

const parts = (arg('parts', arg('node', '') ? 'node' : 'node,world,gps,life,map,save,drive')).split(',');

// ---------------------------------------------------------------- node
if (parts.includes('node')) {
    globalThis.__NH_FORCE_HD = true;
    const P = await import(src('world/plan.js'));
    const t0 = Date.now();
    const plan = new P.Plan(1); plan.build();
    log(`plan with HD in ${((Date.now() - t0) / 1000).toFixed(1)} s; land km2 by county ${JSON.stringify(plan.countyAreas)}`);
    const HDD = P.DISTRICTS.filter((d) => d.hd);
    check(HDD.length === 15, `15 new districts (${HDD.map((d) => d.name).join(', ')})`);
    const area = new Map();
    for (let k = 0; k < plan.dmap.length; k++) { const d = plan.dmap[k]; if (d !== P.D.SEA && P.DISTRICTS[d].hd) area.set(d, (area.get(d) || 0) + 256); }
    let tot = 0;
    for (const d of HDD) { const a = (area.get(d.id) || 0) / 1e6; tot += a; check(a > 0.8, `${d.name} (${d.kind}): ${a.toFixed(2)} km2`); }
    const old = plan.countyAreas.reduce((a, b) => a + b, 0) - tot;
    check(tot / old > 0.5 && tot / old < 0.8, `the new land: ${tot.toFixed(1)} km2, +${Math.round(tot / old * 100)} % on the ${old.toFixed(1)} km2 there was`);
    // one network: from Downtown Core to every new district
    const adj = new Map();
    for (const e of plan.edges) { (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push(e.b); (adj.get(e.b) || adj.set(e.b, []).get(e.b)).push(e.a); }
    const start = plan.nodes.find((n) => n.district === 0 && n.edges.length >= 3).id, seen = new Uint8Array(plan.nodes.length), st = [start]; seen[start] = 1;
    while (st.length) { const v = st.pop(); for (const w of adj.get(v) || []) if (!seen[w]) { seen[w] = 1; st.push(w); } }
    const reached = new Set();
    for (const n of plan.nodes) if (seen[n.id]) reached.add(n.district);
    const hdNodes = plan.nodes.filter((n) => n.hd), hdSeen = hdNodes.filter((n) => seen[n.id]).length;
    check(hdNodes.length > 5000 && hdSeen / hdNodes.length > 0.99, `the new land's streets are one network with the rest: ${hdSeen} of ${hdNodes.length} junctions and bends reached from Downtown Core`);
    for (const d of HDD) check(reached.has(d.id), `${d.name} is reached by road from Downtown Core`);
    const links = plan.hdLinkList || [];
    check(links.length === 2, `the links to the Miami quarter: ${links.map((l) => `${l.name} ${l.len} m`).join(', ')}`);
    const hdE = plan.edges.filter((e) => e.hd);
    const km = hdE.reduce((a, e) => a + e.len, 0) / 1000;
    log(`the new land's roads: ${hdE.length} pieces, ${km.toFixed(0)} km, ${hdE.filter((e) => e.cls === P.ROAD.HIGHWAY.id).length} of motorway and parkway, ${hdE.filter((e) => e.causeway).length} on causeways over Coquina Sound`);
    check(km > 300, 'the new land has its own streets');
    check(hdE.some((e) => e.cls === P.ROAD.HIGHWAY.id && e.ew) && hdE.some((e) => e.cls === P.ROAD.HIGHWAY.id && !e.ew), 'the Sunrise Motorway (east-west) and the Palmetto Parkway (north-south)');
    check(hdE.some((e) => e.causeway), 'a causeway over Coquina Sound to Palmetto Beach');
    const A = P.HD_AIRPORT;
    check(plan.kind(A.x, A.z) === 'airport' && Math.abs(plan.heightRaw(A.x - 600, A.z) - plan.heightRaw(A.x + 600, A.z)) < 0.5, `Sawtooth Field: the runway's field is airport land and level (${plan.heightRaw(A.x - 600, A.z).toFixed(2)} / ${plan.heightRaw(A.x + 600, A.z).toFixed(2)} m)`);
    check(!hdE.some((e) => { const a = plan.nodes[e.a], b = plan.nodes[e.b]; const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2; return Math.abs(mx - A.x) < A.len / 2 && Math.abs(mz - A.z) < 40; }), 'no street crosses the runway');
    const hdCanals = (plan.canals || []).filter((c) => (P.DISTRICTS[plan.district((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2 - 45)] || {}).hd);
    check(hdCanals.length > 10, `Coquina Grove's finger canals: ${hdCanals.length}`);
    const { TALLOW_LAKE } = await import(src('world/hd/hdplan.js'));
    check(plan.heightRaw(TALLOW_LAKE.x, TALLOW_LAKE.z) < -2, `Tallow Lake is water (${plan.heightRaw(TALLOW_LAKE.x, TALLOW_LAKE.z).toFixed(1)} m)`);
    // the content: buildings and places on a chunk of each kind of new land
    const { populate } = await import(src('world/lots.js'));
    const C = populate(plan, 1, {});
    const spotsHD = Object.entries(C.spots).map(([k, l]) => [k, (l || []).filter((s) => s.z > 14300).length]).filter(([, n]) => n);
    log(`the new land's spots: ${spotsHD.map(([k, n]) => `${k} ${n}`).join(', ')}`);
    check(spotsHD.length >= 7, 'garages, gun shops, taxis, hospitals, police, boats and aircraft on the new land');
    // what stands on the chunk of 200 m at each new district's middle (built as the stream builds it)
    for (const d of HDD) {
        // (Tallow Lake's middle is the lake: its north shore, with the cabins)
        const sx = d.seed[0], sz = plan.heightRaw(d.seed[0], d.seed[1]) < 0 ? d.seed[1] - 520 : d.seed[1];
        const ch = C.newChunk(Math.floor(sx / 200), Math.floor(sz / 200));
        for (let k = 0; k < 2000 && !C.stepChunk(ch); k++);
        C.plantChunk(ch);
        const n = (l) => (l || []).length;
        log(`chunk at ${d.name}: ${n(ch.boxes)} buildings, ${n(ch.edges)} streets, ${n(ch.trees)} trees, ${n(ch.parked)} parked cars, ${n(ch.props)} props, ${n(ch.lights)} lights${ch.landmarks && ch.landmarks.cabins ? `, ${ch.landmarks.cabins.length} lake cabins` : ''}`);
        check(n(ch.boxes) + n(ch.trees) + n(ch.ground) > 0, `${d.name}'s land is built (buildings, trees, ground)`);
    }
    const { planHDSites } = await import(src('game/hdsites.js'));
    const HS = planHDSites(plan, C);
    log(`markers for the new land's things to do: ${HS.map((s) => `${s.id} ${s.name}`).join('; ')}`);
    check(HS.length >= 10 && new Set(HS.map((s) => s.kind)).size >= 8, `${HS.length} markers of ${new Set(HS.map((s) => s.kind)).size} kinds`);
    // every old place where it was
    const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'hdmap-'));
    const me = fileURLToPath(import.meta.url);
    execFileSync(process.execPath, [me, '--digest', path.join(tmp, 'a.json'), '--hd', '0'], { stdio: 'inherit' });
    execFileSync(process.execPath, [me, '--digest', path.join(tmp, 'b.json'), '--hd', '1'], { stdio: 'inherit' });
    const Da = JSON.parse(fs.readFileSync(path.join(tmp, 'a.json'))), Db = JSON.parse(fs.readFileSync(path.join(tmp, 'b.json')));
    for (const k of Object.keys(Da)) {
        const a = Da[k], b = Db[k] || [];
        let diff = 0; for (let i = 0; i < a.length; i++) if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) diff++;
        check(diff === 0 && b.length >= a.length, `${k}: the ${a.length} of the map as it was are in HD unchanged (${b.length - a.length} new)`);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
}

// ---------------------------------------------------------------- the browser
const bparts = parts.filter((p) => p !== 'node');
if (bparts.length) {
    const require = createRequire(import.meta.url);
    const playwright = require('playwright');
    const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
    if (!fs.existsSync(html)) { console.error(`${html} is missing`); process.exit(2); }
    const url = (hd) => pathToFileURL(html).href + (hd ? '?hd=1' : '');
    const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
    const kill = setTimeout(() => { console.error('[hdmap] timed out'); process.exit(3); }, Number(arg('minutes', 38)) * 60000);
    const errors = [];
    // (one browser context for every page: they share the saved games, as tabs of one browser do)
    const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
    const open = async (hd, fresh) => {
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(`${hd ? 'HD' : 'not HD'}: ${e.message}`));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(`${hd ? 'HD' : 'not HD'} console: ${m.text()}`); });
        if (fresh) await page.addInitScript(() => { try { if (!sessionStorage.getItem('hdmap.fresh')) { for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k); sessionStorage.setItem('hdmap.fresh', '1'); } } catch (e) { /* ignore */ } });
        await page.goto(url(hd), { timeout: 600000 });
        await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 250 });
        const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
        if (fatal) throw new Error(`start-up error screen: ${fatal}`);
        await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; });
        return page;
    };
    const play = async (page, cont) => {
        await page.evaluate((c) => document.getElementById(c ? 'btn-continue' : 'btn-play').click(), cont);
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000 });
        await page.evaluate(() => { const g = window.__NH; g.input.wantLock = false; });
    };
    const frames = (page, n) => page.evaluate((n) => new Promise((r) => { const g = window.__NH, f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 5)); t(); }), n);
    // (inCar: the player's own car taken there and the player in it: a save keeps where the car is)
    const goTo = (page, x, z, inCar = false) => page.evaluate(async ([x, z, inCar]) => {
        const g = window.__NH, w = g.world, plan = w.plan;
        const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 5)); t(); });
        if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); await frames(20); if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); }
        const nr = plan.nearestRoad(x, z, 500);
        const px = nr ? nr.x + 6 : x, pz = nr ? nr.z + 6 : z;
        if (inCar && g.ownCar) { g.enterVehicle(g.ownCar, true); await frames(5); g.vehicle.place(nr.x, w.groundAt(nr.x, nr.z, 1e9) + 0.3, nr.z, 0); g.vehicle.vel.set(0, 0, 0); }
        else g.player.place(px, w.groundAt(px, pz, 1e9), pz, 0);
        for (let k = 0; k < 400; k++) { await frames(2); if (!w.stream || w.stream.idle) break; }
        await frames(30);
        const P = g.playerPos();
        return { x: Math.round(P.x), z: Math.round(P.z), name: w.districtName(P.x, P.z) };
    }, [x, z, inCar]);
    try {
        let page = null;
        if (bparts.some((p) => ['world', 'gps', 'life', 'map', 'drive'].includes(p))) {
            const t0 = Date.now();
            page = await open(true, true);
            log(`title screen with ?hd=1 in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
            const info = await page.evaluate(() => { const g = window.__NH; return { hd: !!g.hdSites, z1: Math.round(g.world.plan.dH * 16 - 10480) }; });
            check(info.hd, `the game is HD with ?hd=1 (the map reaches z ${info.z1})`);
            await play(page, false);
        }
        const HDP = [
            ['Calle Verde', -5000, 15350], ['Lumen Yards', -3000, 15250], ['Banyan Financial District', -1050, 15150], ['Coquina Grove', 1500, 15500],
            ['Grove Village', 2200, 16450], ['Palmetto Beach', 5520, 16650], ['Brisa Park', -2300, 17250], ['Westwind', -5300, 16950],
            ['Sawtooth Field', -4300, 19100], ['Redbank Farms', -1500, 20600], ['Orange Hollow', 700, 18750], ['Sugarloaf Plains', 1000, 21600],
            ['Tallow Lake', 2650, 19300], ['Hammock Woods', 3400, 21700], ['Saltgrass Flats', -5400, 21700],
        ];
        if (bparts.includes('world')) {
            for (const [name, x, z] of HDP) {
                const at = await goTo(page, x, z);
                const c = await page.evaluate(([x, z]) => {
                    const g = window.__NH, w = g.world, st = w.stream;
                    const chunks = st ? [...st.chunks.values()].filter((r) => r.ch && r.state >= 2 && Math.hypot(r.cx - x, r.cz - z) < 500) : [];
                    let boxes = 0, parked = 0; for (const r of chunks) { boxes += (r.ch.boxes || []).length; parked += (r.ch.parked || []).length; }
                    return { chunks: chunks.length, boxes, parked, calls: g.renderer.info.render.calls };
                }, [at.x, at.z]);
                check(at.name === name && c.chunks > 0, `${name}: the district's name at (${at.x}, ${at.z}) is "${at.name}"; ${c.chunks} chunks near, ${c.boxes} buildings, ${c.parked} parked cars`);
            }
        }
        if (bparts.includes('gps')) {
            for (const [to, x, z] of [['Orange Hollow', 700, 18750], ['Sawtooth Field', -4300, 18900], ['Palmetto Beach', 5520, 16300]]) {
                await goTo(page, -1860, 9190);         // Downtown Miami
                const r = await page.evaluate(async ([x, z]) => {
                    const g = window.__NH, net = g.net;
                    g.nav.setWaypoint(x, z, 'test', {});
                    for (let k = 0; k < 400; k++) { if ((g.nav.path || []).length >= 2 && g.nav.distance > 1000) break; await new Promise((r) => setTimeout(r, 50)); }
                    const P = g.playerPos(), a = net.nearestNode(P.x, P.z), b = net.nearestNode(x, z), p = net.route(a, b, 90000) || [];
                    const last = p.length ? net.nodes[p[p.length - 1]] : null;
                    return { d: Math.round(g.nav.distance || 0), turns: (g.nav.path || []).length, n: p.length, end: last ? Math.round(Math.hypot(last.x - x, last.z - z)) : -1 };
                }, [x, z]);
                check(r.d > 3000 && r.n > 20 && r.end >= 0 && r.end < 500, `the GPS routes from Downtown Miami to ${to}: ${(r.d / 1000).toFixed(1)} km by road, ${r.n} junctions, ends ${r.end} m from it`);
                await page.evaluate(() => window.__NH.nav.clear && window.__NH.nav.clear());
            }
        }
        if (bparts.includes('life')) {
            for (const [name, x, z] of [['Banyan Financial District', -1050, 15150], ['Calle Verde', -5000, 15350], ['Orange Hollow', 700, 18750]]) {
                await goTo(page, x, z);
                await frames(page, 240);
                const l = await page.evaluate(() => {
                    const g = window.__NH, P = g.playerPos();
                    return { tr: g.traffic ? g.traffic.agents.filter((a) => Math.hypot(a.x - P.x, a.z - P.z) < 400).length : -1, pd: g.peds ? g.peds.list.filter((p) => Math.hypot(p.x - P.x, p.z - P.z) < 300).length : -1 };
                });
                check(l.tr > 0 && l.pd > 0, `${name}: ${l.tr} traffic cars within 400 m, ${l.pd} people within 300 m`);
            }
            const st = await page.evaluate(() => { const g = window.__NH; const s = g.stores ? g.stores.sites.filter((q) => q.z > 14300) : []; return { n: s.length, chains: [...new Set(s.map((q) => q.chain))].join(' ') }; });
            check(st.n >= 10, `stores of the chains on the new land: ${st.n} (${st.chains})`);
            const ac = await page.evaluate(() => { const g = window.__NH, M = g.activities && g.activities.map; const s = M ? M.sites.filter((q) => q.z > 14300) : []; return { n: s.length, kinds: [...new Set(s.map((q) => q.kind))].length }; });
            check(ac.n >= 40, `the map's things to do on the new land: ${ac.n} places of ${ac.kinds} kinds`);
        }
        if (bparts.includes('map')) {
            const m = await page.evaluate(() => {
                const g = window.__NH, M = g.ui.maps, mc = M.mapCanvas;
                const [px, py] = M.toMap(700, 18750);
                const c = mc.getContext('2d').getImageData(Math.round(px), Math.round(py), 1, 1).data;
                const [sx, sy] = M.toMap(0, 22800);
                const s = mc.getContext('2d').getImageData(Math.round(sx), Math.round(sy), 1, 1).data;
                return { w: mc.width, h: mc.height, px: Math.round(px), py: Math.round(py), land: [...c].slice(0, 3), sea: [...s].slice(0, 3), hdBlips: g.hdSites ? g.hdSites.list.length : 0 };
            });
            check(m.py > 0 && m.py < m.h && m.land.join() !== m.sea.join(), `the map's picture covers the new land: Orange Hollow at (${m.px}, ${m.py}) of ${m.w} x ${m.h}, colour ${m.land} (the sea there: ${m.sea})`);
            await goTo(page, 700, 18750);
            await page.keyboard.press('KeyM');
            await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 120000 });
            await page.waitForTimeout(800);
            const big = await page.evaluate(() => { const M = window.__NH.ui.maps; const b = (M.state && M.state.blips) || []; return { full: document.getElementById('pause').classList.contains('fullmap'), hd: b.filter((q) => q.cat === 'hd').length, near: b.filter((q) => q.z > 14300).length }; });
            check(big.full && big.hd >= 10, `the full-screen map (M) opens on the new land with its ${big.hd} new markers (${big.near} places in all there)`);
            await page.keyboard.press('KeyM');
            await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
        }
        if (bparts.includes('drive')) {
            const r = await page.evaluate(async () => {
                const g = window.__NH, w = g.world, plan = w.plan;
                const frames = (n) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? r() : setTimeout(t, 5)); t(); });
                const z = plan.GRIDZ || (-10395 + 45 * Math.round((16965 + 10395) / 45));
                const nr = plan.nearestRoad(-3000, z, 100);
                const car = g.ownCar; if (g.mode !== 'drive' && car) g.enterVehicle(car, true);
                await frames(10);
                const v = g.vehicle; v.place(nr.x, plan.roadHeightOnEdge(nr.edge, nr.x, nr.z) + 0.3, nr.z + 1.8, Math.PI / 2); v.vel.set(15, 0, 0);
                for (let k = 0; k < 300; k++) { await frames(2); if (!w.stream || w.stream.idle) break; }
                const t0 = g.realTime, x0 = v.group.position.x; let minY = 99;
                g.autopilotKeys = true;
                for (let k = 0; k < 900 && g.realTime - t0 < 5; k++) {
                    const p = v.group.position, tgt = plan.nearestRoad(p.x + 30, p.z, 60);
                    const want = tgt ? Math.atan2(tgt.x + 30 - p.x, tgt.z + 1.8 - p.z) : Math.PI / 2;
                    let d = want - v.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
                    const K = g.input.keys; K.delete('KeyA'); K.delete('KeyD'); if (-d > 0.03) K.add('KeyD'); else if (-d < -0.03) K.add('KeyA'); if (v.speed < 24) K.add('KeyW'); else K.delete('KeyW');
                    await frames(1);
                    minY = Math.min(minY, p.y - w.groundAt(p.x, p.z));
                }
                for (const k of ['KeyW', 'KeyA', 'KeyD']) g.input.keys.delete(k);
                const p = v.group.position;
                return { moved: Math.round(p.x - x0), road: plan.nearestRoad(p.x, p.z, 30) ? 1 : 0, name: w.districtName(p.x, p.z), minY: Math.round(minY * 10) / 10 };
            });
            check(r.moved > 30 && r.road, `a car on the Sunrise Motorway by its own physics: ${r.moved} m in 5 s, still on the road (${r.name})`);
        }
        if (page) await page.close();
        if (bparts.includes('save')) {
            // an old save (made without HD) loads in HD where it was
            let p1 = await open(false, true);
            await play(p1, false);
            const oldAt = await goTo(p1, 1500, -2600, true);           // (Foundry Row's streets: the map as it was)
            await p1.keyboard.press('Escape');
            await p1.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
            await p1.click('#pausemenu button[data-act="save"]', { force: true, timeout: 60000 });
            await p1.waitForFunction(() => /saved/i.test(document.getElementById('pausenote').textContent), null, { timeout: 60000 });
            const saveCtx = p1.context();
            await p1.close();
            void saveCtx;
            let p2 = await open(true, false);
            await play(p2, true);
            const back = await p2.evaluate(() => { const P = window.__NH.playerPos(); return { x: Math.round(P.x), z: Math.round(P.z), hd: !!window.__NH.hdSites }; });
            check(back.hd && Math.hypot(back.x - oldAt.x, back.z - oldAt.z) < 60, `a save made without HD at (${oldAt.x}, ${oldAt.z}) loads in HD at (${back.x}, ${back.z})`);
            // a save in Calle Verde, the page reloaded, Continue
            const at = await goTo(p2, -5000, 15350, true);
            await p2.keyboard.press('Escape');
            await p2.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
            await p2.click('#pausemenu button[data-act="save"]', { force: true, timeout: 60000 });
            await p2.waitForFunction(() => /saved/i.test(document.getElementById('pausenote').textContent), null, { timeout: 60000 });
            await p2.reload({ timeout: 600000 });
            await p2.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000 });
            await play(p2, true);
            await frames(p2, 30);
            const b2 = await p2.evaluate(() => { const g = window.__NH, P = g.playerPos(); return { x: Math.round(P.x), z: Math.round(P.z), name: g.world.districtName(P.x, P.z) }; });
            check(Math.hypot(b2.x - at.x, b2.z - at.z) < 60 && b2.name === 'Calle Verde', `a save made in Calle Verde (${at.x}, ${at.z}) loads there after a reload: (${b2.x}, ${b2.z}), ${b2.name}`);
            await p2.close();
            // that save without HD: the usual start, no error
            const p3 = await open(false, false);
            await play(p3, true);
            await frames(p3, 30);
            const b3 = await p3.evaluate(() => { const g = window.__NH, P = g.playerPos(); return { x: Math.round(P.x), z: Math.round(P.z), land: g.world.onLand(P.x, P.z) }; });
            check(b3.z < 14200 && b3.land, `the HD save opened without HD starts on the map there is: (${b3.x}, ${b3.z})`);
            await p3.close();
        }
    } catch (e) {
        console.log(`[hdmap] FAIL ${e.stack || e}`);
        fails++;
    } finally {
        clearTimeout(kill);
        await browser.close();
    }
    check(errors.length === 0, `no errors on the page (${errors.slice(0, 4).join(' | ')})`);
}
log(fails ? `${fails} check(s) failed` : 'all checks passed');
process.exit(fails ? 1 : 0);
