// The stutter when a car crashes ("the game stutters for a second when you crash").
//
//   node web/build.mjs --lite && node web/test/crash_hitch.mjs [low|ultra ...]
//   NH_HTML=<build> NH_SCEN=wall60,wall120,parked,traffic,pole NH_JSON=out.json node web/test/crash_hitch.mjs low ultra
//
// For each quality a fresh game (so the first crash of the session is a first), drawn small but drawn (a shader
// program is made the first time something new is drawn, and that is only seen with drawing on), soft bodies on as
// the game starts. The player's car is driven at 60 or 120 km/h into a wall, into a parked car, into a traffic car
// and into a lamp post; the first crash of the session is the 60 km/h wall, and the 60 km/h wall is driven again at
// the end (a later crash). From two frames before the impact to about 1.5 s after it, each frame's script time (the
// game's own work: this machine has no graphics card, so frame rates mean nothing; the time the picture takes is
// listed apart as "draw"), the parts of the game that took it (core/perf.js laps), the shader programs compiled in
// that frame, the memory taken.
//
// Target: no frame over 50 ms of script time because of a crash, and no shader program compiled in a crash.
// Exit code 1 when a crash frame is over 50 ms or compiles a program, on a page error.

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const QUALITIES = process.argv.slice(2).filter((a) => !a.startsWith('-'));
if (!QUALITIES.length) QUALITIES.push('low', 'ultra');
const SCEN = (process.env.NH_SCEN || 'wall60,wall120,parked,traffic,pole,wall60again').split(',');
const LIMIT = 50;
const LONG = 900000;
const deadline = setTimeout(() => { console.error('[crash_hitch] timed out'); process.exit(3); }, (+process.env.NH_TIMEOUT_MIN || 150) * 60000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const problems = [];
const results = [];
const probeSrc = fs.readFileSync(path.join(here, 'lib', 'ground_probe.js'), 'utf8');

for (const q of QUALITIES) {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => problems.push(`${q}: page error ${e.message}`));
    await page.addInitScript(([quality]) => {
        try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality, resScale: 0.35, autoRes: false, softBody: true, traffic: 1, people: 1, tuned: 1, manual: { quality: true, resScale: true }, weather: 'clear' })); } catch (e) { /* the game copes */ }
    }, [q]);
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: LONG });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: LONG });
    const waitFor = (fn, arg) => page.waitForFunction(fn, arg, { timeout: LONG });
    const frames = () => page.evaluate(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await waitFor((f) => window.__NH.stats.frames >= f, f0 + n); };
    await waitFrames(30);
    await page.evaluate(install);
    await page.evaluate(probeSrc);
    for (const sc of SCEN) {
        const ok = await page.evaluate((sc) => window.__C.setup(sc), sc);
        if (!ok) { console.log(`[crash_hitch] ${q} ${sc}: no place found, skipped`); continue; }
        // (the car is settled and its soft body ready; a second more for the land round it to be built)
        await waitFor(() => window.__C.ready());
        await waitFrames(20);
        await page.evaluate(() => window.__C.go());
        await waitFor(() => window.__C.done());
        const r = await page.evaluate(() => window.__C.result());
        r.q = q; r.sc = sc;
        // ("the cars lean": once it has come to rest, how the wrecked car stands: roll and pitch against the ground
        // under its wheels, test/lib/ground_probe.js)
        await page.waitForFunction(() => { const v = window.__C.car; window.__C.still = v.speed < 0.25 ? (window.__C.still || 0) + 1 : 0; return window.__C.still > 20 || window.__NH.realTime - window.__C.rec.t0 > 20; }, null, { timeout: LONG, polling: 100 });
        r.rest = await page.evaluate(() => { const m = window.__G.measure(window.__C.car); return { roll: +m.roll.toFixed(2), pitch: +m.pitch.toFixed(2), low: +m.low.toFixed(3), wheels: (window.__C.car.wheels || []).map((w) => +(w.lean || 0).toFixed(2)) }; });
        results.push(r);
        const w = r.worst;
        console.log(`[crash_hitch] ${q} ${sc}${r.first ? ' (first crash of the session)' : ''}: impact ${r.impact ? r.impact.toFixed(1) : '-'} m/s at ${r.speed} km/h; ${r.n} frames from the impact; longest script ${w.script.toFixed(1)} ms (frame +${w.k}: ${w.parts}); draw at most ${r.maxDraw.toFixed(0)} ms; ${r.programs} shader program(s) compiled${r.progNames.length ? ' [' + r.progNames.join('; ') + ']' : ''}; frames over ${LIMIT} ms: ${r.over}; driving before it: median ${r.before.median.toFixed(1)} ms, longest ${r.before.max.toFixed(1)} ms; memory ${r.heapKB} kB; at rest after it: roll ${r.rest.roll} deg, pitch ${r.rest.pitch} deg, wheels leaning ${r.rest.wheels.join('/')} rad`);
    }
    await page.close();
}

