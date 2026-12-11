// What it costs the main thread to make a car a soft body, counted as work done.
//
//   node web/build.mjs --lite && node web/test/softbody_cost.mjs [kinds=8] [rounds=2]
//   NH_HTML=web/dist/NeonHarbor.html node web/test/softbody_cost.mjs
//
// One car of each kind is put next to the player's and promoted, then taken away again,
// several rounds over (the first round is the first time the game sees each kind). For
// every promotion it counts, on the main thread:
//   - whether the vehicle was built there (the node-and-beam body, for its cage's
//     geometry: about 100 nodes and 550 beams (round 18; it was about 180 and 1,260)),
//   - ground heights sampled for the patch under the body, and bytes posted to the worker,
//   - the most vertices of the car's mesh bound to the cage within one frame,
// and how long the solver took to answer: frames until the body is there, and the longest
// run of frames in which the solver made no tick (while it builds a kind of vehicle in
// one go, every soft body stands still: the player's car among them).
// Times are printed too (the 'soft body' and 'vehicle visuals' parts of the frame, from
// core/perf.js), as the median and the lowest of the samples beside the worst: on a
// machine that is busy with other work only the lowest means much.
//
// Exit code 1 on a page error, if a vehicle is built on the main thread, if more than
// 4,000 vertices are bound in one frame, or if the solver settles more than half of a
// new kind of vehicle in one go.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'NeonHarbor-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const nKinds = +process.argv[2] || 8, rounds = +process.argv[3] || 2;

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
const deadline = setTimeout(() => { console.error('[cost] timed out'); process.exit(3); }, 9 * 60 * 1000);
const LONG = 400000;
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[cost] page error', e.message); code = 1; });
    // (settings seeded at start-up: fine here because this test never reloads the page)
    await page.addInitScript(() => {
        try { localStorage.setItem('neonharbor.settings.v1', JSON.stringify({ softBody: true, weather: 'clear' })); } catch (e) { /* the game copes */ }
    });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: LONG });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: LONG }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.vehicle && window.__NH.vehicle._soft && window.__NH.vehicle._soft.handle.ready, null, { timeout: LONG });
    await page.evaluate(() => {
        const g = window.__NH, S = g.soft, host = S.host, P = g.perf;
        g.noDraw = true;
        // (the game sets quality, traffic and people by the device on a first start, whatever was seeded)
        g.settings.traffic = 0; g.settings.people = 0;
        if (g.traffic) g.traffic.agents.length = 0;
        host.cap = 3;                 // the player's car and the one being measured (and one to spare)
        const T = window.__T = { cur: null, lastKey: -1, still: 0 };
        // ground heights sampled, bytes posted
        const height = host.env.height;
        host.env.height = (x, z, y) => { if (T.cur) T.cur.heights++; return height(x, z, y); };
        const size = (o) => {
            if (o === null || o === undefined) return 0;
            if (ArrayBuffer.isView(o)) return o.byteLength;
            if (typeof o === 'string') return o.length;
            if (typeof o !== 'object') return 8;
            let n = 0;
            for (const k in o) n += size(o[k]);
            return n;
        };
        if (host.worker) {
            const post = host.worker.postMessage.bind(host.worker);
            host.worker.postMessage = (m, t) => { if (T.cur && T.cur.stage !== 'done') T.cur.posted += size(m.cmds); return post(m, t); };
        }
        const bound = (car) => { const sb = car.softBind; if (!sb) return 0; if (sb.done === undefined || sb.done) return sb.list.reduce((a, s) => a + s.base.length / 3, 0); let n = sb.vert; for (let i = 0; i < sb.mesh; i++) n += sb.list[i].base.length / 3; return n; };
        // the frame's own 'soft body' and 'vehicle visuals' time, read just before the profiler clears them
        const frame = P.frame.bind(P);
        P.frame = (...a) => {
            const c = T.cur;
            if (c && c.stage !== 'done') {
                const sb = P.cur[P.id('soft body')], vv = P.cur[P.id('vehicle visuals')];
                if (c.stage === 'ask') {
                    // (a kind the solver has to build first is promoted some frames after it is asked for)
                    c.asked++;
                    if (c.car._soft) { c.softBody = sb; c.stage = 'wait'; c.built = S.metas ? S.metas.size - c.metas0 : 0; } else if (sb > c.softBodyAsk) c.softBodyAsk = sb;
                } else if (c.stage === 'idle') { c.sb.push(sb); c.vv.push(vv); } else if (c.stage === 'wait') {
                    c.frames++;
                    c.sb.push(sb); c.vv.push(vv);
                    if (sb > c.softBodyAfter) c.softBodyAfter = sb;
                    if (vv > c.visualsAfter) c.visualsAfter = vv;
                    const st = c.car._soft;
                    if (c.readyFrames < 0 && st && st.handle.ready) c.readyFrames = c.frames;
                    const b = bound(c.car);
                    if (b - c.boundSoFar > c.boundMost) c.boundMost = b - c.boundSoFar;
                    c.boundSoFar = b; c.vertices = c.car.softBind ? c.car.softBind.list.reduce((x, s) => x + s.base.length / 3, 0) : 0;
                    if (c.readyFrames >= 0) c.after++;
                }
                // frames in a row without a tick of the solver
                const key = host.stats.simTime;
                if (key !== T.lastKey) { T.lastKey = key; T.still = 0; } else if (++T.still > c.still) c.still = T.still;
            }
            frame(...a);
        };
    });
    // one Car of each of these kinds, if the build has it (the classes, then models of the catalogue)
    const list = await page.evaluate((n) => {
        const g = window.__NH;
        const names = ['saloon', 'hatch', 'suv', 'pickup', 'van', 'super', 'police', 'bus', 'civic', 'eclass', 'mustang', 'p911', 'rav4', 'wrangler', 'silverado', 'sprinter', 'vwbus', 'ambulance', 'boxtruck',
            'semi', 'schoolbus', 'limo', 'mini', 'gtr', 'huracan', 'hummer', 'cybertruck', 'firetruck', 'coach', 'corolla'];
        const out = [];
        for (const k of names) { if (out.length >= n) break; try { const c = g.spawnCar(k, g.vehicle.pos.x, g.vehicle.pos.z + 400, 0, {}); g.removeVehicle(c); out.push(k); } catch (e) { /* not a kind of this build */ } }
        return out;
    }, nKinds);
    // for comparison: the longest run of frames without a solver tick while nothing is being promoted (a busy
    // machine starves the worker whatever the game does)
    await page.evaluate(() => { const T = window.__T; T.cur = { stage: 'idle', still: 0, frames: 0, sb: [], vv: [] }; T.still = 0; T.lastKey = window.__NH.soft.host.stats.simTime; });
    const f0 = await page.evaluate(() => window.__NH.stats.frames);
    await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + 90, { timeout: LONG });
    const idle = await page.evaluate(() => { const T = window.__T, c = T.cur, med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1] || 0; T.cur = null; return { still: c.still, sb: med(c.sb), vv: med(c.vv) }; });
    const results = [];
    for (let round = 0; round < rounds; round++) {
        for (const kind of list) {
            // a car beside the player's; the hook's next pass is brought forward to now
            await page.evaluate((kind) => {
                const g = window.__NH, T = window.__T, me = g.vehicle, S = g.soft;
                me.controls.handbrake = 1;
                const x = me.pos.x + Math.cos(me.yaw) * 7, z = me.pos.z - Math.sin(me.yaw) * 7;
                if (g.parked) g.parked.clearAround(x, z, 8);
                const car = g.spawnCar(kind, x, z, me.yaw, {});
                car.controls.handbrake = 1;
                T.cur = { kind, stage: 'ask', asked: 0, softBody: 0, softBodyAsk: 0, softBodyAfter: 0, visualsAfter: 0, frames: 0, readyFrames: -1, after: 0, still: 0, heights: 0, posted: 0, built: 0, metas0: S.metas ? S.metas.size : 0, boundMost: 0, boundSoFar: 0, vertices: 0, sb: [], vv: [], car };
                T.still = 0; T.lastKey = S.host.stats.simTime;
                // (the pass runs four times a second: every frame here, so that the count of frames is the solver's time)
                T.tick = setInterval(() => { if (T.cur && T.cur.stage === 'ask') S.timer = 0; }, 4);
                S.timer = 0;
            }, kind);
            // the body is there and the mesh is bound (or was never asked to be)
            await page.waitForFunction(() => { const c = window.__T.cur, sb = c.car.softBind; return c.after >= 6 && (!sb || sb.done === undefined || sb.done || !c.car.bindCage); }, null, { timeout: LONG });
            const row = await page.evaluate(() => { const g = window.__NH, T = window.__T, c = T.cur; clearInterval(T.tick); c.stage = 'done'; g.removeVehicle(c.car); g.soft.timer = 0; const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1] || 0; const { car, sb, vv, ...rest } = c; void car; rest.sbMed = med(sb); rest.vvMed = med(vv); return rest; });
            await page.waitForFunction(() => window.__NH.soft.cars.length === 1, null, { timeout: LONG });
            row.round = round;
            results.push(row);
        }
    }
    const info = await page.evaluate(() => { const h = window.__NH.soft.host; return { mode: h.mode, settled: h.stats.settled, settledMost: h.stats.settledMost }; });
    const ms = (v) => v.toFixed(1).padStart(6);
    console.log(`[cost] ${path.basename(html)}: solver on the ${info.mode}; ${list.length} kinds, ${rounds} rounds (round 0 is each kind's first time)`);
    console.log('[cost] kind       round  built on the  heights  bytes    most vertices bound  frames: asked to  promoted to  solver    ms: soft body  soft body  visuals');
    console.log('[cost]                   main thread   sampled  posted   in one frame (of)    promoted          body there   stopped       promotion  after      after');
    for (const r of results) console.log(`[cost] ${r.kind.padEnd(10)} ${r.round}      ${r.built ? 'YES' : 'no '}           ${String(r.heights).padStart(5)}  ${String(r.posted).padStart(7)}  ${String(r.boundMost).padStart(6)} (${String(r.vertices).padStart(5)})       ${String(r.asked).padStart(4)}              ${String(r.readyFrames).padStart(3)}          ${String(r.still).padStart(3)}           ${ms(r.softBody)}     ${ms(r.softBodyAfter)}   ${ms(r.visualsAfter)}`);
    const stat = (rows, key) => { const a = rows.map((r) => r[key] || 0).sort((x, y) => x - y); return a.length ? { min: a[0], med: a[Math.floor(a.length / 2)], max: a[a.length - 1] } : { min: 0, med: 0, max: 0 }; };
    const line = (name, rows, key, unit = '') => { const s = stat(rows, key); console.log(`[cost] ${name.padEnd(58)} median ${s.med.toFixed(unit ? 1 : 0)}${unit}, lowest ${s.min.toFixed(unit ? 1 : 0)}${unit}, most ${s.max.toFixed(unit ? 1 : 0)}${unit}`); return s; };
    const first = results.filter((r) => r.round === 0), later = results.filter((r) => r.round > 0);
    const built = results.filter((r) => r.built).length;
    console.log(`[cost] vehicles built on the main thread: ${built} of ${results.length} promotions`);
    line('ground heights sampled per promotion', results, 'heights');
    line('bytes posted to the worker per promotion', results, 'posted');
    const bm = line('most vertices bound to the cage in one frame', results, 'boundMost');
    line("frames from asking to promotion, a kind's first time", first, 'asked');
    line('frames from asking to promotion, a kind seen before', later, 'asked');
    const st1 = line("frames in a row without a solver tick, a kind's first time", first, 'still');
    const st2 = line('frames in a row without a solver tick, a kind seen before', later, 'still');
    line("'soft body' in the promotion's frame, first time", first, 'softBody', ' ms');
    line("'soft body' in the promotion's frame, seen before", later, 'softBody', ' ms');
    line("worst 'soft body' frame in the frames after", results, 'softBodyAfter', ' ms');
    line("worst 'vehicle visuals' frame in the frames after", results, 'visualsAfter', ' ms');
    line("usual 'soft body' frame while the mesh is being bound", results, 'sbMed', ' ms');
    line("usual 'vehicle visuals' frame while the mesh is being bound", results, 'vvMed', ' ms');
    console.log(`[cost] (with no promotion going on, over 90 frames: usual 'soft body' frame ${idle.sb.toFixed(1)} ms, usual 'vehicle visuals' frame ${idle.vv.toFixed(1)} ms, ${idle.still} frames in a row without a solver tick; a busy machine starves the worker)`);
    void st1; void st2;
    if (built) { console.log('[cost] FAILED: a vehicle was built on the main thread'); code = 1; }
    if (bm.max > 4000) { console.log('[cost] FAILED: more than 4,000 vertices bound in one frame'); code = 1; }
    // the solver's own count: how many of a new kind's 240 settling ticks it did in one go (no body in play gets a tick meanwhile)
    if (info.settledMost === undefined) console.log("[cost] settling a new kind: this build does all 240 ticks inside the 'create' command (from its code)");
    else {
        console.log(`[cost] settling a new kind: ${info.settled} ticks, at most ${info.settledMost} of them in one go`);
        if (info.settledMost > 120) { console.log('[cost] FAILED: the solver settles more than half of a new kind in one go'); code = 1; }
    }
} catch (e) {
    console.error('[cost] failed:', e.message.split('\n')[0]); code = 1;
} finally {
    await browser.close();
    clearTimeout(deadline);
}
process.exit(code);
