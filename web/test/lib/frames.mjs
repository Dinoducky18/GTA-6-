// Frame-by-frame instruments shared by session.mjs and stutter.mjs.
//
// RECORD (runs in the page) wraps game.frame and core/perf.js's end-of-frame call and
// keeps, for every frame: when it began, the time since the previous one, the script
// time, the bytes allocated (precise heap size before and after; a drop means a
// collection ran inside the frame), the scene's index and the game's state. A frame whose
// script time is over 3 ms also keeps its parts (perf's laps) and the notes of that frame.
// With a `drawEvery` of n the picture is drawn on every n-th frame only (software
// rendering is slow) and those frames keep what the renderer did: draw calls, triangles,
// and how many shader programs, textures and geometries were new.
//
// The long tasks the browser reports (over 50 ms, whatever ran) are kept too.

export const RECORD = (opts) => {
    const g = window.__NH, P = g.perf;
    const R = window.__R = { on: false, scene: 0, scenes: ['start'], rows: [], heavy: [], draws: [], longtasks: [], drawEvery: opts.drawEvery || 0, n: 0 };
    const heap = () => performance.memory.usedJSHeapSize;
    let h0 = heap(); for (let i = 0; i < 50; i++) heap();
    const self = Math.max(0, (heap() - h0) / 51);
    try {
        new PerformanceObserver((list) => { for (const e of list.getEntries()) R.longtasks.push([e.startTime, e.duration, R.scene]); }).observe({ entryTypes: ['longtask'] });
    } catch (e) { /* not in this browser */ }
    // the parts of the frame, copied before perf clears them
    let parts = null, note = '';
    const pframe = P.frame.bind(P);
    P.frame = (interval, script, renderer, playing) => {
        parts = null;
        note = P.pendingNote || '';
        if (R.on) {
            parts = [];
            for (let i = 0; i < P.names.length; i++) if (P.cur[i] > 0.25) parts.push([P.names[i], +P.cur[i].toFixed(2)]);
        }
        pframe(interval, script, renderer, playing);
    };
    const frame = g.frame.bind(g);
    let prev = 0, last = { programs: 0, textures: 0, geometries: 0 };
    const counts = () => { const i = g.renderer.info; return { programs: i.programs ? i.programs.length : 0, textures: i.memory.textures, geometries: i.memory.geometries }; };
    g.frame = (stamp) => {
        const f0 = g.stats.frames;
        const drawn = R.drawEvery > 0 && (R.n % R.drawEvery) === 0;
        if (R.on) g.noDraw = !drawn;
        const t0 = performance.now(), hb = heap();
        frame(stamp);
        const t1 = performance.now(), ha = heap();
        if (g.stats.frames === f0) return;                 // a refresh the frame-rate limit skipped
        R.n++;
        if (!R.on) { prev = t0; return; }
        const d = ha - hb - self * 2;
        const script = t1 - t0;
        // [start ms, interval ms, script ms, bytes (-1: a collection), scene, playing, drawn]
        R.rows.push(+t0.toFixed(1), prev ? +(t0 - prev).toFixed(2) : 16.7, +script.toFixed(2), d < 0 ? -1 : Math.round(d), R.scene, g.state === 'playing' ? 1 : 0, drawn ? 1 : 0);
        if (script > 3 && parts) { parts.sort((a, b) => b[1] - a[1]); R.heavy.push({ i: R.rows.length / 7 - 1, state: g.state, parts: parts.slice(0, 8), note }); }
        if (drawn) {
            const c = counts(), info = g.renderer.info;
            let draw = 0; if (parts) for (const p of parts) if (p[0] === 'draw') draw = p[1];
            R.draws.push([R.rows.length / 7 - 1, R.scene, info.render.calls, info.render.triangles, c.programs - last.programs, c.textures - last.textures, c.geometries - last.geometries, draw, g.gpuMem && g.gpuMem.up ? g.gpuMem.up.last || 0 : 0]);
            last = c;
        }
        prev = t0;
    };
    R.begin = (name) => { R.scenes.push(name); R.scene = R.scenes.length - 1; R.on = true; last = counts(); };
    R.pause = () => { R.on = false; };
    R.take = () => { const o = { scenes: R.scenes, rows: R.rows, heavy: R.heavy, draws: R.draws, longtasks: R.longtasks }; R.rows = []; R.heavy = []; R.draws = []; R.longtasks = []; return o; };
};

