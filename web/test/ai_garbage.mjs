// Round 20 (AI): the garbage the AI makes a frame, by V8's sampling allocation profiler (collected objects included).
//
//   NH_HTML=<file> node web/test/ai_garbage.mjs [--secs 45] [--quality medium] [--scene drive|corner] [--top 12]
//
// drive: the player's car drives itself through downtown (as web/test/allocprof.mjs does); corner: the player stands on a
// busy downtown corner. Every sample is given to the module whose function allocated ("self"), and to the AI system it
// was allocated under ("under": everything made while Traffic.update, Peds.update ... or anything they call is running,
// the road network's and the world's helpers included). Printed in KB a frame, with the functions that allocate most
// inside the AI's modules. Exit code 1 on a page error.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'medium'), secs = Number(arg('secs', 45)), scene = arg('scene', 'drive'), top = Number(arg('top', 12));
// the modules of the page, by the line each begins at (web/build.mjs writes "// ---- <module> ----" before each)
const lines = fs.readFileSync(html, 'utf8').split('\n');
const starts = [];
for (let i = 0; i < lines.length; i++) { const m = /^\/\/ ---- (.+) ----$/.exec(lines[i]); if (m) starts.push([i, m[1]]); }
const moduleAt = (line) => { let lo = 0, hi = starts.length - 1, r = '(page)'; while (lo <= hi) { const mid = (lo + hi) >> 1; if (starts[mid][0] <= line) { r = starts[mid][1]; lo = mid + 1; } else hi = mid - 1; } return r; };
const SYSTEMS = { 'ai/traffic.js': 'traffic', 'ai/peds.js': 'people on the street', 'ai/police.js': 'police', 'ai/officers.js': 'officers', 'ai/director.js': 'ai director', 'ai/worker/client.js': 'traffic', 'world/animals/animals.js': 'animals', 'game/people.js': 'figures (game/people.js)' };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[ai_garbage] page error', e.message); code = 1; });
    await page.addInitScript(SEED, seedFor(quality));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(AUTOPILOT);
    await page.evaluate(() => { window.__NH.noDraw = true; });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await page.evaluate((scene) => {
        const g = window.__NH, plan = g.world.plan;
        let best = null, bb = -1;
        for (const n of plan.nodes) { if (!n.junction || !n.signal || plan.district(n.x, n.z) !== 0) continue; if (n.edges.length > bb) { bb = n.edges.length; best = n; } }
        g.hour = 12.5;
        if (g.weapons && g.weapons.damagePlayer) g.weapons.damagePlayer = () => {};
        if (scene === 'corner') { window.__A.auto = false; if (g.mode === 'drive') g.exitVehicle(true); g.player.place(best.x + 9, g.world.groundAt(best.x + 9, best.z + 9, 1e9), best.z + 9, 0); }
        else { const s = g.laneSpot(plan.edges[best.edges[0]], 0.5), v = g.vehicle; if (v) { v.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, s.yaw); v.vel.set(0, 0, 0); } }
    }, scene);
    await page.waitForTimeout(15000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const f0 = await page.evaluate(() => window.__NH.stats.frames);
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await page.waitForTimeout(secs * 1000);
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    const st = await page.evaluate(() => { const g = window.__NH; return { frames: g.stats.frames, cars: g.traffic.agents.length, peds: g.peds.list.length }; });
    const frames = st.frames - f0;
    const self = new Map(), under = new Map(), fn = new Map();
    let total = 0;
    const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
    const walk = (n, owner) => {
        const mod = moduleAt(n.callFrame.lineNumber);
        const own = owner || SYSTEMS[mod] || null;
        if (n.selfSize) {
            total += n.selfSize; add(self, mod, n.selfSize);
            if (own) add(under, own, n.selfSize);
            if (own) add(fn, `${own}: ${n.callFrame.functionName || '(anonymous)'} (${mod})`, n.selfSize);
        }
        for (const ch of n.children || []) walk(ch, own);
    };
    walk(profile.head, null);
    const kb = (v) => (v / frames / 1024).toFixed(1);
    console.log(`[ai_garbage] ${path.basename(html)}, ${quality}, ${scene}: ${frames} frames in ${secs} s, ${st.cars} cars, ${st.peds} people; ${kb(total)} KB allocated a frame in all`);
    console.log('[ai_garbage] under each system (KB a frame, everything it calls included):');
    for (const [k, v] of [...under.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${kb(v).padStart(7)}  ${k}`);
    console.log('[ai_garbage] by the AI module whose own function allocated (KB a frame):');
    for (const [k, v] of [...self.entries()].filter(([k]) => k.startsWith('ai/')).sort((a, b) => b[1] - a[1])) console.log(`  ${kb(v).padStart(7)}  ${k}`);
    console.log(`[ai_garbage] the functions that allocate most under the traffic, the people on the street, the police and the director:`);
    for (const [k, v] of [...fn.entries()].filter(([k]) => /^(traffic|people on the street|police|ai director|officers)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(`  ${kb(v).padStart(7)}  ${k}`);
    const out = arg('json', '');
    if (out) fs.writeFileSync(out, JSON.stringify({ frames, total, under: Object.fromEntries(under), self: Object.fromEntries(self) }));
} catch (e) { console.error('[ai_garbage] failed:', e.stack || e.message); code = 1; } finally { await browser.close(); }
process.exit(code);
