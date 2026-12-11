// Stutter: the frame-time distribution of the game's own code, where the allocations and
// garbage collections come from, the shader programs compiled during play, and how the
// traffic copes with a busy junction.
//
//   node web/test/stutter.mjs [--html web/dist/SBS-SandboxSimulator-lite.html]
//        [--quality low,high] [--frames 900]   frames per leg (city, suburb, country, on foot)
//        [--draw 1]                            draw the picture too (software rendering: slow)
//        [--junction 1] [--jsecs 120]          the junction test (game seconds), on by default
//        [--only drive|junction]
//
// The game runs at its real pacing (requestAnimationFrame) with nothing drawn unless
// --draw 1, so what is measured is the game's own work. The machine this runs on is
// shared: single long frames there are other programs, and what counts is the
// distribution and the work counted (bytes allocated, collections, programs compiled).
//
// Legs: the player's car drives itself (towards the road ahead) through the city, then
// is put on a road of the suburbs and of the country; the last leg is on foot, walking
// along a pavement in the city. The 90 frames after each move are not counted (the land
// round a new place is built at once after a jump, which play never does).
//
// Budgets (web/src/core/settings.js BUDGET, per quality level): a leg whose median script
// time, frames over 8 ms a minute, longest frame or garbage a frame is over its level's
// budget fails the test, as do shader programs compiled during play.
//
// Known causes of long frames, each with a check of its own (--only causes; they run by
// default before the first level's legs):
//   - the sound's deferred jobs are finished when the title screen shows;
//   - a room's reverb is not made in play: 24 sizes of room, none builds a convolver;
//   - Math.hypot leaves no garbage;
//   - soft cars' bodies follow their cages a slice a frame: every soft car's cage moved in
//     the same frame costs no frame more than 8 ms, and the bodies do arrive.
// (The pace of frames and the tuner are tested without a browser: pacing.test.mjs.)
//
// The junction: the player stands at a corner of a busy junction in the city for two
// minutes of game time in the rush hour with double traffic; every 15 s a car in the
// junction is knocked (turned into a physics car, as when the player bumps it). Counted:
// cars that stood still for over 10 s, cars that drove backwards, cars through the
// junction.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { SEED, seedFor } from './lib/frames.mjs';
import { BUDGET } from '../src/core/settings.js';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(arg('html', path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html')));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const qualities = arg('quality', 'low,high').split(',');
const legFrames = Number(arg('frames', 900));
const draw = arg('draw', '0') === '1';
const only = arg('only', '');
const doJunction = arg('junction', '1') === '1' && only !== 'drive' && only !== 'causes';
const doDrive = only !== 'junction' && only !== 'causes';
const doCauses = arg('causes', '1') === '1' && (only === '' || only === 'causes');
const judge = arg('budget', '1') === '1';
const jsecs = Number(arg('jsecs', 120));
const kill = setTimeout(() => { console.error('[stutter] timed out'); process.exit(3); }, Number(arg('minutes', 25)) * 60000);

const log = (s) => console.log(`[stutter] ${s}`);
const q = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0;
const fmt = (v, d = 1) => (v ?? 0).toFixed(d);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
let code = 0;

async function open(quality, soft = false) {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { console.error('[stutter] page error', e.message); code = 1; });
    page.on('console', (m) => { if (m.type() === 'error') { console.error('[stutter] console error', m.text().slice(0, 300)); } });
    // (seeded as a device already detected, so the level asked for is the level played; soft-body
    // cars off for the legs as before, on for the check of the car bodies)
    await page.addInitScript(SEED, seedFor(quality, { softBody: !!soft, weather: 'clear' }));
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000, polling: 500 });
    const title = await page.evaluate(() => { const P = window.__NH.renderer.info.programs; window.__keys = new Set(P.map((p) => p.cacheKey)); window.__jobsAtTitle = window.__NH.audio && window.__NH.audio.jobs ? window.__NH.audio.jobs.length : 0; return P.length; });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    const atPlay = await page.evaluate(() => window.__NH.renderer.info.programs.length);
    log(`${quality}: title after ${((Date.now() - t0) / 1000).toFixed(0)} s, ${title} shader programs at the title, ${atPlay} when play began`);
    return { page, title, atPlay };
}

const waitFrames = async (page, n) => { const f0 = await page.evaluate(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 1200000, polling: 250 }); };

