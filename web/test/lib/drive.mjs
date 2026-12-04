// Page-side helpers for the scripted drives of round 20 (drive_stutter.mjs, ground_holes.mjs,
// worker_physics.mjs, background.mjs). DRIVE runs in the page and defines window.__D:
//
//   D.route(kinds, maxKm)     a route along the road plan from the player's car to a far junction in a district of
//                             one of `kinds` (farm, forest, ...): a list of { x, z, cls } points; highways are preferred
//   D.follow(points, speeds)  the autopilot: the car follows the points (pure pursuit), at a speed by the road's class
//   D.rail(points, speed)     the car is carried along the points at a fixed speed (m/s), whatever its engine can do:
//                             for crossing the map faster than any car drives
//   D.fixedStep(hz)           every frame is 1/hz s of game time whatever the wall clock says (software drawing is slow)
//   D.record()                wraps game.frame: script time per frame, the parts of the heavy ones
//   D.groundCheck()           rays from the camera through the lower part of the picture against what is drawn of the
//                             ground (terrain chunks, the far ring's land, road and ground meshes, water): the share
//                             of rays that hit nothing ("holes"), and where
//
// Nothing here is part of the game.

export const DRIVE = () => {
    const g = window.__NH, plan = g.world.plan;
    const D = window.__D = { mode: '', pts: null, at: 0, done: false, speedFor: [32, 19, 13, 13, 26, 11, 13], rows: [], heavy: [], on: false };
    const V3 = g.camera.position.constructor;

    // ---- the player's own car, on the road
    D.car = () => {
        if (g.mode !== 'drive' || !g.vehicle) {
            if (g.ownCar) g.enterVehicle(g.ownCar, true);
        }
        return g.vehicle;
    };
    D.putOnRoad = (x, z) => {
        const v = D.car();
        const nr = plan.nearestRoad(x, z, 3000);
        const s = g.laneSpot(nr.edge, nr.t);
        v.place(s.x, g.world.groundAt(s.x, s.z), s.z, s.yaw);
        return { x: s.x, z: s.z };
    };

    // ---- a route on the road plan (Dijkstra, time as the cost so that highways are taken)
    D.kindAt = (x, z) => { const d = plan.district(x, z); const DI = g.world.content && g.world.content.DISTRICTS; return d; };
    D.route = (pick, maxM = 9000) => {
        const v = D.car(), nodes = plan.nodes, edges = plan.edges, n = nodes.length;
        const from = plan.nearestRoad(v.pos.x, v.pos.z, 3000).edge.a;
        const dist = new Float64Array(n).fill(Infinity), len = new Float64Array(n), came = new Int32Array(n).fill(-1), cameE = new Int32Array(n).fill(-1), done = new Uint8Array(n);
        // (a plain binary heap of [cost, node])
        const heap = [];
        const push = (c, i) => { heap.push([c, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
        const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { let m = k; const a = k * 2 + 1, b = a + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return t; };
        dist[from] = 0; push(0, from);
        let best = -1, bestScore = -Infinity;
        while (heap.length) {
            const [c, i] = pop();
            if (done[i]) continue;
            done[i] = 1;
            if (len[i] > maxM) continue;
            const sc = pick(nodes[i], len[i]);
            if (sc > bestScore) { bestScore = sc; best = i; }
            for (const ei of nodes[i].edges) {
                const e = edges[ei], fwd = e.a === i, j = fwd ? e.b : e.a;
                if (done[j] || e.overWater && e.cls === 5) continue;
                if (e.fw && e.oneway && (e.oneway > 0) !== fwd) continue;      // (round 22: never the wrong way along a freeway's carriageway)
                const sp = D.speedFor[e.cls] || 15;
                const nc = c + e.len / sp;
                if (nc < dist[j]) { dist[j] = nc; len[j] = len[i] + e.len; came[j] = i; cameE[j] = ei; push(nc, j); }
            }
        }
        if (best < 0) return null;
        const out = [];
        for (let i = best; i >= 0; i = came[i]) out.push({ x: nodes[i].x, z: nodes[i].z, y: nodes[i].y, cls: cameE[i] >= 0 ? edges[cameE[i]].cls : 2 });      // (round 22: with the road's height, so that the rail keeps to the route's own level under or on a deck)
        out.reverse();
        out.length_m = len[best];
        return out;
    };
    // a far junction, the further the better, in the countryside (few edges close together: long edges)
    D.routeFar = (maxM = 9000) => {
        const v = D.car(), x0 = v.pos.x, z0 = v.pos.z;
        return D.route((nd, l) => (l < 1500 ? -1 : Math.hypot(nd.x - x0, nd.z - z0)), maxM);
    };

    // ---- following it
    const poll = g.input.poll.bind(g.input);
    const _f = new V3();
    g.input.poll = () => {
        poll();
        if (g.state !== 'playing' || !D.pts || D.done) return;
        let v = g.vehicle; if (!v || !v.pos || g.mode !== 'drive') { D.out = (D.out || 0) + 1; if (D.out < 120) return; D.out = 0; D.outs = (D.outs || 0) + 1; D.why = (D.why || '') + ` out at ${v && v.pos ? Math.round(v.pos.x) + ',' + Math.round(v.pos.z) : '?'} mode ${g.mode} sunk ${g.sunk || 0} health ${g.weapons ? Math.round(g.weapons.health) : '?'} damage ${g.ownCar ? (g.ownCar.damage || 0).toFixed(2) : '?'};`; if (g.ownCar && g.ownCar.repair) g.ownCar.repair(); if (g.weapons) { g.weapons.health = 100; g.weapons.down = false; } v = D.car(); if (!v || !v.pos) return; D.wrong = 999; }
        const P = D.pts, s = g.input.state;
        // the stretch the car is on: the nearest of the next few
        let bi = D.at, bd = 1e18, bt = 0;
        for (let i = D.at; i < Math.min(P.length - 1, D.at + 4); i++) {
            const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
            const t = Math.max(0, Math.min(1, ((v.pos.x - a.x) * dx + (v.pos.z - a.z) * dz) / l2));
            const d = (a.x + dx * t - v.pos.x) ** 2 + (a.z + dz * t - v.pos.z) ** 2;
            if (d < bd) { bd = d; bi = i; bt = t; }
        }
        D.at = bi;
        if (bi >= P.length - 2 && bt > 0.9) { D.done = true; s.throttle = 0; s.brake = 1; return; }
        if (D.mode === 'rail') return;
        // the point to steer at: `look` metres on along the route; on the right-hand lane
        const sp = v.speed || 0, look = 10 + sp * 0.7;
        let rem = look, i = bi, t = bt, tx = 0, tz = 0, dirx = 0, dirz = 1;
        for (;;) {
            const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, left = l * (1 - t);
            dirx = dx / l; dirz = dz / l;
            if (rem <= left || i >= P.length - 2) { const u = Math.min(1, t + rem / l); tx = a.x + dx * u; tz = a.z + dz * u; break; }
            rem -= left; i++; t = 0;
        }
        tx += -dirz * 2.2; tz += dirx * 2.2;
        const f = v.forward ? v.forward(_f) : { x: Math.sin(v.yaw), z: Math.cos(v.yaw) };
        const ex = tx - v.pos.x, ez = tz - v.pos.z, el = Math.hypot(ex, ez) || 1;
        const cross = (f.x * ez - f.z * ex) / el, dot = (f.x * ex + f.z * ez) / el;
        const steer = Math.max(-1, Math.min(1, Math.atan2(cross, dot) * 1.6));
        D.dbg = [Math.round(tx), Math.round(tz), bi, +bt.toFixed(2)];
        // the speed: by the road's class, less into a bend
        const a = P[bi], b = P[bi + 1], l0 = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const turn = Math.abs(Math.atan2(cross, dot));
        let want = (D.speedFor[P[bi + 1].cls] || 15) * (D.speedK || 1);
        want = Math.min(want, 6 + 22 / (0.25 + turn * 5));
        // (the bends ahead, as far as 300 m: slow enough at each to take it, braking at 4.5 m/s2)
        {
            let dist = l0 * (1 - bt);
            for (let k = bi; k + 2 < P.length && dist < 300; k++) {
                const p0 = P[k], p1 = P[k + 1], p2 = P[k + 2];
                const ax = p1.x - p0.x, az = p1.z - p0.z, cx = p2.x - p1.x, cz = p2.z - p1.z, la = Math.hypot(ax, az) || 1, lc = Math.hypot(cx, cz) || 1;
                const bend = Math.acos(Math.max(-1, Math.min(1, (ax * cx + az * cz) / (la * lc))));
                if (bend > 0.12) { const vb = Math.max(5, Math.min(40, 6.5 / bend)); want = Math.min(want, Math.sqrt(vb * vb + 2 * 4.5 * Math.max(0, dist - 6))); }
                dist += lc;
            }
        }
        const fs = v.vel ? v.vel.x * f.x + v.vel.z * f.z : sp;
        s.steer = steer; s.handbrake = 0;
        if (fs < want - 1) { s.throttle = Math.max(0.25, (fs < 6 ? 0.7 : 1) - Math.abs(steer) * 0.6); s.brake = 0; } else if (fs > want + 3) { s.throttle = 0; s.brake = Math.min(1, (fs - want) / 8); } else { s.throttle = 0.35; s.brake = 0; }
        // the traffic gives way: a traffic car right in front of the player's is taken off the road (the script does
        // not queue at lights; another car is spawned elsewhere, so the traffic's work stays as it is)
        if (g.traffic && g.traffic.agents && D.giveWay !== false) {
            const ag = g.traffic.agents, reach = 14 + sp * 1.6;
            for (let k = ag.length - 1; k >= 0; k--) {
                const q = ag[k], qx = q.x - v.pos.x, qz = q.z - v.pos.z, along = qx * f.x + qz * f.z;
                if (along < -2 || along > reach || Math.abs(qx * f.z - qz * f.x) > 3.6) continue;
                g.traffic.remove(q); D.cleared = (D.cleared || 0) + 1;
            }
        }
        // (a knock on the way is mended: the script measures driving, not a wreck's limp; counted, and reported)
        if (v.damage > 0.22 && v.repair) { v.repair(); D.repairs = (D.repairs || 0) + 1; }
        if (dot < -0.3) D.wrong = (D.wrong || 0) + 1; else D.wrong = 0;
        if (sp < 0.6) D.stuck = (D.stuck || 0) + 1; else if (D.stuck > 0 && !(D.back > 0)) D.stuck = 0;
        // stuck against something: back out for a moment; the second time (or when the car has spun round), back onto the route
        if ((D.stuck > 120 && !(D.back > 0)) || D.wrong > 150) {
            if (D.wrong > 150 || (D.unstuck || 0) % 2 === 1) {
                const a2 = P[bi], b2 = P[bi + 1], l2 = Math.hypot(b2.x - a2.x, b2.z - a2.z) || 1, ux = (b2.x - a2.x) / l2, uz = (b2.z - a2.z) / l2;
                const u = Math.min(1, bt + 8 / l2), x = a2.x + (b2.x - a2.x) * u - uz * 2.2, z = a2.z + (b2.z - a2.z) * u + ux * 2.2;
                v.place(x, g.world.groundAt(x, z, 1e9), z, Math.atan2(ux, uz));
                D.replaced = (D.replaced || 0) + 1;
            } else D.back = 90;
            D.stuck = 0; D.wrong = 0; D.unstuck = (D.unstuck || 0) + 1;
        }
        if (D.back > 0) { D.back--; s.throttle = 0; s.brake = 1; s.steer = -steer; }
    };
    // (the car is first put on the right-hand lane of the route's first stretch, facing along it, at rest)
    D.follow = (pts, speedK = 1, align = true) => {
        D.pts = pts; D.at = 0; D.done = false; D.mode = 'follow'; D.speedK = speedK; D.stuck = 0; D.back = 0;
        if (align) {
            const a = pts[0], b = pts[1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
            const x = a.x + dx * Math.min(12, l * 0.3) - dz * 2.2, z = a.z + dz * Math.min(12, l * 0.3) + dx * 2.2;
            const v = D.car();
            v.place(x, g.world.groundAt(x, z, 1e9), z, Math.atan2(dx, dz));
        }
    };

    // the rail: the car is put down along the route, frame by frame
    D.rail = (pts, speed) => {
        D.pts = pts; D.at = 0; D.done = false; D.mode = 'rail'; D.railS = 0; D.railSpeed = speed;
        D.cum = [0]; for (let i = 1; i < pts.length; i++) D.cum.push(D.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    };
    D.railStep = (dt) => {
        const P = D.pts, C = D.cum;
        // (thrown out, or the car wrecked by what it was carried through: mended and back in)
        if (g.mode !== 'drive' || !g.vehicle) { if (g.ownCar && g.ownCar.repair) g.ownCar.repair(); if (g.weapons) { g.weapons.health = 100; g.weapons.down = false; } D.car(); D.outs = (D.outs || 0) + 1; }
        const v = g.vehicle; if (!v) return;
        if (v.damage > 0.2 && v.repair) { v.repair(); D.repairs = (D.repairs || 0) + 1; }
        D.railS += D.railSpeed * dt;
        if (D.railS >= C[C.length - 1]) { D.done = true; return; }
        let i = Math.max(0, D.railI || 0); if (C[i] > D.railS) i = 0;
        while (i < C.length - 2 && C[i + 1] < D.railS) i++;
        D.railI = i;
        const a = P[i], b = P[i + 1], t = (D.railS - C[i]) / (C[i + 1] - C[i] || 1);
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, yaw = Math.atan2(b.x - a.x, b.z - a.z);
        v.place(x, g.world.groundAt(x, z, a.y !== undefined && b.y !== undefined ? a.y + (b.y - a.y) * t + 1.0 : 1e9), z, yaw);
        if (v.vel) v.vel.set(0, 0, 0);       // (carried, not driven: nothing it touches is hit at speed)
    };

    // ---- the clock
    D.fixedStep = (hz) => {
        if (!D.getDelta) D.getDelta = g.clock.getDelta.bind(g.clock);
        g.clock.getDelta = hz ? () => { D.getDelta(); return 1 / hz; } : D.getDelta;
        D.hz = hz;
    };

    // ---- the frames
    D.record = (drawEvery = 0) => {
        if (D.wrapped) return;
        D.wrapped = true;
        const P = g.perf;
        let parts = null, note = '';
        const pframe = P.frame.bind(P);
        P.frame = (interval, script, renderer, playing) => {
            parts = null; note = P.pendingNote || '';
            if (D.on) { parts = []; for (let i = 0; i < P.names.length; i++) if (P.cur[i] > 0.4) parts.push([P.names[i], +P.cur[i].toFixed(1)]); }
            pframe(interval, script, renderer, playing);
        };
        const frame = g.frame.bind(g);
        let n = 0;
        g.frame = (stamp) => {
            const f0 = g.stats.frames;
            if (D.on && D.mode === 'rail' && !D.done && g.state === 'playing') D.railStep(1 / (D.hz || 60));
            const drawn = !D.drawEvery || (n % D.drawEvery) === 0;
            if (D.on && D.drawEvery) g.noDraw = !drawn;
            const mem = performance.memory, hb = mem ? mem.usedJSHeapSize : 0;
            const t0 = performance.now();
            frame(stamp);
            const t1 = performance.now();
            if (g.stats.frames === f0) return;
            n++;
            if (!D.on || g.state !== 'playing') return;
            // script: the game's own code this frame without the drawing (game.lastScript); total: with it
            // gc: the heap is smaller after the frame than before it: a collection ran inside the frame
            const script = g.lastScript, total = t1 - t0, ha = mem ? mem.usedJSHeapSize : 0, gc = ha < hb - 65536 ? 1 : 0;
            D.rows.push(script, total - script, drawn ? 1 : 0, gc, gc ? (hb - ha) / 1048576 : Math.max(0, ha - hb) / 1024);
            if (script > 8 && parts) { parts.sort((a, b) => b[1] - a[1]); D.heavy.push({ i: D.rows.length / 5 - 1, script: +script.toFixed(1), gc, freedMB: gc ? Math.round((hb - ha) / 1048576) : 0, parts: parts.slice(0, 5), note, leg: D.leg || '', sp: g.vehicle ? Math.round(g.vehicle.speed || 0) : 0 }); }
            if (D.onFrame) D.onFrame();
        };
        D.drawEvery = drawEvery;
    };
    D.take = () => { const o = { rows: D.rows, heavy: D.heavy }; D.rows = []; D.heavy = []; return o; };

    // ---- what is drawn of the ground under the picture's lower part
    const THREE_Ray = { o: new V3(), d: new V3() };
    const _a = new V3(), _b = new V3(), _c = new V3(), _p = new V3(), _e1 = new V3(), _e2 = new V3(), _h = new V3(), _s = new V3(), _q = new V3();
    // Möller-Trumbore, both faces; returns t or -1
    const hitTri = (o, d, a, b, c) => {
        _e1.subVectors(b, a); _e2.subVectors(c, a); _h.crossVectors(d, _e2);
        const det = _e1.dot(_h); if (det > -1e-9 && det < 1e-9) return -1;
        const inv = 1 / det; _s.subVectors(o, a);
        const u = _s.dot(_h) * inv; if (u < -1e-4 || u > 1.0001) return -1;
        _q.crossVectors(_s, _e1);
        const w = d.dot(_q) * inv; if (w < -1e-4 || u + w > 1.0001) return -1;
        const t = _e2.dot(_q) * inv; return t > 0.05 ? t : -1;
    };
    D.groundMeshes = () => {
        const out = [], city = g.world.city;
        const take = (root, kind) => { if (root) root.traverse((m) => { if (!m.isMesh || m.isInstancedMesh || !m.geometry || !m.geometry.attributes.position) return; for (let q = m; q; q = q.parent) if (q.visible === false) return; out.push({ m, kind }); }); };
        take(city.terrain && city.terrain.group, 'terrain');
        take(city.far && city.far.group, 'far');
        if (g.world.water) for (const k of Object.keys(g.world.water)) { const o = g.world.water[k]; if (o && o.isObject3D) take(o, 'water'); }
        for (const o of out) { o.m.updateWorldMatrix(true, false); if (!o.m.geometry.boundingSphere) o.m.geometry.computeBoundingSphere(); }
        return out;
    };
    // Is a road (or a paved ground patch of the streamed chunks) drawn under (x, z)? A ray straight down through
    // the roads' mesh: the height of the highest hit within 1.5 m of the real ground, or NaN.
    D.roadUnder = (x, z) => {
        // (the roads of every chunk on screen are one mesh, world/roads.js GroundSlab: plain triangles, no index)
        const slab = g.world.city.slab; if (!slab || !slab.mesh.visible) return NaN;
        const geo = slab.mesh.geometry, pos = geo.attributes.position.array, n = Math.min(geo.drawRange.count, pos.length / 3);
        const gy = g.world.groundAt(x, z, 1e9);
        _a.set(x, gy + 30, z); const dn = _b.set(0, -1, 0), c3 = D._c3 || (D._c3 = new V3());
        let best = NaN;
        for (let k = 0; k + 2 < n; k += 3) {
            const o = k * 3, ax = pos[o], az = pos[o + 2], bx = pos[o + 3], bz = pos[o + 5], cx = pos[o + 6], cz = pos[o + 8];
            if ((x < ax && x < bx && x < cx) || (x > ax && x > bx && x > cx) || (z < az && z < bz && z < cz) || (z > az && z > bz && z > cz)) continue;
            _c.set(ax, pos[o + 1], az); _p.set(bx, pos[o + 4], bz); c3.set(cx, pos[o + 7], cz);
            const th = hitTri(_a, dn, _c, _p, c3);
            if (th > 0) { const y = gy + 30 - th; if (Math.abs(y - gy) < 1.5 && !(y < best)) best = y; }
        }
        return best;
    };

    // Rays from the camera through a grid over the picture below the horizon. A ray that points at land within
    // `reach` metres (by the height map) must hit something drawn: a terrain chunk, the far ring's land or water.
    // Also measured: how far the drawn surface is from the real ground at the hit ("gap": a detailed chunk that is
    // missing shows the far ring 2.5 m too low, or the coarse chunk).
    D.groundCheck = (reach = 1500, nx = 9, ny = 6) => {
        const cam = g.camera; cam.updateMatrixWorld();
        const meshes = D.groundMeshes(), o = THREE_Ray.o.copy(cam.position), d = THREE_Ray.d;
        let rays = 0, holes = 0, low = 0, worstGap = 0; const where = [];
        const sea = (x, z) => g.world.waterLevelAt(x, z);
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
            const sx = (i + 0.5) / nx * 2 - 1, sy = -((j + 0.5) / ny) * 0.95 - 0.02;      // the lower half
            d.set(sx, sy, 0.5).unproject(cam).sub(o).normalize();
            if (d.y > -0.004) continue;
            // where the ray meets the real ground (marching the height map)
            let t = 1, gx = 0, gz = 0, gy = 0, found = false;
            for (let k = 0; k < 400 && t < reach; k++) {
                const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, h = Math.max(plan.heightAt(x, z), sea(x, z));
                if (y <= h) { gx = x; gz = z; gy = h; found = true; break; }
                t += Math.max(0.5, (y - h) * 0.5);
            }
            if (!found) continue;
            rays++;
            // what is drawn along the ray
            let best = 1e18, kind = '';
            for (let q = 0; q < meshes.length; q++) {
                const m = meshes[q].m, geo = m.geometry, bs = geo.boundingSphere, me = m.matrixWorld.elements;
                // (the sphere against the ray, in world space: these meshes are placed by translation only)
                _p.set(bs.center.x + me[12], bs.center.y + me[13], bs.center.z + me[14]).sub(o);
                const along = _p.dot(d), off2 = _p.lengthSq() - along * along;
                if (off2 > bs.radius * bs.radius || along < -bs.radius) continue;
                const pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : null, dr = geo.drawRange;
                const i0 = idx ? Math.max(0, dr.start) : 0, i1 = idx ? Math.min(idx.length, dr.count === Infinity ? idx.length : dr.start + dr.count) : pos.length / 3;
                for (let k = i0; k + 2 < i1; k += 3) {
                    const ia = idx ? idx[k] : k, ib = idx ? idx[k + 1] : k + 1, ic = idx ? idx[k + 2] : k + 2;
                    _a.set(pos[ia * 3] + me[12], pos[ia * 3 + 1] + me[13], pos[ia * 3 + 2] + me[14]);
                    // (a quick reject on the first vertex: further than the ray's reach from its line)
                    _b.set(pos[ib * 3] + me[12], pos[ib * 3 + 1] + me[13], pos[ib * 3 + 2] + me[14]);
                    _c.set(pos[ic * 3] + me[12], pos[ic * 3 + 1] + me[13], pos[ic * 3 + 2] + me[14]);
                    const th = hitTri(o, d, _a, _b, _c);
                    if (th > 0 && th < best) { best = th; kind = meshes[q].kind; }
                }
            }
            if (best > 1e17) { holes++; if (where.length < 6) where.push([Math.round(gx), Math.round(gz), Math.round(t)]); continue; }
            const gap = (o.y + d.y * t) - (o.y + d.y * best);       // metres the drawn surface is under the real one along the ray
            const down = Math.abs(gap);
            if (kind === 'far' && t < 300) low++;
            if (down > worstGap && t < 600) worstGap = down;
        }
        return { rays, holes, low, worstGap: +worstGap.toFixed(2), where, meshes: meshes.length };
    };
};
