// Round 29 (sbs-r29-mini720): the Mini edition's built-in benchmark, for the owner's Chromebook.
//
// What it does: a fixed course of about 75 seconds that the game plays by itself, timing every frame drawn on the
// screen by the browser's own frame clock (requestAnimationFrame), then a results panel with a copyable summary:
//   settle   4 s   the car is put on the start lane in Downtown (the new game's start), at 12:00, standing (not counted)
//   drive   38 s   the car follows a route along the road plan through the city, with the traffic and the people
//   crash    7 s   it turns into the nearest traffic car ahead (or the kerb side) at full throttle: a real crash
//   walk    26 s   the player gets out and runs along the pavement near the people
// The numbers (all over the drive, crash and walk, about 71 s):
//   average fps          1000 / the mean time between two frames drawn
//   1 % low, 0.1 % low   1000 / the mean of the slowest 1 % (0.1 %) of those times (the stricter way of quoting it)
//   worst frame          the single longest time, ms
//   late frames          frames on screen longer than 37 ms (slower than 27 a second)
//   internal resolution  the canvas's size and the share of it the scene was drawn at (dynamic resolution), lowest seen
//   PASS / FAIL          average 29.5 fps or better AND 1 % low 27 fps or better
//
// After the run: the last result of each Mini look on this computer is kept in the browser and shown with this one, and a
// 1 % low under 27 picks the Retro look for the next start (opts.pickRetro, game.js installBench).
//
// Started from the pause menu ("Benchmark (75 s)") or with F9 in play; F9 or Esc stops it. The game's own frame guard
// stays on during the run (what the player would get); the settings are not changed, the hour is put back at the end.
// This file imports nothing: the round's test (web/test/r29mini.mjs) runs the same course in older builds as well.

export const BENCH_PHASES = [['settle', 4], ['drive', 38], ['crash', 7], ['walk', 26]];
export const BENCH_PASS = { avg: 29.5, low1: 27 };