// The instruments: per frame its interval and script time, the bytes allocated in it
// (precise heap size before and after: a drop means a collection ran inside the frame),
// and per part of the frame the bytes allocated (core/perf.js's laps).
const INSTRUMENT = () => {
    const g = window.__NH, P = g.perf;
    const M = window.__M = { on: false, skip: 0, rec: [], parts: new Map(), legs: [], leg: null, gcIn: 0 };
    const heap = () => performance.memory.usedJSHeapSize;
    // the cost of reading the heap size itself (it makes a small object)
    let h0 = heap(); for (let i = 0; i < 50; i++) heap(); const self = Math.max(0, (heap() - h0) / 51);
    M.self = self;
    let lastH = 0;
    const lap = P.lap.bind(P);
    P.lap = (name, t) => {
        if (M.on && M.skip <= 0) {
            const h = heap(), d = h - lastH - self;
            if (d > 0) M.parts.set(name, (M.parts.get(name) || 0) + d);
            lastH = h;
        }
        return lap(name, t);
    };
    const frame = g.frame.bind(g);
    let prev = 0;
    g.frame = () => {
        const t0 = performance.now(), hb = heap();
        lastH = hb;
        frame();
        const t1 = performance.now(), ha = heap();
        if (M.on) {
            if (M.skip > 0) M.skip--;
            else if (prev) {
                const d = ha - hb - self * 30;
                M.rec.push(t0 - prev, t1 - t0, d < 0 ? -1 : d);
            }
        }
        prev = t0;
    };
    // the car drives itself towards a point 25 m ahead on the nearest road (as hitch.mjs);
    // on foot the player walks along the pavement
    const poll = g.input.poll.bind(g.input);
    g.input.poll = () => {
        poll();
        if (!M.auto || g.state !== 'playing') return;
        const st = g.input.state;
        if (g.mode === 'drive' && g.vehicle && g.vehicle.pos) {
            const v = g.vehicle;
            const f = { x: Math.sin(v.yaw), z: Math.cos(v.yaw) };
            const near = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 200);
            let steer = 0;
            if (near) {
                const e = near.edge, A = g.world.plan.nodes[e.a], B = g.world.plan.nodes[e.b];
                let dx = B.x - A.x, dz = B.z - A.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
                if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; }
                const t = ((v.pos.x - A.x) * (B.x - A.x) + (v.pos.z - A.z) * (B.z - A.z)) / (l * l);
                const px = A.x + (B.x - A.x) * t + dx * 25, pz = A.z + (B.z - A.z) * t + dz * 25;
                const tx = px - v.pos.x, tz = pz - v.pos.z;
                steer = Math.max(-1, Math.min(1, -(f.x * tz - f.z * tx) * 0.08));
            }
            st.throttle = v.speed < 22 ? 1 : 0.3; st.brake = 0; st.steer = steer; st.handbrake = 0;
        } else if (g.mode === 'foot') {
            st.moveY = 1; st.moveX = Math.sin(g.realTime * 0.3) * 0.3; st.run = 0;
        }
    };
    M.start = (name, skip = 90) => { M.leg = name; M.on = true; M.skip = skip; M.rec = []; M.parts = new Map(); };
    M.stop = () => {
        M.on = false;
        const r = M.rec, iv = [], sc = [], al = [];
        let gcs = 0;
        for (let i = 0; i < r.length; i += 3) { iv.push(r[i]); sc.push(r[i + 1]); if (r[i + 2] < 0) gcs++; else al.push(r[i + 2]); }
        const parts = [...M.parts.entries()].sort((a, b) => b[1] - a[1]);
        const out = { leg: M.leg, iv, sc, al, gcs, parts, frames: iv.length };
        M.legs.push(out);
        return out;
    };
    // move the player's car to the nearest lane of (x, z)
    M.moveTo = (x, z) => {
        const nr = g.world.plan.nearestRoad(x, z, 800);
        const s = g.laneSpot(nr.edge, nr.t);
        g.vehicle.place(s.x, g.world.groundAt(s.x, s.z), s.z, s.yaw);
        return [Math.round(s.x), Math.round(s.z)];
    };
};

