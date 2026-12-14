// The Mini edition (sbs-mini, src/core/edition.js): the map is the island alone, half of the things to do and 70 %
// of the missions and heists are left out, the settings are very low, and the memory is measured.
//
//   node web/build.mjs --mini && NH_HTML=web/dist/SBS-SandboxSimulator-Mini.html node web/test/mini.mjs [--secs 30]
//
// Checks:
//   1. the edition and its forced settings (very low, 0.5 resolution, 30 fps, no shadows, no workers but the car bodies')
//   2. map bounds: the planned land (WORLD), every road, every district, every map spot and activity inside the
//      island's bounds; no land outside them; the mainland, the Keys and the Miami quarter are sea or off the map;
//      a boat driven far out to sea is held at the edge
//   3. removed missions, heists, activities, systems and phone apps are absent (the mission list, the phone, the
//      maps' blips); the kept ones are there
//   4. kept ones start: the first story mission, a heist set-up, a race and a taxi rank of the map
//   5. the memory after --secs s of driving (JS heap: performance.memory and CDP; the tab's renderer process and
//      the whole browser: Linux /proc), printed
//   6. no page errors
// Exit code 1 on a failed check.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Mini.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --mini first`); process.exit(2); }
const SECS = Number(arg('secs', 30));

let failed = 0;
const ok = (cond, what, detail = '') => { console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${what}${detail ? ': ' + detail : ''}`); if (!cond) failed++; };

function procMem(rootPid) {
    const kids = new Map();
    for (const d of fs.readdirSync('/proc')) {
        if (!/^\d+$/.test(d)) continue;
        try { const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'); const pp = Number(st.slice(st.lastIndexOf(')') + 2).split(' ')[1]); if (!kids.has(pp)) kids.set(pp, []); kids.get(pp).push(Number(d)); } catch (e) { /* gone */ }
    }
    const out = { total: 0, renderer: 0, gpu: 0 };
    const stack = [rootPid];
    while (stack.length) {
        const p = stack.pop();
        try {
            const m = /VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${p}/status`, 'utf8'));
            const mb = m ? Number(m[1]) / 1024 : 0, cmd = fs.readFileSync(`/proc/${p}/cmdline`, 'utf8');
            out.total += mb;
            if (/--type=renderer/.test(cmd)) out.renderer += mb; else if (/--type=gpu-process/.test(cmd)) out.gpu += mb;
        } catch (e) { /* gone */ }
        for (const k of kids.get(p) || []) stack.push(k);
    }
    for (const k of Object.keys(out)) out[k] = Math.round(out[k]);
    return out;
}

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const pid = browser.process ? browser.process().pid : 0;
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));
// (settings seeded as a measured device of the highest tier: the Mini edition must still hold its own very low ones)
await page.addInitScript(SEED, seedFor('high', { resScale: 1, fpsCap: 60, traffic: 1, people: 1 }));
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
try {
    console.log(`[mini] ${path.basename(html)}`);
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    console.log(`  title screen reached in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

    // ---- 1. edition and settings
    console.log('1. edition and settings');
    const st = await page.evaluate(() => { const g = window.__NH, s = g.settings; return { ed: window.__NH_EDITION, q: s.quality, rs: s.resScale, fps: s.fpsCap, sh: s.shadows, dd: g.quality.drawDistance, hur: s.hurricanes, workers: g.threads ? JSON.stringify(g.threads.report ? g.threads.report() : {}) : '', tmax: g.traffic.max, pmax: g.peds.max }; });
    ok(st.ed === 'mini', 'window.__NH_EDITION is mini', st.ed);
    ok(st.q === 'verylow' && st.rs === 0.5 && st.fps === 30 && st.sh === false, 'very low, 0.5 resolution (round 15), 30 fps, no shadows (over seeded High settings)', `${st.q}, ${st.rs}, ${st.fps}, shadows ${st.sh}`);
    ok(st.dd <= 450, 'short draw distance', `${st.dd} m`);
    ok(st.hur === 'off', 'no hurricanes', st.hur);
    ok(st.tmax <= 30 && st.pmax <= 20, 'traffic and people caps', `${st.tmax} cars, ${st.pmax} people`);
    // (round 15: the car bodies alone are grown in a worker - on the main thread one is a 100-200 ms frame on a Celeron)
    ok(!/"traffic decisions":\{"mode":"worker"/.test(st.workers), 'no worker threads but the car bodies\'', st.workers.slice(0, 200));

    // ---- 2. map bounds
    console.log('2. map bounds');
    const mb = await page.evaluate(() => {
        const g = window.__NH, W = g.world, P = W.plan;
        const B = { x0: -2300, x1: 2300, z0: -1750, z1: 1750 };
        const inB = (x, z) => x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1;
        const WORLDsz = [P.hm.length];
        let nodesOut = 0, edgesOut = 0;
        for (const e of P.edges) { const a = P.nodes[e.a], b = P.nodes[e.b]; if (!inB(a.x, a.z) || !inB(b.x, b.z)) edgesOut++; }
        const dset = new Set(); for (const e of P.edges) dset.add(e.district);
        let landOut = 0, samples = 0;
        for (let x = -2950; x <= 2950; x += 50) for (let z = -2280; z <= 2420; z += 50) { if (inB(x, z)) continue; samples++; if (P.heightAt(x, z) > 0.3) landOut++; }
        const spotsOut = []; for (const [k, l] of Object.entries(W.content.spots)) for (const s of l) if (!inB(s.x, s.z)) spotsOut.push(k);
        const sites = g.activities.map ? g.activities.map.sites : [];
        const sitesOut = sites.filter((s) => !inB(s.x, s.z)).length;
        const far = [[0, -5000], [-4000, -4400], [5000, -2500], [-5063, 9000], [0, 4500]].map(([x, z]) => ({ x, z, land: W.onLand(x, z), h: +P.heightAt(x, z).toFixed(1) }));
        const starts = g.missions.list().map((m) => m.start).filter(Boolean);
        return { hm: WORLDsz[0], nodes: P.nodes.length, edges: P.edges.length, edgesOut, districts: [...dset].sort((a, b) => a - b), landOut, samples, spotsOut, sites: sites.length, sitesOut, far, startsOut: starts.filter((s) => !inB(s.x, s.z)).length, starts: starts.length };
    });
    ok(mb.hm < 2000000, 'the planned land is the island and its sea (height map cells)', `${mb.hm} (the full map has about 21 million)`);
    ok(mb.edges > 150 && mb.edgesOut === 0, 'every road inside the bounds', `${mb.edges} roads, ${mb.edgesOut} outside`);
    ok(mb.districts.every((d) => d < 8), 'only the island\'s districts', mb.districts.join(','));
    ok(mb.landOut === 0, 'no land outside the bounds', `${mb.landOut} of ${mb.samples} samples`);
    ok(mb.spotsOut.length === 0, 'every map spot inside the bounds', mb.spotsOut.slice(0, 5).join(','));
    ok(mb.sitesOut === 0, 'every activity site inside the bounds', `${mb.sites} sites`);
    ok(mb.far.every((f) => !f.land), 'the mainland, the Everglades, the Keys and Miami are not there', JSON.stringify(mb.far));
    ok(mb.starts > 5 && mb.startsOut === 0, 'every mission start inside the bounds', `${mb.starts} starts`);

    // ---- 3. removed and kept
    console.log('3. removed and kept');
    const rk = await page.evaluate(() => {
        const g = window.__NH, M = g.missions;
        const ids = [...M.defs.keys()];
        const tops = M.list().filter((m) => m.kind !== 'setup').map((m) => m.id);
        const apps = g.phone.apps.map((a) => a.id);
        const blips = []; try { if (g.activities.blips) g.activities.blips(blips); } catch (e) { blips.push({ cat: 'error ' + e.message }); }
        const cats = [...new Set(blips.map((b) => b.cat))];
        const kinds = [...new Set((g.activities.map ? g.activities.map.sites : []).map((s) => s.kind))];
        const sys = { venues: !!g.venues, social: !!g.social, everglades: !!g.everglades, four: !!g.four, crewHeists: !!g.heists, story: !!g.story, hunting: !!g.hunting, sidelife: !!g.sidelife, animals: !!g.animals, disasters: !!g.disasters, events: !!g.street, skills: !!g.skills, photo: !!g.photo };
        const keep = { stores: !!g.stores, police: !!g.police, gunshop: !!g.gunshop, garage: !!g.garage, phone: !!g.phone, traffic: !!g.traffic, peds: !!g.peds, crimes: !!g.crimes };
        // (round 15) more left out: the shops of clothes, properties and businesses, achievements, logos, spoken lines; guns; the helicopter; time and weather
        const sys15 = { style: !!g.style, property: !!g.property, achieve: !!g.achieve, clothLogos: !!g.clothLogos, voiceLines: !!g.voiceLines, glass: !!g.glass };
        const r15 = { sys15, heli: g.crimes && g.crimes.response ? g.crimes.response.heliMode : '?', weather: g.settings.weather, blood: g.settings.blood, music: g.settings.music, voices: g.settings.voices, logos: g.settings.logos };
        return { r15, ids, tops, apps, cats, kinds, sys, keep, cards: g.activities.cards.length, packages: g.activities.map ? g.activities.map.packages.length : 0, races: g.activities.races ? g.activities.races.length : -1 };
    });
    const REMOVED = ['greens_fees', 'grain_truth', 'covered_bridge', 'gull_race', 'harvest_moon', 'route27', 'route40', 'cr_halcyon', 'cr_reserve', 'f4_branch', 'f4_central', 'c1_marked', 'fin_meridian', 'fp_tunnel'];
    const KEPT = ['prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger', 'rooftop_exit', 'hard_shoulder', 'last_light', 'chop_classics', 'boardwalk_drop', 'hot_property', 'night_class', 'return_fire', 'glasshouse', 'sparkle', 'counting'];
    // (round 30, the owner: Mini keeps the missions, activities, blips and postcards that rounds 26 to 30 brought back; the
    // round 15 removal checks became checks that the round 15 core is still there and nothing is broken)
    ok(KEPT.every((id) => rk.ids.includes(id)), `the ${KEPT.length} round 15 missions and heists are there (more are kept, round 30)`, `${rk.tops.length}: ${rk.tops.join(',')}`);
    const GONE_APPS = ['uber', 'ubereats', 'instagram', 'photos', 'zillow', 'carvana', 'findmy', 'feed', 'story', 'crew', 'photo'];
    ok(GONE_APPS.every((a) => !rk.apps.includes(a)), 'removed phone apps absent', rk.apps.join(','));
    ok(['contacts', 'messages', 'bank'].every((a) => rk.apps.includes(a)), 'the phone\'s basics are there', rk.apps.join(','));
    ok(['map', 'radio', 'stats'].every((a) => !rk.apps.includes(a)), 'no map, radio or statistics app (round 15)', rk.apps.join(','));
    ok(Object.values(rk.r15.sys15).every((v) => !v), 'no clothes shops, properties, achievements, logos, spoken lines or glass (round 15)', JSON.stringify(rk.r15.sys15));
    ok(rk.r15.heli === 'off' && rk.r15.weather === 'clear' && rk.r15.blood === false && rk.r15.music === 0 && rk.r15.voices === 0 && rk.r15.logos === false, 'no helicopter, clear weather, no blood, music, voices or logos (round 15)', JSON.stringify(rk.r15));
    const GONE_CATS = ['sport', 'night', 'outdoors', 'hunting', 'encounter', 'air', 'boatrace', 'offroad', 'meet', 'package', 'card'];
    ok(!rk.cats.some((c) => /^error/.test(c)), 'the maps\' blips read without errors (activities kept, round 30)', rk.cats.join(','));
    ok(rk.kinds.length > 0 && rk.kinds.every((k) => typeof k === 'string' && !/^error/.test(k)), 'the kinds of activity read without errors (kept, round 30)', rk.kinds.join(','));
    console.log(`  info postcards ${rk.cards}, hidden packages ${rk.packages} (kept, round 30)`);
    ok(Object.entries(rk.sys).every(([k, v]) => k === 'skills' || !v), 'the heavy removed systems not installed (skills kept, round 30)', JSON.stringify(rk.sys));
    ok(Object.values(rk.keep).every((v) => v), 'core systems there (stores, police, gun shop, garage, phone, traffic, people, crimes)', JSON.stringify(rk.keep));

    // ---- play
    await page.evaluate(AUTOPILOT);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    const guns15 = await page.evaluate(() => { const g = window.__NH; return g.loadouts[g.who].all().filter(Boolean); });
    const GUNS15 = ['glock17', 'mp5', 'r870', 'm4a1', 'm249', 'm82', 'rpg7', 'm67'];
    ok(GUNS15.every((id) => guns15.includes(id)) && !guns15.includes('minigun') && guns15.filter((id) => !GUNS15.includes(id)).every((id) => /petrol|lighter|bottle|spray|pick|can/i.test(id)), 'one gun of each kind, no minigun (round 15)', guns15.join(','));

    // ---- 4. kept ones start
    console.log('4. kept ones start');
    const ks = await page.evaluate(() => {
        const g = window.__NH, M = g.missions, out = {};
        const tryStart = (id) => { try { const r = M.start(id, { force: true }); const cur = M.current && M.current.def.id; M.abort(); return r !== false && cur === id; } catch (e) { return 'error ' + e.message; } };
        out.prologue = tryStart('prologue');
        out.setup = tryStart('ch_boat');
        out.lastLight = tryStart('last_light');
        // a race and a taxi rank of the map's own, from the player's car
        const A = g.activities, MA = A.map;
        const site = (k) => MA && MA.sites.find((s) => s.kind === k);
        const run = (k) => {
            const s = site(k); if (!s) return 'none';
            try { window.__A.driveAt(s.x, s.z); MA.start(s); const c = A.current; const kind = c ? c.kind : null; if (A.endActivity) A.endActivity(''); return kind || 'not started'; } catch (e) { return 'error ' + e.message; }
        };
        out.sprint = run('sprint');
        out.taxi = run('taxi');
        out.ownRace = (() => { try { const r = A.races && A.races[0]; if (!r) return 'none'; window.__A.driveAt(r.start.x || 0, r.start.z || 0); A.startRace(r); const k = A.current ? A.current.kind : 'not started'; A.endActivity(''); return k; } catch (e) { return 'error ' + e.message; } })();
        return out;
    });
    ok(ks.prologue === true, 'the first story mission starts', String(ks.prologue));
    ok(ks.setup === true, 'a heist set-up starts', String(ks.setup));
    ok(ks.lastLight === true, 'the last mission (the ending) starts when forced', String(ks.lastLight));
    ok(ks.sprint === 'race', 'a street race of the map starts', String(ks.sprint));
    ok(ks.taxi !== 'none' && !/^error/.test(ks.taxi) && ks.taxi !== 'not started', 'a taxi rank starts a shift', String(ks.taxi));
    ok(ks.ownRace === 'race', 'one of the island\'s own races starts', String(ks.ownRace));

    // ---- the edge of the map: a boat far out is held
    const edge = await page.evaluate(async () => {
        const g = window.__NH;
        const v = g.vehicle || g.ownCar;
        if (!v) return { skipped: true };
        v.pos.x = 4000; v.pos.z = 0; v.vel.x = 30;
        await new Promise((r) => setTimeout(r, 1500));
        return { x: Math.round(g.vehicle ? g.vehicle.pos.x : g.player.pos.x), held: g.miniEdge ? g.miniEdge.held : -1 };
    });
    ok(edge.skipped || (edge.x <= 2700 && edge.held > 0), 'a vehicle past the edge is held at it', JSON.stringify(edge));

    // ---- 5. memory after driving
    console.log(`5. memory after ${SECS} s of driving`);
    await page.evaluate(() => { const g = window.__NH, A = window.__A; const p = g.playerPos(); A.driveAt(0, 600); A.auto = true; A.speed = 18; });
    const tEnd = Date.now() + SECS * 1000;
    while (Date.now() < tEnd) { await page.waitForTimeout(Math.min(10000, Math.max(100, tEnd - Date.now()))); await page.evaluate(() => { const g = window.__NH, A = window.__A; if (g.mode !== 'drive' || Math.abs(g.vehicle.speed) < 1) { const p = g.playerPos(); A.driveAt(p.x + 60, p.z + 60); } }); }
    const mem = await page.evaluate(() => { const g = window.__NH, m = performance.memory; return { heap: m ? Math.round(m.usedJSHeapSize / 1048576) : -1, traffic: g.traffic.agents.length, peds: g.peds.list ? g.peds.list.length : -1, gpu: g.gpuMem ? Math.round(g.gpuMem.report().total / 1048576) : -1 }; });
    const cm = await cdp.send('Performance.getMetrics'); const cg = (n) => Math.round(((cm.metrics.find((x) => x.name === n) || {}).value || 0) / 1048576);
    const pm = procMem(pid);
    console.log(`  MEMORY: JS heap ${mem.heap} MB (performance.memory), ${cg('JSHeapUsedSize')} MB used of ${cg('JSHeapTotalSize')} MB (CDP); renderer process (the game tab) ${pm.renderer} MB; GPU process (SwiftShader here) ${pm.gpu} MB; whole browser ${pm.total} MB; graphics ledger ${mem.gpu} MB; ${mem.traffic} cars, ${mem.peds} people`);
    ok(mem.traffic <= 30, 'traffic held at about 30 cars or fewer', String(mem.traffic));
} catch (e) {
    ok(false, 'the test ran to the end', String(e.message).split('\n')[0]);
} finally { await browser.close(); }
// ---- 6. page errors
console.log('6. page errors');
ok(errors.length === 0, 'no page errors', errors.slice(0, 3).join(' | '));
console.log(failed ? `[mini] FAILED (${failed})` : '[mini] passed');
process.exit(failed ? 1 : 0);