// The car drives itself along the nearest road; on foot the player walks ahead; an
// aircraft holds its height. window.__A = { auto, speed, foot: { yaw } }.
export const AUTOPILOT = () => {
    const g = window.__NH;
    const A = window.__A = { auto: true, speed: 24, walk: 1 };
    const poll = g.input.poll.bind(g.input);
    g.input.poll = () => {
        poll();
        if (!A.auto || g.state !== 'playing') return;
        const st = g.input.state, v = g.vehicle;
        if (g.mode === 'drive' && v && v.type === 'plane') {
            st.up = 1; st.down = 0; st.roll = Math.sin(g.realTime * 0.25) * 0.25; st.yaw = 0;
            const y = v.pos ? v.pos.y - g.world.groundAt(v.pos.x, v.pos.z) : 100;
            st.pitch = y < 120 ? -0.5 : y > 220 ? 0.3 : 0;
        } else if (g.mode === 'drive' && v && v.pos) {
            const f = { x: Math.sin(v.yaw), z: Math.cos(v.yaw) };
            const near = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 200);
            let steer = 0;
            if (near) {
                const e = near.edge, a = g.world.plan.nodes[e.a], b = g.world.plan.nodes[e.b];
                let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
                if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; }
                const t = ((v.pos.x - a.x) * (b.x - a.x) + (v.pos.z - a.z) * (b.z - a.z)) / (l * l);
                const px = a.x + (b.x - a.x) * t + dx * 25, pz = a.z + (b.z - a.z) * t + dz * 25;
                const tx = px - v.pos.x, tz = pz - v.pos.z;
                steer = Math.max(-1, Math.min(1, -(f.x * tz - f.z * tx) * 0.08));
            }
            st.throttle = v.speed < A.speed ? 1 : 0.3; st.brake = 0; st.steer = steer; st.handbrake = 0;
        } else if (g.mode === 'foot') {
            st.moveY = A.walk; st.moveX = A.walk ? Math.sin(g.realTime * 0.3) * 0.3 : 0; st.run = 0;
        }
    };
    // the player's own car on the nearest lane of (x, z)
    A.driveAt = (x, z) => {
        if (g.mode !== 'drive' || g.vehicle !== g.ownCar) {
            if (g.mode === 'drive') { g.vehicle.vel && g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
            g.enterVehicle(g.ownCar, true);
        }
        const nr = g.world.plan.nearestRoad(x, z, 1500);
        const s = g.laneSpot(nr.edge, nr.t);
        g.vehicle.place(s.x, g.world.groundAt(s.x, s.z), s.z, s.yaw);
        return [Math.round(s.x), Math.round(s.z)];
    };
    A.footAt = (x, z, yaw = 0, y) => {
        if (g.mode === 'drive') { g.vehicle.vel && g.vehicle.vel.set(0, 0, 0); g.vehicle.speed = 0; g.exitVehicle(true); }
        if (g.people && g.people.seq && g.people.seq.active && g.people.seq.cancel) g.people.seq.cancel();
        g.player.place(x, y ?? g.world.groundAt(x, z, 1e9), z, yaw);
        g.player.setVisible(true);
        g.rig.yaw = yaw; g.rig.pitch = -0.1;
    };
};

const q = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0);