function summarise(r, label) {
    const iv = r.iv.slice().sort((a, b) => a - b), sc = r.sc.slice().sort((a, b) => a - b);
    const alloc = r.al.length ? r.al.reduce((a, b) => a + b, 0) / r.al.length : 0;
    const over = (a, ms) => a.filter((x) => x > ms).length;
    return {
        label, frames: r.frames,
        line: `${label}: ${r.frames} frames; frame interval median ${fmt(q(iv, 0.5))} ms, 1 % low ${fmt(q(iv, 0.99))} ms (${fmt(1000 / q(iv, 0.99), 0)} fps), 0.1 % low ${fmt(q(iv, 0.999))} ms; ` +
            `script median ${fmt(q(sc, 0.5), 2)} ms, 99 % ${fmt(q(sc, 0.99))} ms, 99.9 % ${fmt(q(sc, 0.999))} ms, longest ${fmt(sc[sc.length - 1])} ms, over 8 ms ${over(sc, 8)}, over 16.7 ms ${over(sc, 16.7)}; ` +
            `allocated ${fmt(alloc / 1024)} KB a frame (median ${fmt(q(r.al.slice().sort((a, b) => a - b), 0.5) / 1024)} KB), collections inside a frame ${r.gcs}`,
        heavy: r.heavy || [],
        parts: r.parts.slice(0, 10).map(([n, b]) => `${n} ${fmt(b / r.frames / 1024)}`).join(', '),
        sc, iv, alloc, gcs: r.gcs,
    };
}