console.log('\n[crash_hitch] | quality | crash | longest script frame (ms) | what took it | driving before: median / longest (ms) | programs compiled | roll / pitch at rest (deg) |');
for (const r of results) console.log(`[crash_hitch] | ${r.q} | ${r.sc}${r.first ? ' (first)' : ''} | ${r.worst.script.toFixed(1)} | ${r.worst.parts} | ${r.before.median.toFixed(1)} / ${r.before.max.toFixed(1)} | ${r.programs} | ${r.rest.roll} / ${r.rest.pitch} |`);
if (process.env.NH_JSON) fs.writeFileSync(process.env.NH_JSON, JSON.stringify(results, null, 1));
// (a frame of this machine costs 25 to 60 ms of script without any crash: a crash frame counts against the limit when it is
// over 50 ms and more than 10 ms over the longest frame of the drive just before it)
const bad = results.filter((r) => (r.worst.script > LIMIT && r.worst.script > r.before.max + 10) || r.programs > 0);
// (round 12 target: no crash frame over twice the median frame of the drive just before it)
for (const r of results) r.ratio = r.before.median > 0 ? r.worst.script / r.before.median : 0;
const over2x = results.filter((r) => r.ratio > 2);
console.log('[crash_hitch] round 12: | quality | crash | longest crash frame (ms) | median before (ms) | ratio | 2nd longest (ms) |');
for (const r of results) { const s2 = r.scripts.slice().sort((a, b) => b - a); console.log(`[crash_hitch] r12 | ${r.q} | ${r.sc}${r.first ? ' (first)' : ''} | ${r.worst.script.toFixed(1)} | ${r.before.median.toFixed(1)} | ${r.ratio.toFixed(2)} | ${(s2[1] || 0).toFixed(1)} |`); }
console.log(`[crash_hitch] round 12: ${over2x.length} of ${results.length} crashes have a frame over 2x the median frame before`);
if (problems.length) console.log('[crash_hitch] problems:\n' + problems.slice(0, 8).join('\n'));
console.log(`[crash_hitch] ${results.length} crashes, ${bad.length} over the limit (${LIMIT} ms of script in a frame, or a shader compiled)`);
await browser.close();
clearTimeout(deadline);
process.exit(bad.length || over2x.length || problems.length ? 1 : 0);