// Settings put in the browser's storage before the page's own script runs (an init
// script): with the device recorded as already detected and measured, so the game starts
// on these settings and not on what it would choose for a software renderer.
export const SEED = (s) => {
    // (headless Chromium with the mouse captured sends itself mouse moves without end: the
    // browser process and the page's compositor thread then use a whole processor each and
    // every frame waits for them, seconds at a time. The capture is refused here; the game
    // then takes the plain mouse, and runs at the screen's rate)
    try { Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no pointer lock in this test')); }; } catch (e) { /* as it is */ }
    try {
        let name = '';
        const c = document.createElement('canvas'), gl = c.getContext('webgl2');
        if (gl) {
            name = String(gl.getParameter(gl.RENDERER) || '');
            if (!name || /^webkit webgl$/i.test(name)) { const i = gl.getExtension('WEBGL_debug_renderer_info'); if (i) name = String(gl.getParameter(i.UNMASKED_RENDERER_WEBGL) || name); }
            const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
        }
        s.device = { v: 1, raw: name, ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
        if (localStorage.getItem('sbs.seeded')) return;          // (a reload keeps what the game saved)
        localStorage.setItem('sbs.seeded', '1');
        for (const k of ['neonharbor.save.v1', 'sbs.save.v1']) localStorage.removeItem(k);
        for (const k of ['neonharbor.settings.v1', 'sbs.settings.v1']) localStorage.setItem(k, JSON.stringify(s));
    } catch (e) { /* the game copes */ }
};
// (the frame rate held at 60 by hand: on Automatic the tuner may take it to 30 in the middle of a
// measurement, and frames of twice the length do twice the physics)
export const seedFor = (quality, more = {}) => ({ quality, shadows: quality !== 'low' && quality !== 'verylow', resScale: 0.4, autoRes: false, traffic: 1, people: 1, autosave: 1, wxv: 2, fpv: 2, fpsCap: 60, tuned: 1, manual: { quality: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true, autoRes: true }, ...more });

// Turns what RECORD kept into per-scene numbers and a list of long frames with the part
// that caused each. `limit` fixes the long-frame limit in ms (default: over twice the
// scene's median script time, or over 8 ms, whichever is lower, but never under 3 ms).
export function analyse(data, opts = {}) {
    const { scenes, rows, heavy, draws, longtasks } = data;
    const n = rows.length / 7;
    const heavyAt = new Map(heavy.map((h) => [h.i, h]));
    const out = [];
    for (let s = 1; s < scenes.length; s++) {
        const idx = [];
        for (let i = 0; i < n; i++) if (rows[i * 7 + 4] === s) idx.push(i);
        if (!idx.length) continue;
        const sc = idx.map((i) => rows[i * 7 + 2]).sort((a, b) => a - b);
        const iv = idx.map((i) => rows[i * 7 + 1]).sort((a, b) => a - b);
        const al = idx.map((i) => rows[i * 7 + 3]).filter((b) => b >= 0);
        const med = q(sc, 0.5);
        const limit = opts.limit || Math.max(3, Math.min(8, med * 2));
        const secs = (rows[idx[idx.length - 1] * 7] - rows[idx[0] * 7]) / 1000 || 1;
        const long = [];
        for (const i of idx) {
            const script = rows[i * 7 + 2];
            if (script <= limit) continue;
            const h = heavyAt.get(i);
            const parts = h ? h.parts : [];
            const gc = rows[i * 7 + 3] < 0;
            // the cause: the largest part, when it alone is over a third of the frame;
            // a collection when the frame is long without any such part
            let cause = parts.length ? parts[0][0] : 'not in the frame\'s parts';
            if (h && h.note && /autosave/.test(h.note)) cause = 'autosave';
            else if (parts.length && parts[0][1] < script * 0.34) cause = gc ? 'garbage collection' : `spread (${parts[0][0]} most)`;
            long.push({ at: +(rows[i * 7] / 1000).toFixed(1), script, interval: rows[i * 7 + 1], cause, parts, note: h ? h.note : '', state: h ? h.state : '', gc, drawn: !!rows[i * 7 + 6] });
        }
        const dr = draws.filter((d) => d[1] === s);
        out.push({
            scene: scenes[s], frames: idx.length, secs, median: med, p99: q(sc, 0.99), worst: sc[sc.length - 1], limit,
            ivMedian: q(iv, 0.5), iv99: q(iv, 0.99), ivWorst: iv[iv.length - 1],
            long, perMin: long.length / secs * 60,
            over8: sc.filter((x) => x > 8).length, over16: sc.filter((x) => x > 16.7).length, over8PerMin: sc.filter((x) => x > 8).length / secs * 60,
            allocKB: al.length ? al.reduce((a, b) => a + b, 0) / al.length / 1024 : 0, gcs: idx.length - al.length,
            calls: dr.length ? Math.round(dr.reduce((a, d) => a + d[2], 0) / dr.length) : 0, callsMax: dr.reduce((a, d) => Math.max(a, d[2]), 0),
            tris: dr.length ? Math.round(dr.reduce((a, d) => a + d[3], 0) / dr.length) : 0,
            programs: dr.reduce((a, d) => a + Math.max(0, d[4]), 0), textures: dr.reduce((a, d) => a + Math.max(0, d[5]), 0), geometries: dr.reduce((a, d) => a + Math.max(0, d[6]), 0),
            drawMs: dr.length ? q(dr.map((d) => d[7]).sort((a, b) => a - b), 0.5) : 0, drawMsWorst: dr.reduce((a, d) => Math.max(a, d[7]), 0), drawn: dr.length,
            longtasks: longtasks.filter((t) => t[2] === s).length,
        });
    }
    return out;
}

// Long frames by cause, over all scenes: [{ cause, count, total ms over the limit, worst, scenes }].
export function rank(scenes) {
    const by = new Map();
    for (const s of scenes) for (const l of s.long) {
        const b = by.get(l.cause) || { cause: l.cause, count: 0, over: 0, worst: 0, scenes: new Set(), example: l };
        b.count++; b.over += l.script - s.limit; if (l.script > b.worst) { b.worst = l.script; b.example = l; } b.scenes.add(s.scene);
        by.set(l.cause, b);
    }
    return [...by.values()].sort((a, b) => b.over - a.over).map((b) => ({ ...b, scenes: [...b.scenes] }));
}