async function driveLegs(quality) {
    const { page, title, atPlay } = await open(quality);
    const out = { quality, legs: [] };
    try {
        await page.evaluate(INSTRUMENT);
        await page.evaluate((d) => { const g = window.__NH; g.noDraw = !d; window.__M.auto = true; g.hour = 13; }, draw);
        // trace the collections (V8's own events, on the page's main thread)
        const cdp = await page.context().newCDPSession(page);
        const events = [];
        cdp.on('Tracing.dataCollected', (e) => { for (const ev of e.value) if (/GC|Scaveng|MarkCompact|MinorMS/.test(ev.name) && ev.ph === 'X') events.push(ev); });
        await cdp.send('Tracing.start', { categories: 'devtools.timeline,v8,disabled-by-default-v8.gc', transferMode: 'ReportEvents' });
        await waitFrames(page, 30);
        const legs = [['city', null], ['suburb', [-4000, -4400]], ['country', [3915, -5300]], ['on foot (city)', [60, 470]]];
        for (const [name, where] of legs) {
            if (where) {
                const at = await page.evaluate(([x, z, foot]) => {
                    const g = window.__NH, M = window.__M;
                    if (g.mode === 'foot') g.tryEnter && g.tryEnter();
                    const r = M.moveTo(x, z);
                    if (foot) { g.vehicle.vel && g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
                    return r;
                }, [...where, name.startsWith('on foot')]);
                log(`${quality}: ${name} from (${at.join(', ')})`);
            }
            await page.evaluate((n) => window.__M.start(n), name);
            await waitFrames(page, 90);
            await page.evaluate(() => window.__NH.perf.reset());           // (the heaviest frames: after the move's own frames)
            await waitFrames(page, legFrames);
            const r = await page.evaluate(() => { const r = window.__M.stop(); const h = window.__NH.perf.summary().heavy.slice(0, 4).map((x) => `${x.script.toFixed(1)} ms: ${x.parts.map((p) => `${p[0]} ${p[1].toFixed(1)}`).join(', ')}${x.note ? ' | ' + x.note : ''}`); return { ...r, heavy: h }; });
            out.legs.push(summarise(r, `${quality}, ${name}`));
        }
        const done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
        await cdp.send('Tracing.end');
        await done;
        const end = await page.evaluate(() => {
            const g = window.__NH, info = g.renderer.info;
            const fresh = info.programs.filter((p) => !window.__keys.has(p.cacheKey)).map((p) => {
                const gl = g.renderer.getContext();
                const src = (gl.getShaderSource(p.vertexShader) || '') + (gl.getShaderSource(p.fragmentShader) || '');
                const own = Array.from(new Set((src.match(/(?:uniform|attribute|in)\s+\w+\s+([ua][A-Z]\w*)/g) || []).map((m) => m.split(/\s+/).pop()))).slice(0, 7).join(' ');
                const kind = /USE_INSTANCING/.test(src) ? 'instanced ' : '';
                const base = /PHYSICAL/.test(src) ? 'physical' : /STANDARD/.test(src) ? 'standard' : /LAMBERT/.test(src) ? 'lambert' : /DEPTH_PACKING/.test(src) ? 'depth' : 'own shader';
                return `${kind}${base} [${own}] ${p.name || ''}`.trim();
            });
            return { programs: info.programs.length, fresh, heap: Math.round(performance.memory.usedJSHeapSize / 1048576) };
        });
        // collections: by kind, how long, and how many inside a frame longer than 8 ms
        const byName = {};
        let longest = 0;
        for (const e of events) { const d = (e.dur || 0) / 1000; const b = byName[e.name] || (byName[e.name] = [0, 0, 0]); b[0]++; b[1] += d; b[2] = Math.max(b[2], d); longest = Math.max(longest, d); }
        out.gc = Object.entries(byName).filter(([n]) => /^(MinorGC|MajorGC|V8\.GCScavenger|V8\.GCFinalizeMC|V8\.GCIncrementalMarking|V8\.GCMinorMS)$/.test(n)).map(([n, b]) => `${n} ${b[0]}x, ${fmt(b[1])} ms in all, longest ${fmt(b[2])} ms`);
        out.programs = { title, atPlay, end: end.programs, fresh: end.fresh };
        out.heap = end.heap;
    } finally { await page.close(); }
    return out;
}

// The known causes of long frames, one check each.
async function causes(quality) {
    const { page } = await open(quality, true);
    const fail = (what) => { console.error(`[stutter] FAIL ${quality}, ${what}`); code = 1; };
    try {
        await page.evaluate(() => { window.__NH.noDraw = true; });
        await waitFrames(page, 60);
        const r = await page.evaluate(async () => {
            const g = window.__NH, out = {};
            const frames = (n) => new Promise((res) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + n ? res() : setTimeout(t, 10)); t(); });
            out.jobsAtTitle = window.__jobsAtTitle;
            // Math.hypot: 200,000 calls, the heap before and after
            out.fast = !!Math.hypot.sbsFast;
            // (in a function of its own, run until the compiler has optimised it, as the game's loops are)
            const run = (n) => { let s = 0; for (let i = 0; i < n; i++) s += Math.hypot(i * 0.5, 3, i * 0.25) + Math.hypot(i, 2); return s; };
            let s = 0;
            for (let k = 0; k < 400; k++) s += run(1000);
            const h0 = performance.memory.usedJSHeapSize;
            for (let k = 0; k < 100; k++) s += run(1000);
            out.hypotKB = (performance.memory.usedJSHeapSize - h0) / 1024; out.sum = s;
            // rooms: every size of room there could be, each taken at once
            const a = g.audio, sp = a.spaces;
            out.rooms = { built0: sp.built || 0, worst: 0, kinds: new Set() };
            for (const volume of [30, 80, 200, 600, 2000, 9000]) for (const soft of [0, 0.3, 0.6, 1]) {
                a.setSpace({ kind: 'indoor', volume, soft });
                sp.switchT = 0;
                const t = performance.now();
                sp.update(0.016, 'suburb', null);
                out.rooms.worst = Math.max(out.rooms.worst, performance.now() - t);
                out.rooms.kinds.add(sp.name);
            }
            a.setSpace(null);
            out.rooms.built = (sp.built || 0) - out.rooms.built0; out.rooms.kinds = out.rooms.kinds.size;
            // car bodies: every soft car's cage 5 cm off, all asked for in one frame
            for (let k = 0; k < 600 && !(g.soft && g.soft.cars.some((c) => c.setCage && c._soft && c._soft.handle.ready && c._soft.bound)); k++) await frames(2);
            const cars = g.soft ? g.soft.cars.filter((c) => c.setCage && c._soft && c._soft.handle.ready) : [];
            out.cars = { n: cars.length, verts: 0 };
            if (cars.length) {
                const P = g.perf, id = P.id('car bodies');
                const moved = cars.map((c) => { const h = c._soft.handle, cage = Float32Array.from(h.cage); for (let i = 0; i < cage.length; i++) cage[i] += 0.05; return cage; });
                await frames(2);
                // (once to and fro unmeasured: the first time through, the code is not compiled yet and the welds are made)
                const settle = async () => { for (let k = 0; k < 300 && !cars.every((c) => !c.softBind.queued); k++) await frames(1); };
                cars.forEach((c, i) => c.setCage(moved[i], c._soft.handle)); await settle();
                cars.forEach((c) => c.setCage(c._soft.handle.cage, c._soft.handle)); await settle();
                P.max[id] = 0;
                // (the same cars asked four times over, as a pile-up asks)
                for (let k = 0; k < 4; k++) cars.forEach((c, i) => c.setCage(moved[i], c._soft.handle));
                const f0 = g.stats.frames;
                let done = false;
                for (let k = 0; k < 300 && !done; k++) { await frames(1); done = cars.every((c) => !c.softBind.queued); }
                out.cars.frames = g.stats.frames - f0; out.cars.done = done; out.cars.worst = P.max[id];
                // the first vertex of each body is where its cage puts it now: 5 cm from where it was
                out.cars.off = cars.map((c) => { const p = c.bodyGeo.attributes.position.array, b = c.basePos; out.cars.verts += b.length / 3; return Math.hypot(p[0] - b[0] - 0.05, p[1] - b[1] - 0.05, p[2] - b[2] - 0.05); });
                // ... and back to the solver's own shape
                cars.forEach((c) => c.setCage(c._soft.handle.cage, c._soft.handle));
                for (let k = 0; k < 300 && !cars.every((c) => !c.softBind.queued); k++) await frames(1);
            }
            return out;
        });
        log(`${quality}, known causes: sound jobs left at the title ${r.jobsAtTitle}; Math.hypot ${r.fast ? 'replaced' : 'the builtin'}, ${fmt(r.hypotKB)} KB for 200,000 calls; rooms: 24 sizes, ${r.rooms.kinds} kinds of reverb, ${r.rooms.built} made in play, the longest change ${fmt(r.rooms.worst)} ms; car bodies: ${r.cars.n} soft car(s), ${r.cars.verts} vertices, all moved in ${r.cars.frames} frames, the longest ${fmt(r.cars.worst || 0)} ms`);
        if (r.jobsAtTitle > 0) fail(`${r.jobsAtTitle} of the sound's deferred jobs were still to run when the title screen showed`);
        if (!r.fast || r.hypotKB > 400) fail(`Math.hypot leaves garbage (${fmt(r.hypotKB)} KB for 200,000 calls)`);
        if (r.rooms.built > 0 || r.rooms.worst > 8) fail(`a room's reverb was made in play (${r.rooms.built} made, the longest change of room ${fmt(r.rooms.worst)} ms)`);
        if (!r.cars.n) fail('no soft car to check the car bodies with');
        else if (!r.cars.done || r.cars.worst > 8 || r.cars.off.some((d) => d > 0.004)) fail(`soft cars' bodies: ${r.cars.done ? 'done' : 'not done'} in ${r.cars.frames} frames, the longest frame ${fmt(r.cars.worst)} ms (8 allowed), bodies off their cages by ${r.cars.off.map((d) => fmt(d * 1000)).join(', ')} mm`);
    } finally { await page.close(); }
}