export function installMiniBench(game, opts = {}) {
    const N = 8192;
    const B = {
        on: false, phase: '', phaseT: 0, t: 0, result: null, crashes: 0, log: [],
        iv: new Float32Array(N), cpu: new Float32Array(N), ph: new Uint8Array(N), n: 0,
        sortBuf: new Float32Array(N),
        pts: null, at: 0, prevStamp: 0, hour0: null, minScale: 1, maxFloor: 0, drawnMin: null,
        quiet: !!opts.quiet,
    };
    const plan = () => game.world && game.world.plan;
    const pIndex = (name) => BENCH_PHASES.findIndex((p) => p[0] === name);

    // ---- the route: Dijkstra on the road plan (travel time as the cost), to the junction farthest in a straight line
    // within maxM metres of road
    B.route = (x0, z0, maxM = 1800) => {
        const P = plan(), nodes = P.nodes, edges = P.edges, n = nodes.length;
        const nr = P.nearestRoad(x0, z0, 3000); if (!nr) return null;
        const from = nr.edge.a, speed = [32, 19, 13, 13, 26, 11, 13];
        const dist = new Float64Array(n).fill(Infinity), len = new Float64Array(n), came = new Int32Array(n).fill(-1), cameE = new Int32Array(n).fill(-1), done = new Uint8Array(n);
        const heap = [];
        const push = (c, i) => { heap.push([c, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; const t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; } };
        const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { let m = k; const a = k * 2 + 1, b = a + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; const q = heap[m]; heap[m] = heap[k]; heap[k] = q; k = m; } } return t; };
        dist[from] = 0; push(0, from);
        let best = -1, bestScore = -Infinity;
        while (heap.length) {
            const [c, i] = pop();
            if (done[i]) continue;
            done[i] = 1;
            if (len[i] > maxM) continue;
            const sc = len[i] < 600 ? -1 : Math.hypot(nodes[i].x - x0, nodes[i].z - z0);
            if (sc > bestScore) { bestScore = sc; best = i; }
            for (const ei of nodes[i].edges) {
                const e = edges[ei], fwd = e.a === i, j = fwd ? e.b : e.a;
                if (done[j] || (e.overWater && e.cls === 5)) continue;
                if (e.fw && e.oneway && (e.oneway > 0) !== fwd) continue;
                const nc = c + e.len / (speed[e.cls] || 15);
                if (nc < dist[j]) { dist[j] = nc; len[j] = len[i] + e.len; came[j] = i; cameE[j] = ei; push(nc, j); }
            }
        }
        if (best < 0) return null;
        const out = [];
        for (let i = best; i >= 0; i = came[i]) out.push({ x: nodes[i].x, z: nodes[i].z, cls: cameE[i] >= 0 ? edges[cameE[i]].cls : 2 });
        out.reverse();
        return out.length > 2 ? out : null;
    };

    // the point `ahead` metres on along the route from the nearest stretch, `side` metres to the right of it
    const track = (x, z, ahead, side) => {
        const P = B.pts;
        let bi = B.at, bd = 1e18, bt = 0;
        for (let i = B.at; i < Math.min(P.length - 1, B.at + 5); i++) {
            const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
            const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
            const d = (a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2;
            if (d < bd) { bd = d; bi = i; bt = t; }
        }
        B.at = bi;
        let rem = ahead, i = bi, t = bt, tx = 0, tz = 0, dirx = 0, dirz = 1;
        for (;;) {
            const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, left = l * (1 - t);
            dirx = dx / l; dirz = dz / l;
            if (rem <= left || i >= P.length - 2) { const u = Math.min(1, t + rem / l); tx = a.x + dx * u; tz = a.z + dz * u; break; }
            rem -= left; i++; t = 0;
        }
        const T = B._tr || (B._tr = { x: 0, z: 0, dx: 0, dz: 1, end: false, bi: 0, bt: 0 });
        T.x = tx - dirz * side; T.z = tz + dirx * side; T.dx = dirx; T.dz = dirz; T.end = bi >= P.length - 2 && bt > 0.9; T.bi = bi; T.bt = bt;
        return T;
    };
    const fwdOf = (v) => { const y = v.yaw !== undefined ? v.yaw : 0; if (v.forward && B._fv) return v.forward(B._fv); return { x: Math.sin(y), z: Math.cos(y) }; };

    // ---- the autopilot: the input the player would give, written over the keyboard's each frame
    const poll = game.input.poll.bind(game.input);
    game.input.poll = () => {
        poll();
        if (!B.on || game.state !== 'playing') return;
        const s = game.input.state;
        const v = game.vehicle;
        if (B.phase === 'settle') { s.throttle = 0; s.brake = 1; s.steer = 0; s.handbrake = 1; return; }
        if ((B.phase === 'drive' || B.phase === 'crash') && v && v.pos && game.mode === 'drive' && B.pts) {
            if (!B._fv && game.camera) B._fv = game.camera.position.clone();
            const f = fwdOf(v), sp = v.speed || 0;
            let tx, tz, want;
            if (B.phase === 'drive') {
                const T = track(v.pos.x, v.pos.z, 10 + sp * 0.7, 2.2);
                if (T.end) { B.pts.reverse(); B.at = 0; }
                tx = T.x; tz = T.z;
                // the speed by the road's class, less into a bend ahead (braking at 4.5 m/s2)
                const P = B.pts, bi = T.bi;
                want = [26, 17, 12, 12, 22, 10, 12][P[Math.min(P.length - 1, bi + 1)].cls] || 13;
                let dist = 0;
                for (let k = bi; k + 2 < P.length && dist < 250; k++) {
                    const p0 = P[k], p1 = P[k + 1], p2 = P[k + 2];
                    const ax = p1.x - p0.x, az = p1.z - p0.z, cx = p2.x - p1.x, cz = p2.z - p1.z, la = Math.hypot(ax, az) || 1, lc = Math.hypot(cx, cz) || 1;
                    const bend = Math.acos(Math.max(-1, Math.min(1, (ax * cx + az * cz) / (la * lc))));
                    if (k > bi) dist += la; else dist += la * (1 - T.bt);
                    if (bend > 0.12) { const vb = Math.max(5, Math.min(30, 6.5 / bend)); want = Math.min(want, Math.sqrt(vb * vb + 2 * 4.5 * Math.max(0, dist - 6))); }
                }
                // the traffic gives way: a car right in front is taken off the road (a queue at the lights would make
                // every run different); the traffic makes another one elsewhere, so its work stays the same
                const ag = game.traffic && game.traffic.agents;
                if (ag) {
                    const reach = 14 + sp * 1.6;
                    for (let k = ag.length - 1; k >= 0; k--) {
                        const q = ag[k], qx = q.x - v.pos.x, qz = q.z - v.pos.z, along = qx * f.x + qz * f.z;
                        if (along < -2 || along > reach || Math.abs(qx * f.z - qz * f.x) > 3.6) continue;
                        game.traffic.remove(q);
                    }
                }
                if (v.damage > 0.22 && v.repair) v.repair();
            } else {
                // the crash: at the nearest traffic car ahead, or 45 degrees to the right of the road, flat out
                if (!B.crashAim) {
                    let best = null, bd = 90 * 90;
                    const ag = game.traffic && game.traffic.agents;
                    if (ag) for (const q of ag) { const qx = q.x - v.pos.x, qz = q.z - v.pos.z, d = qx * qx + qz * qz, along = qx * f.x + qz * f.z; if (along > 8 && d < bd && Math.abs(qx * f.z - qz * f.x) < along) { bd = d; best = q; } }
                    B.crashAim = best ? { agent: best } : { x: v.pos.x + (f.x * 0.7 - f.z * 0.7) * 60, z: v.pos.z + (f.z * 0.7 + f.x * 0.7) * 60 };
                    B.log.push(`crash at ${best ? 'a traffic car' : 'the kerb side'}`);
                }
                const A = B.crashAim;
                if (A.agent && game.traffic.agents.indexOf(A.agent) < 0) A.agent = null;
                if (A.agent) { tx = A.agent.x; tz = A.agent.z; A.x = tx; A.z = tz; } else { tx = A.x; tz = A.z; }
                want = B.crashes ? 0 : 30;
            }
            const ex = tx - v.pos.x, ez = tz - v.pos.z, el = Math.hypot(ex, ez) || 1;
            const cross = (f.x * ez - f.z * ex) / el, dot = (f.x * ex + f.z * ez) / el;
            const steer = Math.max(-1, Math.min(1, Math.atan2(cross, dot) * 1.6));
            const fs = v.vel ? v.vel.x * f.x + v.vel.z * f.z : sp;
            s.steer = steer; s.handbrake = 0;
            if (fs < want - 1) { s.throttle = B.phase === 'crash' ? 1 : Math.max(0.25, (fs < 6 ? 0.7 : 1) - Math.abs(steer) * 0.6); s.brake = 0; } else if (fs > want + 3) { s.throttle = 0; s.brake = Math.min(1, (fs - want) / 8); } else { s.throttle = 0.35; s.brake = 0; }
            // stuck against something while driving: back onto the route a little further on
            if (B.phase === 'drive') {
                B.stuck = sp < 0.6 ? (B.stuck || 0) + 1 : 0;
                if (B.stuck > 90) { const T = track(v.pos.x, v.pos.z, 12, 2.2); v.place(T.x, game.world.groundAt(T.x, T.z, 1e9), T.z, Math.atan2(T.dx, T.dz)); B.stuck = 0; B.log.push('put back on the route'); }
            }
            return;
        }
        if (B.phase === 'walk' && game.mode !== 'drive' && game.player && B.pts) {
            const p = game.player.pos;
            const T = track(p.x, p.z, 6, B.walkSide || 7.5);
            if (T.end) { B.pts.reverse(); B.at = 0; }
            const want = Math.atan2(T.x - p.x, T.z - p.z), camYaw = game.rig ? game.rig.yaw : 0;
            const rel = want - camYaw;
            s.moveX = -Math.sin(rel); s.moveY = Math.cos(rel); s.run = 1; s.jump = 0;
            // the camera turns behind the runner, as a player's mouse would
            let d = camYaw - want; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
            s.lookX = Math.max(-0.04, Math.min(0.04, d * 0.08));
            // walled in: the other pavement
            const moved = B._wp ? Math.hypot(p.x - B._wp.x, p.z - B._wp.z) : 1;
            B._wp = B._wp || { x: 0, z: 0 }; B._wp.x = p.x; B._wp.z = p.z;
            B.wstuck = moved < 0.02 ? (B.wstuck || 0) + 1 : 0;
            if (B.wstuck > 45) { B.walkSide = -(B.walkSide || 7.5); B.wstuck = 0; B.log.push('other pavement'); }
        }
    };

    // ---- the crash count: the player's car hitting something hard
    const onCrash = game.onCrash.bind(game);
    game.onCrash = (car, impact, px, py, pz) => { if (B.on && B.phase === 'crash' && car === game.vehicle && impact > 3) { if (!B.crashes) B.log.push(`crash: impact ${impact.toFixed(1)} m/s`); B.crashes++; } return onCrash(car, impact, px, py, pz); };

    // ---- the frames: every frame drawn, timed by the browser's frame clock
    const frame = game.frame.bind(game);
    game.frame = (stamp) => {
        const f0 = game.stats.frames, c0 = performance.now();
        frame(stamp);
        if (game.stats.frames === f0) return;
        const c1 = performance.now();
        if (!B.on) return;
        const st = stamp !== undefined ? stamp : c0;
        B.step(st, c1 - c0);
    };

    B.step = (stamp, cpuMs) => {
        if (game.state !== 'playing') { B.away = (B.away || 0) + 1; if (B.away > 2 && game.state === 'paused') B.stop('stopped (the game was paused)'); B.prevStamp = 0; return; }
        B.away = 0;
        const dt = Math.min(0.25, game.rawDt || 0.033);
        B.t += dt; B.phaseT += dt;
        const pi = pIndex(B.phase);
        if (pi > 0 && B.prevStamp > 0 && B.n < N) {
            const iv = stamp - B.prevStamp;
            if (iv > 0 && iv < 5000) { B.iv[B.n] = iv; B.cpu[B.n] = cpuMs; B.ph[B.n] = pi; B.n++; }
        }
        B.prevStamp = stamp;
        if (pi > 0) {
            const d = game.dynRes; if (d && d.on && d.scale < B.minScale) B.minScale = d.scale;
            const F = game.tuner && game.tuner.floor; if (F && F.level > B.maxFloor) B.maxFloor = F.level;
            const r = B.drawn(); if (!B.drawnMin) B.drawnMin = [r[0], r[1]]; else if (r[1] < B.drawnMin[1]) { B.drawnMin[0] = r[0]; B.drawnMin[1] = r[1]; }
        }
        if (B.onFrame) B.onFrame();
        if (B.phaseT >= BENCH_PHASES[pi][1]) B.next(pi + 1);
    };
    // the size the scene is drawn at: [width, height]
    B.drawn = () => {
        const pl = game.post && game.post.pipeline;
        const o = B._dr || (B._dr = [0, 0]);
        if (pl && pl.w > 0 && pl.h > 0) { o[0] = pl.w; o[1] = pl.h; return o; }
        const c = game.renderer.domElement; o[0] = c.width; o[1] = c.height; return o;
    };

    B.next = (i) => {
        if (i >= BENCH_PHASES.length) { B.finish(); return; }
        B.phase = BENCH_PHASES[i][0]; B.phaseT = 0;
        if (!B.quiet && game.ui) game.ui.message(`Benchmark: ${B.phase} (${i}/${BENCH_PHASES.length - 1})`, 2);
        if (B.phase === 'drive') { B.at = 0; const v = game.vehicle; if (v) v.controls && (v.controls.handbrake = 0); }
        if (B.phase === 'crash') { B.crashAim = null; B.crashes = 0; }
        if (B.phase === 'walk') {
            if (game.mode === 'drive' && game.vehicle) game.exitVehicle(true);
            B.walkSide = 7.5; B.wstuck = 0; B._wp = null;
            const p = game.player && game.player.pos;
            if (p) { const T = track(p.x, p.z, 0, 0); B.at = T.bi; }
        }
    };

    B.start = () => {
        if (B.on || game.state !== 'playing' || !plan()) return false;
        B.on = true; B.n = 0; B.t = 0; B.result = null; B.log = []; B.minScale = game.dynRes && game.dynRes.on ? game.dynRes.scale : 1; B.maxFloor = 0; B.drawnMin = null; B.prevStamp = 0; B.crashes = 0;
        B.panel(null);
        // in the player's own car, on the new game's start lane, at noon
        if (game.mode !== 'drive' || !game.vehicle) { if (game.ownCar) { const c = game.ownCar; if (game.player && game.player.pos && c.place) c.place(game.player.pos.x, game.world.groundAt(game.player.pos.x, game.player.pos.z), game.player.pos.z, 0); game.enterVehicle(c, true); } }
        const v = game.vehicle;
        if (!v) { B.on = false; if (game.ui) game.ui.message('Benchmark: no car to drive', 3); return false; }
        if (v.repair) v.repair();
        const sp = game.startSpot ? game.startSpot() : null;
        if (sp) v.place(sp.x, game.world.groundAt(sp.x, sp.z, 1e9), sp.z, sp.yaw);
        B.hour0 = game.hour; game.hour = 12;
        const x0 = sp ? sp.x : v.pos.x, z0 = sp ? sp.z : v.pos.z;
        B.pts = B.route(x0, z0);
        if (!B.pts) { B.on = false; if (game.ui) game.ui.message('Benchmark: no route found here', 3); return false; }
        // facing along the route's first stretch, on its right-hand lane
        const a = B.pts[0], b = B.pts[1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
        const x = a.x + dx * Math.min(12, l * 0.3) - dz * 2.2, z = a.z + dz * Math.min(12, l * 0.3) + dx * 2.2;
        v.place(x, game.world.groundAt(x, z, 1e9), z, Math.atan2(dx, dz));
        B.at = 0;
        B.next(0);
        if (!B.quiet && game.ui) game.ui.message('Benchmark: about 75 seconds, hands off (F9 or Esc stops it)', 4);
        return true;
    };
    B.stop = (why = 'stopped') => {
        if (!B.on) return;
        B.on = false; B.phase = '';
        if (B.hour0 !== null) { game.hour = B.hour0; B.hour0 = null; }
        const s = game.input.state; s.throttle = 0; s.brake = 0; s.steer = 0; s.moveX = 0; s.moveY = 0; s.run = 0; s.lookX = 0;
        if (!B.quiet && game.ui) game.ui.message(`Benchmark ${why}`, 3);
    };
    B.finish = () => {
        B.result = B.summary();
        B.stop('finished');
        if (game.ownCar && game.ownCar.repair) game.ownCar.repair();
        if (!B.quiet) B.panel(B.result);
        if (B.onDone) B.onDone(B.result);
    };

    // ---- the numbers (no allocation per frame: worked out once, at the end)
    const lowsOf = (from, to, ph) => {
        const a = B.sortBuf; let k = 0, sum = 0, cs = 0;
        for (let i = from; i < to; i++) { if (ph && B.ph[i] !== ph) continue; a[k++] = B.iv[i]; sum += B.iv[i]; cs += B.cpu[i]; }
        if (!k) return null;
        const s = a.subarray(0, k); s.sort();
        const mean = (m) => { let x = 0; for (let i = k - m; i < k; i++) x += s[i]; return x / m; };
        const l1 = mean(Math.max(1, Math.round(k * 0.01))), l01 = mean(Math.max(1, Math.round(k * 0.001)));
        let late = 0, late50 = 0; for (let i = 0; i < k; i++) { if (s[i] > 37) late++; if (s[i] > 50) late50++; }
        return { n: k, avgMs: sum / k, fps: 1000 / (sum / k), low1: 1000 / l1, low01: 1000 / l01, worst: s[k - 1], p99: s[Math.min(k - 1, Math.floor(k * 0.99))], late, late50, cpu: cs / k };
    };
    B.summary = () => {
        const all = lowsOf(0, B.n, 0) || { n: 0, fps: 0, low1: 0, low01: 0, worst: 0, late: 0, late50: 0, cpu: 0, avgMs: 0, p99: 0 };
        const per = {};
        for (let i = 1; i < BENCH_PHASES.length; i++) per[BENCH_PHASES[i][0]] = lowsOf(0, B.n, i);
        // the CPU time per frame (the game's own work: script and the drawing calls), its 99th percentile
        const c = B.sortBuf; for (let i = 0; i < B.n; i++) c[i] = B.cpu[i];
        const cs = c.subarray(0, B.n); cs.sort();
        const cpu99 = B.n ? cs[Math.min(B.n - 1, Math.floor(B.n * 0.99))] : 0;
        const cv = game.renderer.domElement, d = game.dynRes, F = game.tuner && game.tuner.floor;
        const drawnEnd = B.drawn().slice();
        const pass = all.fps >= BENCH_PASS.avg && all.low1 >= BENCH_PASS.low1;
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
        let gpu = '';
        try { gpu = (game.settings.device && game.settings.device.raw) || ''; } catch (e) { gpu = ''; }
        const hz = game.pacing ? 1000 / game.pacing.period : 0;
        const r = {
            pass, frames: all.n, fps: all.fps, low1: all.low1, low01: all.low01, worst: all.worst, p99: all.p99, late: all.late, late50: all.late50,
            cpuAvg: all.cpu, cpu99, per, canvas: [cv.width, cv.height], window: [typeof window !== 'undefined' ? window.innerWidth : 0, typeof window !== 'undefined' ? window.innerHeight : 0],
            drawnEnd, drawnMin: B.drawnMin || drawnEnd, minScale: B.minScale, scaleEnd: d && d.on ? d.scale : 1, floorMax: B.maxFloor, floorEnd: F ? F.level : 0,
            look: game.miniLook || (game.miniGuard ? game.miniGuard.state().look : ''), crashes: B.crashes, hz, gpu, ua, log: B.log.slice(0, 12), edition: (typeof window !== 'undefined' && window.__NH_EDITION) || '',
        };
        // (the last result of each look on this computer, kept in the browser: the text shows them side by side)
        r.others = [];
        try {
            const H = JSON.parse(localStorage.getItem('sbs.mini.bench') || '{}') || {};
            if (r.look) H[r.look] = { fps: +r.fps.toFixed(1), low1: +r.low1.toFixed(1), worst: +r.worst.toFixed(1), drawn: `${drawnEnd[0]}x${drawnEnd[1]}`, pass: pass, at: new Date().toISOString().slice(0, 16) };
            localStorage.setItem('sbs.mini.bench', JSON.stringify(H));
            for (const k of ['modern', 'classic', 'retro']) if (H[k] && k !== r.look) r.others.push([k, H[k]]);
        } catch (e) { /* no storage: no history */ }
        // the automatic choice: a 1 % low under 27 picks the Retro look for the next start (the game's own rule, opts.pickRetro)
        r.retroPicked = !pass && r.low1 < BENCH_PASS.low1 && !!(opts.pickRetro && opts.pickRetro());
        r.text = B.text(r);
        return r;
    };
    const f1 = (x) => (x || 0).toFixed(1);
    B.text = (r) => {
        const line = (name, p) => (p ? `  ${name.padEnd(6)} ${f1(p.fps).padStart(5)} fps avg, 1% low ${f1(p.low1).padStart(5)}, worst ${f1(p.worst).padStart(6)} ms, late ${p.late}` : `  ${name.padEnd(6)} (no frames)`);
        return [
            `SBS Mini benchmark - ${r.pass ? 'PASS' : 'FAIL'} vs 30 fps average and 27 fps 1% low - ${r.look || '?'} look`,
            `Average ${f1(r.fps)} fps | 1% low ${f1(r.low1)} fps | 0.1% low ${f1(r.low01)} fps | worst frame ${f1(r.worst)} ms`,
            `Frames ${r.frames}, late (over 37 ms) ${r.late}, over 50 ms ${r.late50}; CPU per frame ${f1(r.cpuAvg)} ms avg, ${f1(r.cpu99)} ms 99th`,
            `Internal resolution ${r.drawnEnd[0]} x ${r.drawnEnd[1]} at the end, lowest ${r.drawnMin[0]} x ${r.drawnMin[1]} (canvas ${r.canvas[0]} x ${r.canvas[1]}, window ${r.window[0]} x ${r.window[1]}, screen ${Math.round(r.hz)} Hz)`,
            `Frame guard: lowest scale ${Math.round(r.minScale * 100)} %, quality steps taken ${r.floorMax} (at the end ${r.floorEnd}); look ${r.look || '-'}; crash ${r.crashes ? 'yes' : 'no'}`,
            'By part:',
            line('drive', r.per.drive), line('crash', r.per.crash), line('walk', r.per.walk),
            ...r.others.map(([k, o]) => `Earlier run, ${k} look (${o.at}): ${o.fps} fps avg, 1% low ${o.low1}, worst ${o.worst} ms at ${o.drawn} - ${o.pass ? 'PASS' : 'FAIL'}`),
            ...(r.retroPicked ? ['1% low under 27: the Retro look is chosen for the next start (reload the page to use it, then run the benchmark again)'] : []),
            `Graphics: ${r.gpu || 'unknown'}`,
            `Browser: ${r.ua}`,
        ].join('\n');
    };

    // ---- the results panel
    B.panel = (r) => {
        if (typeof document === 'undefined') return;
        let el = document.getElementById('minibench');
        if (!r) { if (el) el.remove(); return; }
        if (!el) {
            el = document.createElement('div');
            el.id = 'minibench';
            el.setAttribute('role', 'dialog');
            el.setAttribute('aria-label', 'Benchmark results');
            el.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;max-width:min(94vw,760px);width:94vw;box-sizing:border-box;padding:1rem 1.1rem;border-radius:0.6rem;background:rgba(5,26,83,0.96);color:#fff6ee;font:0.85rem/1.35 system-ui,sans-serif;box-shadow:0 0.4rem 2rem rgba(0,0,0,0.5)';
            (document.getElementById('app') || document.body).appendChild(el);
        }
        const big = (label, v, ok) => `<div style="flex:1 1 7rem;padding:0.45rem 0.6rem;border-radius:0.4rem;background:rgba(255,255,255,0.07)"><div style="font-size:0.72rem;opacity:0.8">${label}</div><div style="font-size:1.35rem;font-weight:800;color:${ok === undefined ? '#00abeb' : ok ? '#5fe08f' : '#ff6b7d'}">${v}</div></div>`;
        el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;margin-bottom:0.6rem"><b style="font-size:1.05rem">Benchmark results</b><b style="padding:0.15rem 0.7rem;border-radius:0.4rem;background:${r.pass ? '#1f8a4c' : '#b3263a'}">${r.pass ? 'PASS' : 'FAIL'}</b></div>`
            + `<div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-bottom:0.6rem">${big('Average', f1(r.fps) + ' fps', r.fps >= BENCH_PASS.avg)}${big('1% low', f1(r.low1) + ' fps', r.low1 >= BENCH_PASS.low1)}${big('0.1% low', f1(r.low01) + ' fps')}${big('Worst frame', f1(r.worst) + ' ms')}${big('Internal resolution', r.drawnEnd[0] + ' x ' + r.drawnEnd[1])}</div>`
            + `<div style="margin-bottom:0.4rem;opacity:0.9">Look: <b>${r.look || '-'}</b>. Goal: 30 fps average and 27 fps 1% low. Copy the text below and send it back.${r.retroPicked ? ' <b style="color:#ffc837">The Retro look is chosen for the next start: reload the page, then run the benchmark again.</b>' : ''}</div>`
            + '<textarea id="minibenchtext" readonly spellcheck="false" style="width:100%;box-sizing:border-box;height:11.5rem;font:0.72rem/1.3 ui-monospace,Menlo,Consolas,monospace;background:#020c2b;color:#fff6ee;border:1px solid rgba(255,255,255,0.2);border-radius:0.35rem;padding:0.4rem"></textarea>'
            + '<div style="display:flex;gap:0.5rem;margin-top:0.6rem;justify-content:flex-end"><button type="button" data-b="copy" style="padding:0.4rem 0.9rem;border-radius:0.35rem;border:0;background:#ffc837;color:#051a53;font-weight:800;cursor:pointer">Copy text</button><button type="button" data-b="again" style="padding:0.4rem 0.9rem;border-radius:0.35rem;border:0;background:#00abeb;color:#051a53;font-weight:800;cursor:pointer">Run again</button><button type="button" data-b="close" style="padding:0.4rem 0.9rem;border-radius:0.35rem;border:1px solid rgba(255,255,255,0.4);background:transparent;color:#fff6ee;cursor:pointer">Close</button></div>';
        const ta = el.querySelector('#minibenchtext'); ta.value = r.text;
        el.onclick = (e) => {
            const b = e.target && e.target.getAttribute ? e.target.getAttribute('data-b') : null;
            if (b === 'copy') {
                ta.focus(); ta.select();
                let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; }
                if (!ok && navigator.clipboard) navigator.clipboard.writeText(r.text).then(() => {}, () => {});
                e.target.textContent = 'Copied';
            } else if (b === 'close') { B.panel(null); if (game.canvas) game.canvas.focus(); }
            else if (b === 'again') { B.panel(null); B.start(); }
            e.stopPropagation();
        };
        try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) { /* the pointer stays */ }
    };

    // ---- F9: start or stop
    if (typeof window !== 'undefined' && !opts.noKeys) window.addEventListener('keydown', (e) => {
        if (e.code !== 'F9' || e.repeat) return;
        e.preventDefault();
        if (B.on) B.stop(); else if (game.state === 'playing') B.start();
    });
    game.miniBench = B;
    return B;
}
