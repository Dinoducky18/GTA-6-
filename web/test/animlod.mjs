// Round 16: animation level of detail by distance (web/src/core/animlod.js).
//
//   NH_HTML=<file> node web/test/animlod.mjs [--quality high] [--secs 12]
//
// Checks, in the real game (the lite build by default, nothing drawn so that the game runs at its frame rate):
//   1. the tier boundaries: 0-30 % of the reach every frame, 30-50 % 30 a second, 50-80 % 24, 80-100 % 15, and anything
//      within 12 m always every frame; the reach is the draw distance when that is shorter than the kind's own;
//   2. the schedule on its own (a fresh copy, 60 frames a second, 400 objects): the rates of each tier, the turns spread
//      over the frames (no frame takes much more than its share), and the time handed out adds up to the time that
//      passed (so speeds stay right);
//   3. in play: the player's figure and the car the player is in animate every frame; townsfolk near the camera every
//      frame; far ones at about 15 a second; every townsperson's figure is where the person is, every frame;
//   4. walking speed unchanged: the game's animator and figure in plain node, a walker animated every frame and at each
//      tier's rate by the schedule: the same walk cycle per metre walked (stride), so the legs show the same speed.
// Exit code 0 when all pass, 1 otherwise.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUTOPILOT, SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const quality = arg('quality', 'high'), secs = Number(arg('secs', 12));
const fails = [];
const rates = [60, 30, 24, 15];
const check = (ok, what) => { console.log(`[animlod] ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    page.on('pageerror', (e) => { fails.push(`page error: ${e.message}`); console.error('[animlod] page error', e.message); });
    await page.addInitScript(SEED, seedFor(quality));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    await page.evaluate(AUTOPILOT);
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 120000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: a small window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.evaluate(() => { window.__NH.noDraw = true; });
    await page.waitForTimeout(6000);

    // ---- 1. tier boundaries
    const tiers = await page.evaluate(() => {
        const L = window.__NH.animLod, A = new L.constructor();
        A.begin(1 / 60, { x: 0, z: 0 }, 1300);
        const at = (m, reach) => A.tierAt(m * m, reach);
        const out = {};
        for (const k of [0.05, 0.29, 0.31, 0.49, 0.51, 0.79, 0.81, 0.99]) out[`people ${k}`] = at(175 * k, 175);
        // within 12 m always every frame, whatever the reach
        out.near = at(11, 20);
        // the draw distance shorter than the kind's reach (the Mini edition: 200 m, cars 400 m)
        A.begin(1 / 60, { x: 0, z: 0 }, 200);
        out['cars, draw 200, 59 m'] = at(59, 400); out['cars, draw 200, 61 m'] = at(61, 400); out['cars, draw 200, 161 m'] = at(161, 400);
        return { out };
    });
    const want = { 'people 0.05': 0, 'people 0.29': 0, 'people 0.31': 1, 'people 0.49': 1, 'people 0.51': 2, 'people 0.79': 2, 'people 0.81': 3, 'people 0.99': 3, near: 0, 'cars, draw 200, 59 m': 0, 'cars, draw 200, 61 m': 1, 'cars, draw 200, 161 m': 3 };
    for (const k in want) check(tiers.out[k] === want[k], `tier at ${k}: ${tiers.out[k]} (want ${want[k]})`);

    // ---- 2. the schedule on its own
    const sim = await page.evaluate(() => {
        const A = new window.__NH.animLod.constructor();
        const objs = [], R = 175;
        for (let i = 0; i < 400; i++) objs.push({ d: R * ((i % 4) === 0 ? 0.15 : (i % 4) === 1 ? 0.4 : (i % 4) === 2 ? 0.65 : 0.9), tier: i % 4, n: 0, got: 0 });
        const dt = 1 / 60, F = 600, perFrame = [0, 0, 0, 0], maxFrame = [0, 0, 0, 0];
        for (let f = 0; f < F; f++) {
            A.begin(dt, { x: 0, z: 0 }, 1300);
            const c = [0, 0, 0, 0];
            for (const o of objs) { const r = A.step(o, o.d, 0, dt, R); if (r >= 0) { o.n++; o.got += r; c[o.tier]++; } }
            for (let t = 0; t < 4; t++) { perFrame[t] += c[t]; if (f > 10) maxFrame[t] = Math.max(maxFrame[t], c[t]); }
        }
        const secs = F * dt, rate = [0, 0, 0, 0], lagErr = [0, 0, 0, 0];
        for (const o of objs) { rate[o.tier] += o.n / secs / 100; lagErr[o.tier] = Math.max(lagErr[o.tier], Math.abs(o.got + (A.lagOf ? A.lagOf(o) : o.lodLag || 0) - secs)); }
        // the car the player is in (begin's keep), however far, and anything with always, update every frame
        const keep = {}, far = {}; let kept = 0, al = 0;
        for (let f = 0; f < 60; f++) { A.begin(dt, { x: 0, z: 0 }, 1300, keep); if (A.step(keep, R * 0.95, 0, dt, R) >= 0) kept++; if (A.step(far, R * 0.95, 0, dt, R, true) >= 0) al++; }
        return { rate, maxFrame, mean: perFrame.map((n) => n / F), lagErr, kept, al };
    });
    for (let t = 0; t < 4; t++) check(Math.abs(sim.rate[t] - rates[t]) <= rates[t] * 0.05, `schedule, tier ${t}: ${sim.rate[t].toFixed(1)} updates a second (want ${rates[t]})`);
    for (let t = 1; t < 4; t++) check(sim.maxFrame[t] <= Math.ceil(sim.mean[t] * 1.25) + 2, `schedule, tier ${t}: turns spread over frames (busiest frame ${sim.maxFrame[t]} of 100, mean ${sim.mean[t].toFixed(1)})`);
    check(sim.kept === 60 && sim.al === 60, `schedule: the player's car (kept) and an 'always' object at 95 % of the reach update every frame (${sim.kept}, ${sim.al} of 60)`);
    for (let t = 0; t < 4; t++) check(sim.lagErr[t] < 1e-6, `schedule, tier ${t}: time handed out adds up to the time passed (error ${sim.lagErr[t].toExponential(1)} s)`);

    // ---- 3. in play
    const watch = async (ms) => {
        await page.evaluate(() => {
            const g = window.__NH, P = g.people, L = g.animLod;
            const S = window.__S = { frames: 0, time: 0, tier: [{}, {}, {}, {}], player: { frames: 0, upd: 0 }, car: { frames: 0, upd: 0 }, posBad: 0, posChecked: 0, walk: new Map(), stop: false };
            (window.__walks || (window.__walks = [])).push(S.walk);
            for (let t = 0; t < 4; t++) S.tier[t] = { obs: 0, upd: 0, time: 0 };
            const prev = new Map();
            let pt = P.playerAnim.t;
            if (!L.__wrapped) { L.__wrapped = true; const os = L.step.bind(L); L.step = (st, x, z, dt, r, al) => { const v = os(st, x, z, dt, r, al); const S2 = window.__S; if (S2 && !S2.stop && st === g.vehicle) { S2.car.steps++; if (v < 0) S2.car.skips++; } return v; }; }
            S.car.steps = 0; S.car.skips = 0;
            if (!P.__wrapped) {
                P.__wrapped = true;
                const orig = P.update.bind(P);
                P.update = (dt, game) => { orig(dt, game); if (window.__S && !window.__S.stop) window.__rec(dt); };
            }
            window.__rec = (dt) => {
                S.frames++; const rdt = Math.min(0.25, g.rawDt); S.time += rdt;
                // the player
                S.player.frames++; if (P.playerAnim.t !== pt) S.player.upd++; pt = P.playerAnim.t;
                // (the car the player is in: never left waiting by the schedule; a soft-body car is not on it at all and
                // animates in its own syncVisual every frame)
                if (g.mode === 'drive' && g.vehicle) { S.car.frames++; S.car.soft = !!g.vehicle.softHandle || !!g.soft; }
                for (const [p, e] of P.pedFigs) {
                    if (!e.fig.visible || e.rag || !(p.mode === 'walk' || p.mode === 'idle' || p.mode === 'wait' || p.mode === 'return' || p.mode === 'flee')) { prev.delete(p); e.__su = null; continue; }
                    const dx = p.x - L.cx, dz = p.z - L.cz, d2 = dx * dx + dz * dz, t = L.tierAt(d2, L.REACH.people);
                    const q = prev.get(p);
                    const at = e.anim.t, ph = e.anim.phase;
                    if (q && q.tier === t) {
                        const T = S.tier[t]; T.obs++; T.time += rdt; if (at !== q.t) T.upd++;
                        // the figure is where the person is, this frame
                        const b = e.fig.f.base.p; S.posChecked++;
                        if (Math.abs(b.x - e.fig.pos.x) + Math.abs(b.z - e.fig.pos.z) > 1e-3 || !Number.isFinite(b.x)) S.posBad++;
                    }
                    // stride: walk-cycle phase per metre walked, from one animation update of a far walker to its next
                    // (with the schedule off, every frame), and the speed it walked at
                    const ok = t >= 2 && p.mode === 'walk' && (p.cur || 0) > 0.5;
                    if (!ok) e.__su = null;
                    else if (!e.__su || at !== e.__su.t) {
                        const u = e.__su;
                        if (u) { const w = S.walk.get(p) || { ph: 0, m: 0, s: 0 }; w.ph += ph - u.ph; w.m += Math.hypot(p.x - u.x, p.z - u.z); w.s += S.time - u.at; S.walk.set(p, w); }
                        e.__su = { t: at, ph, x: p.x, z: p.z, at: S.time };
                    }
                    if (!q) prev.set(p, { tier: t, t: at, ph, x: p.x, z: p.z }); else { q.tier = t; q.t = at; q.ph = ph; q.x = p.x; q.z = p.z; }
                }
            };
        });
        await page.waitForTimeout(ms);
        return page.evaluate(() => { const S = window.__S; S.stop = true; return { ...S, walk: S.walk.size }; });
    };
    // (townsfolk are made 35 to 145 m from the player and kept to 175 m, so few are ever in the last tier (140 to 175 m):
    // for the in-play part the people's reach is shortened to 110 m, making 88 to 110 m the last tier)
    await page.evaluate(() => { window.__NH.animLod.REACH.people = 110; });
    const st = await watch(secs * 1000);
    const fps = st.frames / st.time;
    console.log(`[animlod] in play: ${st.frames} frames in ${st.time.toFixed(1)} s (${fps.toFixed(0)} a second); figures observed by tier: ${st.tier.map((T) => T.obs).join(' / ')}`);
    check(st.player.upd === st.player.frames, `the player's figure animates every frame (${st.player.upd} of ${st.player.frames})`);
    if (st.car.frames > 20) check(st.car.skips === 0, `the car the player is in is never left waiting (${st.car.skips} waits in ${st.car.frames} frames; ${st.car.steps ? `${st.car.steps} turns on the schedule` : 'not on the schedule at all: a soft-body car, animated by its own code every frame'})`);
    else console.log('[animlod] (the player was not driving: the car check was not made)');
    const T0 = st.tier[0];
    // (a sparse street, the Mini edition's, may bring nobody near the self-driving car in the time: then that is said, and the
    // far tier must have been judged instead)
    if (T0.obs >= 20) check(T0.upd === T0.obs, `townsfolk near the camera animate every frame (${T0.upd} of ${T0.obs})`);
    else console.log(`[animlod] tier 0: too few observed (${T0.obs}) to judge`);
    for (let t = 1; t < 4; t++) {
        const T = st.tier[t];
        if (T.obs < 100) { console.log(`[animlod] tier ${t}: too few observed (${T.obs}) to judge`); if (t === 3) fails.push('tier 3: too few far townsfolk observed'); continue; }
        // updates a second of one figure: its updates over the time it was watched
        const r = T.upd / T.time, w = Math.min(rates[t], fps);
        check(Math.abs(r - w) <= w * 0.2, `townsfolk in tier ${t} animate ${r.toFixed(1)} times a second (want about ${w.toFixed(0)})`);
    }
    check(st.posChecked > 100 && st.posBad === 0, `every townsperson's figure is where the person is, every frame (${st.posBad} wrong of ${st.posChecked})`);

    await page.evaluate(() => { window.__NH.animLod.REACH.people = 175; });
} catch (e) { console.error('[animlod] failed:', e.stack || e.message); fails.push(e.message); } finally { await browser.close(); }
// ---- 4. walking speed unchanged (plain node, the game's own animator, figure and schedule; no randomness)
// A block figure walks a straight line at 1.2, 1.5 and 4 m/s for ten seconds at 60 frames a second, once animated every
// frame and once at each tier's distance (30, 24, 15 a second, by the schedule): the walk cycle per metre walked (the
// stride) and so the speed the legs show must be the same.
try {
    await import('./lib/three-node.mjs');
    const src = (f) => pathToFileURL(path.resolve(here, '..', 'src', f)).href;
    const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
    if (!globalThis.document) globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop, style: {} }) };
    const { FigurePool } = await import(src('game/figure.js'));
    const { Animator, ANIM_EVENTS } = await import(src('game/poses.js'));
    const { AnimLod } = await import(src('core/animlod.js'));
    ANIM_EVENTS.ground = () => 0; ANIM_EVENTS.surface = () => 'ground';
    const pool = new FigurePool({ add() {}, remove() {} }, 200, { blocks: true });
    const rnd = Math.random;
    const walk = (dist, speed) => {
        let sd = 7; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);      // (the same figure and gait each time)
        const fig = pool.make({ height: 1, width: 1, build: 1, female: false }), an = new Animator(fig), A = new AnimLod(), st = {};
        const dt = 1 / 60; let z = 0, n = 0, ph0 = 0, z0 = 0, zl = 0;
        for (let f = 0; f < 600; f++) {
            z += speed * dt; fig.pos.set(0, 0, z);
            A.begin(dt, { x: -dist, z }, 1300);
            const adt = A.step(st, 0, z, dt, 175);
            if (adt < 0) { fig.drawKept(); continue; }
            an.move(speed, adt); an.update(adt); fig.solve(); fig.draw(); n++; zl = z;
            if (f === 120) { ph0 = an.phase; z0 = z; }
        }
        Math.random = rnd;
        return { perM: (an.phase - ph0) / (zl - z0), rate: n / 10 };
    };
    for (const speed of [1.2, 1.5, 4]) {
        const base = walk(5, speed);
        for (const [dist, t] of [[70, 1], [110, 2], [160, 3]]) {
            const r = walk(dist, speed), d = Math.abs(r.perM / base.perM - 1);
            check(d < 0.02 && Math.abs(r.rate - rates[t]) < rates[t] * 0.1, `walking at ${speed} m/s, ${dist} m away (tier ${t}, ${r.rate.toFixed(1)} updates a second): stride ${r.perM.toFixed(3)} rad/m against ${base.perM.toFixed(3)} every frame (${(d * 100).toFixed(2)} %)`);
        }
    }
} catch (e) { console.error('[animlod] the walking check failed:', e.stack || e.message); fails.push(e.message); }
console.log(fails.length ? `[animlod] ${fails.length} failed` : '[animlod] all passed');
process.exit(fails.length ? 1 : 0);