// The junction: two minutes, cars stuck and reversing.
async function junction(quality) {
    const { page } = await open(quality);
    try {
        await page.evaluate(INSTRUMENT);
        const info = await page.evaluate(([secs]) => {
            const g = window.__NH;
            g.noDraw = true;
            g.settings.traffic = 2; g.settings.people = 1; g.hour = 8;
            if (g.traffic.setQuality) g.traffic.setQuality(g.quality.name);
            // the busiest unsignalled junction of four arms near the start, else any of three
            const nodes = g.world.plan.nodes;
            let best = null, bd = 1e9;
            for (const n of nodes) {
                if (!n.junction || n.edges.length < 3 || n.signal) continue;
                const d = Math.hypot(n.x - 60, n.z - 470) + (n.edges.length < 4 ? 300 : 0);
                if (d < bd) { bd = d; best = n; }
            }
            const N = best;
            g.exitVehicle(true);
            const ox = N.x + (N.hx || 8) + 3, oz = N.z + (N.hz || 8) + 3;
            g.player.pos.set(ox, g.world.groundAt(ox, oz) + 1, oz);
            if (g.player.vel) g.player.vel.set(0, 0, 0);
            const J = window.__J = { N, t: 0, samples: 0, still: new Map(), longest: 0, stuck10: new Set(), stuckTraffic: new Set(), stuckMax: 0, rev: new Set(), revSecs: 0, through: 0, inBox: new Set(), knocks: 0, secs, done: false, phys: 0, maxNear: 0 };
            const upd = g.traffic.update.bind(g.traffic);
            let acc = 0, knockAt = 15;
            g.traffic.update = (dt, game) => {
                upd(dt, game);
                if (J.done) return;
                J.t += dt; acc += dt;
                // a car in or near the junction is knocked now and then
                if (J.t > knockAt) {
                    knockAt += 15;
                    const a = g.traffic.agents.find((a) => Math.hypot(a.x - N.x, a.z - N.z) < 14);
                    if (a) {
                        const car = g.traffic.toPhysics(a, g); car.controls.brake = 1; car.npcBrake = true; car.bumped = true; J.knocks++;
                        car.vel.x += (Math.random() - 0.5) * 4; car.vel.z += (Math.random() - 0.5) * 4;
                    }
                }
                if (acc < 0.25) return;
                const step = acc; acc = 0;
                J.samples++;
                let stuckNow = 0, near = 0;
                // the junction is kept busy: cars are added round it while fewer than 16 are near
                let close = 0;
                for (const a of g.traffic.agents) if (Math.hypot(a.x - N.x, a.z - N.z) < 80) close++;
                for (let k = 0; k < 3 && close < 16; k++) if (g.traffic.spawnAround(N.x, N.z, null, 15, 90)) close++;
                for (const a of g.traffic.agents) {
                    const d = Math.hypot(a.x - N.x, a.z - N.z);
                    const key = 'a' + a.id;
                    if (a.state === 'turn' && a.turn && a.turn.node === N) J.inBox.add(key);
                    else if (J.inBox.has(key)) { J.inBox.delete(key); J.through++; }
                    if (d > 90) { J.still.delete(key); continue; }
                    near++;
                    // (a car in a lane whose junction ahead shows it red, or amber, is waiting
                    // at a red light, it and the queue behind it: not counted as stuck)
                    let red = false;
                    if (a.state === 'lane' && a.edge) { const E = g.net.nodes[a.dir > 0 ? a.edge.b : a.edge.a]; red = !!E.signal && g.net.light(E, g.net.armOf(E, a.edge.id)) !== 2; }
                    const s = (a.v < 0.3 && !red ? (J.still.get(key) || 0) + step : 0);
                    J.still.set(key, s);
                    if (s > 10) { J.stuck10.add(key); J.stuckTraffic.add(key); stuckNow++; }
                    if (s > J.longest) J.longest = s;
                    if (a.v < -0.3 || a.reversing) { J.rev.add(key); J.revSecs += step; }
                }
                let phys = 0;
                for (const v of g.vehicles) {
                    if (v === g.ownCar || !v.npc || !v.group) continue;
                    const p = v.group.position, d = Math.hypot(p.x - N.x, p.z - N.z);
                    if (d > 90) continue;
                    phys++; near++;
                    const key = 'v' + v.id;
                    if (!v.id) v.id = Math.random();
                    const fwd = v.forwardSpeed ? v.forwardSpeed() : 0;
                    if (fwd < -0.5) { J.rev.add('v' + v.id); J.revSecs += step; }
                    const s = (v.speed < 0.3 ? (J.still.get('v' + v.id) || 0) + step : 0);
                    J.still.set('v' + v.id, s);
                    if (s > 10) { J.stuck10.add('v' + v.id); stuckNow++; }
                    void key;
                }
                J.phys = Math.max(J.phys, phys);
                J.maxNear = Math.max(J.maxNear, near);
                J.stuckMax = Math.max(J.stuckMax, stuckNow);
                if (J.t >= J.secs) J.done = true;
            };
            g.timeScale = 2;
            return { x: Math.round(N.x), z: Math.round(N.z), arms: N.edges.length };
        }, [jsecs]);
        await page.waitForFunction(() => window.__J.done || window.__NH.stopped, null, { timeout: 15 * 60000, polling: 1000 });
        if (await page.evaluate(() => window.__NH.stopped)) throw new Error('the game stopped (a fatal error) during the junction test');
        const r = await page.evaluate(() => { const J = window.__J, g = window.__NH; g.timeScale = 1; return { longest: J.longest, stuckTraffic: J.stuckTraffic.size, stuck10: J.stuck10.size, stuckMax: J.stuckMax, rev: J.rev.size, revSecs: J.revSecs, through: J.through, knocks: J.knocks, phys: J.phys, near: J.maxNear, agents: g.traffic.agents.length, secs: J.t, counts: g.traffic.counts || null, brain: g.traffic.brain ? { mode: g.traffic.brain.stats.mode, posted: g.traffic.brain.stats.posted, answered: g.traffic.brain.stats.answered, ms: g.traffic.brain.stats.workerMs || g.traffic.brain.stats.localMs } : null }; });
        log(`${quality}, junction at (${info.x}, ${info.z}), ${info.arms} arms, ${fmt(r.secs, 0)} game seconds, ${r.knocks} cars knocked: ${r.through} cars through the junction; cars stood still over 10 s (not at a red light) ${r.stuck10}, of them ${r.stuckTraffic} in the traffic and ${r.stuck10 - r.stuckTraffic} physics cars (at most ${r.stuckMax} at once; the longest a traffic car stood ${fmt(r.longest, 0)} s); cars reversing ${r.rev} (${fmt(r.revSecs)} car-seconds); physics cars near at most ${r.phys}; cars near at most ${r.near}, ${r.agents} in traffic at the end`);
        if (r.counts) log(`${quality}, junction: what the traffic did: ${JSON.stringify(r.counts)}`);
        if (r.brain) log(`${quality}, junction: the decisions ran in the ${r.brain.mode === 'worker' ? 'worker' : 'main thread'} (${r.brain.posted} frames posted, ${r.brain.answered} answered, last ${fmt(r.brain.ms, 2)} ms)`);
        return r;
    } finally { await page.close(); }
}