// ---------------------------------------------------------------------- the page's side
function install() {
    const g = window.__NH, P = g.perf;
    g.settings.people = 0;
    const C = window.__C = { car: null, drive: null, rec: null, crashes: 0, target: null };
    const poll = g.input.poll.bind(g.input);
    g.input.poll = () => { poll(); if (C.drive) Object.assign(g.input.state, C.drive(g.vehicle)); };
    // each frame: the parts of the frame (copied before the profiler clears them), the programs, the memory
    const info = g.renderer.info;
    const pf = P.frame.bind(P);
    P.frame = (interval, script, renderer, playing) => {
        if (C.rec && !C.rec.done) {
            const R = C.rec, parts = [];
            for (let i = 0; i < P.names.length; i++) if (P.cur[i] > 0.4) parts.push([P.names[i], +P.cur[i].toFixed(1)]);
            parts.sort((a, b) => b[1] - a[1]);
            const draw = P.cur[P.index.get('draw')] || 0;
            const progs = info.programs.length;
            const heap = performance.memory ? performance.memory.usedJSHeapSize : 0;
            R.frames.push({ script, draw, parts: parts.filter((p) => p[0] !== 'draw').slice(0, 5), progs, heap, crashed: C.crashes, speed: g.vehicle ? g.vehicle.speed : 0, t: g.realTime });
            if (R.hit < 0 && C.crashes > 0) R.hit = R.frames.length - 1;
            if (R.hit >= 0 && R.frames.length - R.hit > 50 && g.realTime - R.frames[R.hit].t > 1.5) R.done = true;
            if (g.realTime - R.t0 > 30) R.done = true;
        }
        return pf(interval, script, renderer, playing);
    };
    // the crash itself, however it comes: a car's crash, a parked car hit, a prop knocked down
    const oc = g.onCrash.bind(g), op = g.onProp.bind(g), opk = g.onParkedHit.bind(g);
    g.onCrash = (car, impact, ...a) => { if (car === g.vehicle && impact > 2) { C.crashes++; C.impact = Math.max(C.impact || 0, impact); } return oc(car, impact, ...a); };
    g.onProp = (col, speed, car) => { if (car === g.vehicle) { C.crashes++; C.impact = Math.max(C.impact || 0, speed); } return op(col, speed, car); };
    g.onParkedHit = (pc, car) => { if (car === g.vehicle) { C.crashes++; } return opk(pc, car); };
    C.firstDone = false;
    const plan = g.world.plan;
    // a straight, level stretch of road away from the water near the start (as test/crashlook.mjs)
    C.road = () => {
        if (C.roads) return C.roads;
        const s0 = g.playerPos();
        const list = [];
        for (const e of plan.edges) {
            if (Math.hypot(plan.nodes[e.a].x - s0.x, plan.nodes[e.a].z - s0.z) > 900) continue;
            for (const dir of [1, -1]) {
                const s = g.laneSpot(dir > 0 ? e : { ...e, a: e.b, b: e.a }, 0.5);
                const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
                let ok = true, y = g.world.groundAt(s.x, s.z);
                const y0 = y;
                for (let d = -15; d <= 140 && ok; d += 5) {
                    const x = s.x + dx * d, z = s.z + dz * d, h = g.world.groundAt(x, z), nr = plan.nearestRoad(x, z, 14);
                    if (!nr || nr.dist > 9 || h < 2.5 || Math.abs(h - y) > 0.3 || Math.abs(h - y0) > 1.5 || g.world.waterLevelAt(x, z) > h - 1) ok = false;
                    y = h;
                }
                if (ok) list.push({ x: s.x, y: y0, z: s.z, yaw: s.yaw, dx, dz, d: Math.hypot(s.x - s0.x, s.z - s0.z) });
            }
        }
        list.sort((p, q) => p.d - q.d);
        return (C.roads = list);
    };
    const clearLine = (x, z, dx, dz, from, to, keep) => {
        for (let d = from; d <= to; d += 5) {
            const px = x + dx * d, pz = z + dz * d;
            if (g.parked) g.parked.near(px, pz, 8, (c) => { if (c !== keep && Math.hypot(c.x - px, c.z - pz) < 6) g.parked.hide(c); });
            for (const c of g.world.colliders.query(px, pz, 6)) if (c !== keep && c.breakable && Math.hypot(c.x - px, c.z - pz) < 5) { c.alive = false; if (c.prop && c.prop.field) c.prop.field.hide(c.prop.index); }
        }
        if (g.traffic) g.traffic.agents = g.traffic.agents.filter((a) => a === keep || Math.min(...[0, 20, 40, 60, 80].map((d) => Math.hypot(a.x - x - dx * d, a.z - z - dz * d))) > 12);
    };
    // the player in a new saloon at (x, z) heading yaw, standing
    const fresh = (x, z, yaw) => {
        C.drive = null;
        const old = C.car;
        const car = g.spawnCar('saloon', x, z, yaw, { paint: 0xb8bcc2, finish: 'metallic', tint: 0.3 });
        if (g.vehicle) g.exitVehicle(true);
        g.player.knock = 0;
        if (g.weapons) { g.weapons.health = 100; g.weapons.down = false; }
        g.enterVehicle(car, true);
        if (old && old !== g.ownCar) g.removeVehicle(old);
        C.car = car;
        g.rig.mode = 0;
        return car;
    };
    const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    // drive at speed (m/s) towards a point that may move (fn gives it)
    const chase = (speed, fn) => (v) => {
        const t = fn(), p = v.pos;
        const want = Math.atan2(t.x - p.x, t.z - p.z), psi = wrap(want - v.yaw);
        const vF = v.forwardSpeed ? v.forwardSpeed() : v.speed;
        return { throttle: Math.max(0, Math.min(1, (speed - vF) * 0.8)), brake: 0, steer: Math.max(-1, Math.min(1, -psi * 2.2)), handbrake: 0 };
    };
    C.setup = (sc) => {
        const roads = C.road();
        if (!roads.length) return false;
        const s = roads[0];
        C.sc = sc; C.rec = null; C.crashes = 0; C.impact = 0; C.target = null;
        if (C.wall) { C.wall.alive = false; g.world.colliders.remove(C.wall); C.wall = null; }
        const base = sc.startsWith('wall') ? 'wall' : sc;
        C.speed = sc === 'wall120' ? 120 / 3.6 : 60 / 3.6;
        if (base === 'wall') {
            // a wall across the road 110 m on (room to reach 120 km/h), 3 m thick, 5 m high
            const at = 110, wx = s.x + s.dx * (at + 1.5), wz = s.z + s.dz * (at + 1.5), wy = g.world.groundAt(wx, wz);
            clearLine(s.x, s.z, s.dx, s.dz, -10, at + 5);
            C.wall = g.world.colliders.addOBB(wx, wz, 11, 1.5, Math.atan2(-s.dx, s.dz), wy - 1, wy + 5, {});
            fresh(s.x, s.z, s.yaw);
            C.target = () => ({ x: wx, z: wz });
            return true;
        }
        if (base === 'parked') {
            // a parked car near the stretch: the run starts 60 m behind it along its own heading
            let best = null, bd = 1e9;
            for (const r of roads.slice(0, 40)) g.parked.near(r.x, r.z, 150, (c) => { const d = Math.hypot(c.x - r.x, c.z - r.z); if (d < bd && !c.taken && c.col) { bd = d; best = c; } });
            if (!best) return false;
            const dx = Math.sin(best.rot), dz = Math.cos(best.rot), x = best.x - dx * 60, z = best.z - dz * 60;
            clearLine(x, z, dx, dz, -5, 55, best);
            fresh(x, z, best.rot);
            C.target = () => ({ x: best.x, z: best.z });
            return true;
        }
        if (base === 'traffic') {
            // the nearest traffic car: the run starts 45 m behind it and catches it up
            const P0 = g.playerPos();
            let best = null, bd = 1e9;
            for (const a of g.traffic.agents) { const d = Math.hypot(a.x - P0.x, a.z - P0.z); if (d < bd && d > 30) { bd = d; best = a; } }
            if (!best) return false;
            const dx = Math.sin(best.yaw), dz = Math.cos(best.yaw);
            fresh(best.x - dx * 45, best.z - dz * 45, best.yaw);
            C.agent = best;
            C.speed = Math.max(60 / 3.6, (best.v || 8) + 12);
            C.target = () => { const a = C.agent; return g.traffic.agents.includes(a) ? { x: a.x, z: a.z } : C.lastT || { x: a.x, z: a.z }; };
            return true;
        }
        if (base === 'pole') {
            // a lamp post that can be knocked down, near a road
            const P0 = g.playerPos();
            let best = null, bd = 1e9;
            for (const r of roads.slice(0, 60)) for (const c of g.world.colliders.query(r.x, r.z, 60)) {
                if (!c.alive || !c.breakable || !c.prop || c.prop.type !== 0) continue;
                const d = Math.hypot(c.x - P0.x, c.z - P0.z);
                if (d < bd) { bd = d; best = c; }
            }
            if (!best) return false;
            const nr = plan.nearestRoad(best.x, best.z, 30);
            let yaw = nr ? Math.atan2(plan.nodes[nr.edge.b].x - plan.nodes[nr.edge.a].x, plan.nodes[nr.edge.b].z - plan.nodes[nr.edge.a].z) : 0;
            const dx = Math.sin(yaw), dz = Math.cos(yaw), x = best.x - dx * 60, z = best.z - dz * 60;
            clearLine(x, z, dx, dz, -5, 50, best);
            fresh(x, z, yaw);
            C.target = () => ({ x: best.x, z: best.z });
            return true;
        }
        return false;
    };
    C.ready = () => { const v = C.car; return g.vehicle === v && v.speed < 0.3 && (!g.settings.softBody || (v._soft && v._soft.handle.ready)) && (!v.crashWarm || v.crashWarm.done); };
    C.go = () => {
        const first = !C.firstDone; C.firstDone = true;
        C.rec = { frames: [], hit: -1, done: false, t0: g.realTime, first, heap0: performance.memory ? performance.memory.usedJSHeapSize : 0 };
        C.drive = chase(C.speed, () => { const t = C.target(); C.lastT = t; return t; });
        // once it has hit: no more throttle
        const d0 = C.drive;
        C.drive = (v) => (C.crashes > 0 ? { throttle: 0, brake: 0.3, steer: 0, handbrake: 0 } : d0(v));
    };
    C.done = () => C.rec && C.rec.done;
    C.result = () => {
        const R = C.rec, f = R.frames;
        const i0 = R.hit < 0 ? f.length : Math.max(0, R.hit - 2);
        const win = f.slice(i0);
        let worst = { script: 0, k: 0, parts: '' }, over = 0, maxDraw = 0;
        const progs0 = i0 > 0 ? f[i0 - 1].progs : (f[0] ? f[0].progs : 0);
        win.forEach((fr, k) => { if (fr.script > worst.script) worst = { script: fr.script, k: k - (R.hit - i0), parts: fr.parts.map((p) => `${p[0]} ${p[1]}`).join(', ') }; if (fr.script > 50) over++; if (fr.draw > maxDraw) maxDraw = fr.draw; });
        const progs = win.length ? win[win.length - 1].progs - progs0 : 0;
        // the programs made in the crash, told apart by what is in their shaders
        const gl = g.renderer.getContext();
        const progNames = progs > 0 ? g.renderer.info.programs.slice(-progs).map((p) => {
            const src = (gl.getShaderSource(p.vertexShader) || '') + (gl.getShaderSource(p.fragmentShader) || '');
            const own = Array.from(new Set((src.match(/(?:uniform|attribute|in)\s+\w+\s+([ua][A-Z]\w*)/g) || []).map((m) => m.split(/\s+/).pop()))).slice(0, 5).join(' ');
            return `${p.name || ''}${/USE_INSTANCING/.test(src) ? ' instanced' : ''} [${own}]`;
        }) : [];
        const heap = win.length ? win[win.length - 1].heap - (f[i0 - 1] ? f[i0 - 1].heap : R.heap0) : 0;
        // the frames of the drive before it (the same game, the same place: what a frame costs here anyway)
        const pre = f.slice(Math.max(0, i0 - 60), i0).map((x) => x.script).sort((a, b) => a - b);
        const before = { median: pre.length ? pre[pre.length >> 1] : 0, max: pre.length ? pre[pre.length - 1] : 0, n: pre.length };
        return { first: R.first, impact: C.impact, speed: Math.round(C.speed * 3.6), n: win.length - 2, worst, over, maxDraw, programs: progs, progNames, heapKB: Math.round(heap / 1024), hit: R.hit >= 0, before, scripts: win.map((x) => +x.script.toFixed(1)) };
    };
}
