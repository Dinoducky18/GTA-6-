// How packed the map is with things to do: every place the maps show (game.blips(),
// as the big map gets them when the game has just started) counted per square kilometre
// over the whole land, by county. The scene is not drawn (game.noDraw), so the game's own
// code runs at full speed.
//
//   node web/build.mjs --lite && node web/test/activitymap.mjs [--strict 1] [--play 1] [--json out.json]
//
//   --strict 1   fail (exit code 1) when a land square is empty, or a county is under its
//                target (3 a km2 in Meridian, 2 in Brightwater, 1 in Cedar Fork)
//   --cost 1     draw calls with the new markers and without, and their script time
//   --kinds a,b  with --play: only these kinds
//   --play 1     also play one of each new kind of activity through (activities_map.js:
//                start, objective, result) and check money and saved best times
//
// A square counts as land when at least a fifth of it is land above the sea; its county is
// the county of most of its land. What is counted: every blip but the player's own
// things (waypoint, objective, the player's car, other characters), the police and
// passing witnesses.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const strict = arg('strict', '0') === '1', play = arg('play', '0') === '1', cost = arg('cost', '0') === '1', jsonOut = arg('json', '');
const log = (...a) => console.log('[activitymap]', ...a);
const problems = [];
const deadline = setTimeout(() => { console.error('[activitymap] timed out'); process.exit(3); }, 40 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}\n${e.stack || ''}`));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push(`network request: ${r.url()}`); });
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    await page.evaluate(() => { const g = window.__NH; g.noDraw = true; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    log(`title screen after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    await page.evaluate(() => { const g = window.__NH; g.input.wantLock = false; g.hour = 12; });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 400000 }); };
    await waitFrames(30);

    const res = await page.evaluate(() => {
        const g = window.__NH, plan = g.world.plan;
        const W = { x0: -6800, z0: -10480, x1: 6800, z1: 14200 };     // (z1 was 1600 before the Florida Keys, 6000 with them; it reaches past the Miami quarter south of them now: world/plan.js WORLD)
        g._blipT = -1;
        const blips = g.blips().slice();
        const skip = new Set(['waypoint', 'objective', 'mycar', 'cast', 'police', 'witness']);
        const nx = Math.ceil((W.x1 - W.x0) / 1000), nz = Math.ceil((W.z1 - W.z0) / 1000);
        const cells = [];
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
            const per = [0, 0, 0, 0]; let land = 0, n = 0;
            for (let b = 0; b < 10; b++) for (let a = 0; a < 10; a++) {
                const x = W.x0 + i * 1000 + 50 + a * 100, z = W.z0 + j * 1000 + 50 + b * 100;
                n++;
                if (x > W.x1 || z > W.z1 || plan.heightRaw(x, z) < 0.2) continue;
                const c = plan.county(x, z);
                if (c < 0) continue;
                land++; per[c]++;
            }
            const county = per.indexOf(Math.max(...per));
            cells.push({ i, j, land: land / n, county, count: 0, kinds: {} });
        }
        const cats = {};
        let counted = 0;
        for (const b of blips) {
            if (skip.has(b.cat)) continue;
            const i = Math.floor((b.x - W.x0) / 1000), j = Math.floor((b.z - W.z0) / 1000);
            if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
            const c = cells[j * nx + i];
            c.count++; counted++;
            c.kinds[b.cat] = (c.kinds[b.cat] || 0) + 1;
            cats[b.cat] = (cats[b.cat] || 0) + 1;
        }
        const out = [0, 1, 2, 3].map((k) => ({ county: k, cells: 0, area: 0, markers: 0, empty: 0, emptyList: [] }));
        for (const c of cells) {
            if (c.land < 0.2) continue;
            const o = out[c.county];
            o.cells++; o.area += c.land; o.markers += c.count;
            if (!c.count) { o.empty++; if (o.emptyList.length < 40) o.emptyList.push(`${-6800 + c.i * 1000 + 500},${-10480 + c.j * 1000 + 500}`); }
        }
        // the thinnest squares of each county (fewest per km2 of land)
        for (const o of out) {
            const mine = cells.filter((c) => c.land >= 0.2 && c.county === o.county);
            o.min = mine.length ? Math.min(...mine.map((c) => c.count)) : 0;
            o.under = mine.filter((c) => c.count < [3, 2, 1, 2][o.county] * Math.min(1, c.land + 0.2)).length;
        }
        return { total: blips.length, counted, cats, counties: out, names: ['Meridian', 'Brightwater', 'Cedar Fork', 'the Keys'] };
    });
    log(`blips on the map: ${res.total}, counted ${res.counted}`);
    log(`by kind: ${Object.entries(res.cats).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
    const target = [3, 2, 1, 2];
    console.log('| County | land squares | markers | per km2 | empty squares | squares under target | fewest in a square |');
    console.log('| --- | --- | --- | --- | --- | --- | --- |');
    for (const o of res.counties) {
        const per = o.markers / Math.max(1, o.area);
        console.log(`| ${res.names[o.county]} | ${o.cells} | ${o.markers} | ${per.toFixed(2)} | ${o.empty} | ${o.under} | ${o.min} |`);
        if (o.empty) log(`${res.names[o.county]} empty squares (centres): ${o.emptyList.join(' ')}`);
        if (strict && o.empty) problems.push(`${o.empty} empty land squares in ${res.names[o.county]}`);
        if (strict && per < target[o.county]) problems.push(`${res.names[o.county]}: ${per.toFixed(2)} a km2, under ${target[o.county]}`);
    }
    if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(res, null, 1));

    if (play) {
        const kinds = await page.evaluate(() => { const M = window.__NH.activities && window.__NH.activities.map; return M && M.testKinds ? M.testKinds() : null; });
        if (!kinds) problems.push('no activities_map selfTest');
        const only = arg('kinds', '');
        for (const k of (kinds || []).filter((q) => !only || only.split(',').includes(q))) {
            const r = await page.evaluate((kind) => window.__NH.activities.map.selfTest(kind), k);
            const mem = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0));
            log(`play ${k}: ${r.ok ? 'ok' : 'FAIL'} ${r.note || ''} (heap ${mem} MB)`);
            if (!r.ok) problems.push(`play ${k}: ${r.note || 'failed'}`);
        }
        const saved = await page.evaluate(() => { const p = window.__NH.progress; return { acts: Object.keys(p.acts || {}).length, packages: (p.packages || []).length, races: Object.keys(p.races).filter((k) => k[0] === 'm').length }; });
        log(`saved progress: ${JSON.stringify(saved)}`);
        if (!only && (!saved.acts || !saved.packages || !saved.races)) problems.push(`progress not kept: ${JSON.stringify(saved)}`);
    }

    if (cost) {
        // What the new markers cost: draw calls with them and without (the scene drawn at
        // Low, 640 x 360, at three places: a city street, a suburb, the country), and the
        // script time of their frame update and of the maps' list of places.
        await page.setViewportSize({ width: 480, height: 270 });
        const spots = [['city', -2700, -1250], ['suburb', -5150, -2300], ['country', 3500, -6300]];
        const rows = [];
        for (const [name, x, z] of spots) {
            const r = await page.evaluate(async ({ x, z, draw }) => {
                const g = window.__NH, M = g.activities.map, a = g.activities;
                const frames = (n) => new Promise((res) => { const f0 = g.stats.frames, t0 = performance.now(); const t = () => (g.stats.frames >= f0 + n || performance.now() - t0 > 60000 ? res() : setTimeout(t, 10)); t(); });
                if (a.current) a.endActivity();
                const nr = g.world.plan.nearestRoad(x, z, 500), s = g.laneSpot(nr.edge, nr.t);
                if (g.mode !== 'drive' && g.ownCar) g.enterVehicle(g.ownCar, true);
                g.vehicle.place(s.x, g.world.groundAt(s.x, s.z), s.z, s.yaw); g.vehicle.vel.set(0, 0, 0);
                M.nearT = 0;
                await frames(40);
                // (drawn at one place only: software drawing on a shared machine is slow and large)
                let withM = -1, without = -1;
                if (draw) {
                    g.noDraw = false;
                    await frames(12);
                    const calls = async (on) => { M.group.visible = on; await frames(3); let n = 0; for (let k = 0; k < 6; k++) { await frames(1); n += (window.__NH_frameStats || g.renderer.info.render).calls; } return n / 6; };
                    withM = await calls(true); without = await calls(false);
                    M.group.visible = true;
                    g.noDraw = true;
                }
                // the draw calls the new markers can add here: one per instanced mesh with something in it (two for the ramps' two materials)
                const meshes = [M.rings, M.beams, M.boxMesh, M.cardMesh].filter((m) => m.count > 0).length + (M.rampMesh.count > 0 ? 2 : 0);
                const inst = { rings: M.rings.count, beams: M.beams.count, ramps: M.rampMesh.count, packages: M.boxMesh.count, cards: M.cardMesh.count, meshes };
                // script time: the update (with its refresh four times a second), the blips
                const P = g.playerPos();
                let t0 = performance.now();
                for (let k = 0; k < 400; k++) { if (k % 15 === 0) M.nearT = 0; M.update(1 / 60); }
                const upd = (performance.now() - t0) / 400;
                t0 = performance.now();
                for (let k = 0; k < 40; k++) M.refresh(P);
                const ref = (performance.now() - t0) / 40;
                t0 = performance.now();
                for (let k = 0; k < 40; k++) { g._blipT = -1; g.blips(); }
                const bl = (performance.now() - t0) / 40;
                return { withM, without, inst, upd, ref, bl, progs: g.renderer.info.programs.length };
            }, { x, z, draw: name === 'city' });
            rows.push([name, r]);
        }
        console.log('| Place | frame draw calls with the new markers / without | draw calls they can add here | instances (rings, beams, ramps, packages, postcards) | update ms a frame | refresh ms (4 a second) | blips ms (10 a second) |');
        console.log('| --- | --- | --- | --- | --- | --- | --- |');
        for (const [n, r] of rows) console.log(`| ${n} | ${r.withM >= 0 ? `${r.withM.toFixed(1)} / ${r.without.toFixed(1)}` : 'not drawn'} | ${r.inst.meshes} | ${r.inst.rings}, ${r.inst.beams}, ${r.inst.ramps}, ${r.inst.packages}, ${r.inst.cards} | ${r.upd.toFixed(3)} | ${r.ref.toFixed(3)} | ${r.bl.toFixed(3)} |`);
        log(`shader programs: ${rows.map(([n, r]) => `${n} ${r.progs}`).join(', ')}`);
        if (rows.length > 1 && rows[rows.length - 1][1].progs !== rows[0][1].progs) problems.push(`shader programs changed in play: ${rows.map(([, r]) => r.progs).join(' -> ')}`);
    }
} catch (e) {
    problems.push(`exception: ${e.stack || e}`);
} finally {
    clearTimeout(deadline);
    await browser.close();
}
if (problems.length) { console.log('[activitymap] problems:'); for (const p of problems) console.log('  -', p); code = 1; }
else log('all checks passed');
process.exit(code);