try {
    const all = [];
    if (doCauses) await causes(qualities[0]);
    for (const quality of qualities) {
        if (doDrive) {
            const r = await driveLegs(quality);
            all.push(r);
            for (const l of r.legs) { log(l.line); log(`  allocated by part (KB a frame): ${l.parts}`); if (l.heavy.length) log(`  the heaviest frames by script time: ${l.heavy.join('; ')}`); }
            const sc = r.legs.flatMap((l) => l.sc).sort((a, b) => a - b), iv = r.legs.flatMap((l) => l.iv).sort((a, b) => a - b);
            log(`${quality}, all legs: frame interval median ${fmt(q(iv, 0.5))} ms, 1 % low ${fmt(q(iv, 0.99))} ms, 0.1 % low ${fmt(q(iv, 0.999))} ms; script median ${fmt(q(sc, 0.5), 2)} ms, 99 % ${fmt(q(sc, 0.99))} ms, 99.9 % ${fmt(q(sc, 0.999))} ms; allocated ${fmt(r.legs.reduce((a, l) => a + l.alloc, 0) / r.legs.length / 1024)} KB a frame; collections inside a frame ${r.legs.reduce((a, l) => a + l.gcs, 0)}; JS heap ${r.heap} MB`);
            log(`${quality}, garbage collection (traced): ${r.gc.join('; ') || 'none traced'}`);
            if (judge) {
                const B = BUDGET[quality] || BUDGET.high;
                for (const l of r.legs) {
                    const med = q(l.sc, 0.5), over8 = l.sc.filter((x) => x > 8).length / (l.iv.reduce((a, b) => a + b, 0) / 60000 || 1), worst = l.sc[l.sc.length - 1];
                    if (med > B.scriptMs || over8 > B.over8 || worst > B.worstMs || l.alloc / 1024 > B.allocKB) { console.error(`[stutter] FAIL ${l.label}: script median ${fmt(med, 2)} ms (budget ${B.scriptMs}), ${fmt(over8)} frames over 8 ms a minute (${B.over8}), the longest ${fmt(worst)} ms (${B.worstMs}), ${fmt(l.alloc / 1024, 0)} KB a frame (${B.allocKB})`); code = 1; }
                }
                // (programs made by the click on Play's own warm-up frame, a shadow map's, are not in play)
                if (r.programs.end > r.programs.atPlay) { console.error(`[stutter] FAIL ${quality}: ${r.programs.end - r.programs.atPlay} shader program(s) compiled during play`); code = 1; }
            }
            log(`${quality}, shader programs: ${r.programs.title} at the title, ${r.programs.atPlay} when play began, ${r.programs.end} at the end (${r.programs.end - r.programs.atPlay} compiled during play, ${r.programs.fresh.length} after the title)${r.programs.fresh.length ? ': ' + r.programs.fresh.join('; ') : ''}`);
        }
        if (doJunction) await junction(quality);
    }
} catch (e) {
    console.error('[stutter] failed:', e.stack || e.message); code = 1;
} finally {
    clearTimeout(kill);
    await browser.close();
}
process.exit(code);
