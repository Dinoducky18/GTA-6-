// Ragdolls, looked at and measured (game/ragdoll.js, game/ragdolls.js, game/ragbehave.js).
//
//   node web/build.mjs && node web/test/ragdoll_real.mjs                    every case, checked, with pictures
//   node web/test/ragdoll_real.mjs studio game                             only those parts
//   NH_HTML=<file> NH_TAG=before node web/test/ragdoll_real.mjs studio     the same cases on another build
//                                                                         (numbers only reported, no bars)
//   NH_ONLY=car70,shotLeg node web/test/ragdoll_real.mjs studio            only those cases
//
// studio: the bare stage (#studio) with one of the game's people knocked down by script, the
//   physics stepped by fixed frames of 1/60 s and drawn with the skinned body: a car at 30 and
//   70 km/h (a saloon) and at 50 km/h (a van, high front), shots in the leg, chest and head with
//   a pistol and the minigun, a C-4 blast, off a roof, down stairs, down a slope, into water,
//   off a motorbike, carried on a bonnet when the car brakes, thrown against a wall, two bodies
//   on each other, a shove (stagger), the get-up from the back and from the front. For every
//   frame: the lowest point against the ground under it, the deepest point inside a wall, the
//   knees and elbows (bend the right way, in range), the bones' lengths; then when the body comes
//   to rest, how far it slid after it first lay on the ground, and how much it moves once at rest.
//   Frame strips near (4.5 m) and at 15 m go to web/test/shots/ragdoll/<tag>/<case>.png.
// game: the real game (full build): a townsperson run over by a real car, shot by personHit with a
//   pistol and the minigun, caught in a C-4 blast, falling in the water; the player thrown off a
//   motorbike; ten bodies at once (script ms per ragdoll); no page errors.
// Exit code 1 if a check fails (tag 'after', the default), 2 if the build is missing.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: build first`); process.exit(2); }
const TAG = process.env.NH_TAG || 'after';
const strict = TAG === 'after';
const parts = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const on = (k) => !parts.length || parts.includes(k);
const ONLY = process.env.NH_ONLY ? process.env.NH_ONLY.split(',') : null;
const outDir = path.resolve(here, 'shots', 'ragdoll', TAG);
fs.mkdirSync(outDir, { recursive: true });
const problems = [];
const expect = (ok, text) => { if (!ok && strict) problems.push(text); console.log(`  ${ok ? 'ok  ' : strict ? 'FAIL' : 'note'} ${text}`); return ok; };
const deadline = setTimeout(() => { console.error('[ragdoll] timed out'); process.exit(3); }, +(process.env.NH_DEADLINE || 50) * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
const report = { tag: TAG, cases: {}, game: {} };

// ------------------------------------------------------------------ the studio's cases (in the page)
const STAGE = () => {
    const st = window.__NH_STUDIO, THREE = st.THREE;
    const R = window.__RG = { meshes: [], bodies: [], cars: [], cols: [], t: 0 };
    const mat = new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.9 });
    const waterMat = R.waterMat = new THREE.MeshStandardMaterial({ color: 0x2a5a7a, roughness: 0.15, transparent: true, opacity: 0.55 });
    R.box = (x, y, z, sx, sy, sz, m = mat) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; st.scene.add(b); R.meshes.push(b); return b; };
    R.clear = () => {
        for (const m of R.meshes) { st.scene.remove(m); m.geometry.dispose(); }
        for (const b of R.bodies) b.fig.free();
        for (const c of st.cars) st.scene.remove(c.group);
        st.cars = []; R.meshes = []; R.bodies = []; R.cars = []; R.cols = []; R.water = null; R.t = 0;
        for (const p of st.people) p.fig.free();
        st.people = [];
        st.ground.visible = true;
        R.ground = () => 0; st.groundAt = (x, z, y) => R.ground(x, z, y === undefined ? 50 : y);
        R.waterAt = () => -100;
    };
    const Rag = st.Ragdoll, mod = st.ragMod || null;
    R.newer = !!(Rag.prototype.hit);
    // the game's body for a car (people.js ragBoxes / ragdolls.js carBox)
    const M = new THREE.Matrix4(), T = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    R.carBox = (v, c) => {
        c = c || { M: new THREE.Matrix4(), inv: new THREE.Matrix4(), hw: 1, hl: 2, top: 1.45, bonnet: 0.9, vel: null };
        if (mod && mod.carBox) return mod.carBox(v, c);
        c.M.compose(v.group.position, v.group.quaternion, one).multiply(T.makeTranslation(0, -v.cg, 0)); c.inv.copy(c.M).invert();
        const m = v.model;
        c.hw = v.hw || 0.9; c.hl = v.hl || 2.2; c.top = m && m.shape && m.xMid !== undefined ? m.shape.top(m.xMid) : 1.45; c.bonnet = c.top * 0.66; c.vel = v.vel;
        return c;
    };
    void M;
    // a person in a pose, then handed to a ragdoll with a velocity
    R.person = (x, y, z, yaw, clip = 'stand', arg = {}, look = {}) => {
        const p = st.person(x, z, yaw, clip, arg, null, { id: look.id, ...look });
        p.fig.pos.y = y;
        for (let i = 0; i < 3; i++) { st.pool.begin(st.time); p.anim.play(clip, arg, 0); p.anim.update(1 / 60); p.fig.solve(); p.fig.draw(); st.pool.end(); }
        return p;
    };
    R.knock = (p, vx, vy, vz, tone = 1, opts = {}) => {
        st.people.splice(st.people.indexOf(p), 1);
        p.fig.solve();
        const r = new Rag();
        if (st.RagBrain) { r.brain = new st.RagBrain(); r.brain.seed = R.bodies.length * 2.7 + (opts.seed || 0); }
        r.start(p.fig, vx, vy, vz, tone, opts);
        const b = { p, fig: p.fig, r, log: [], hip0: [r.p[0], r.p[1], r.p[2]], rest: -1, contact: -1, contactAt: null, land: null };
        R.bodies.push(b);
        return b;
    };
    R.env = () => ({ cols: R.cols, water: R.waterAt, ground: R.ground });
    // one frame of 1/60 s: cars move, bodies step, everything is drawn into the skinned meshes
    R.frame = (dt = 1 / 60) => {
        R.t += dt; st.time += dt;
        for (const c of R.cars) {
            if (c.brakeAt !== undefined && R.t >= c.brakeAt) { const s = c.v.length(); if (s > 0) c.v.multiplyScalar(Math.max(0, s - c.decel * dt) / s); }
            c.car.pos.addScaledVector(c.v, dt); c.car.prevPos.copy(c.car.pos); c.car.vel.copy(c.v);
            c.car.syncVisual(1, 0);
            R.carBox(c.car, c.box);
            if (c.onContact && !c.hit && c.car.pos.x + c.car.hl > c.hitX) { c.hit = true; c.onContact(c); }
        }
        const boxes = R.cars.map((c) => c.box);
        st.pool.begin(st.time);
        for (const p of st.people) { p.anim.play(p.clip, p.arg, 0.1); p.anim.update(dt); p.fig.solve(); p.fig.draw(); }
        const env = R.env();
        if (R.getupAt !== undefined && R.t >= R.getupAt && R.bodies[0] && !R.bodies[0].gettingUp) R.getUp(R.bodies[0]);
        const live = R.bodies.filter((b) => !b.gettingUp);
        if (R.newer && st.ragWorld) st.ragWorld(live.map((b) => b.r), dt, env, boxes);
        else for (const b of live) b.r.step(dt, R.ground, boxes, env);
        for (const b of R.bodies) { if (b.gettingUp) { R.upFrame(b, dt); continue; } b.fig.solvePoints(b.r.p); b.fig.draw(); R.measure(b, dt); }
        st.pool.end();
    };
    // ---- the numbers, every frame
    const len = (p, a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
    const BONES = [[3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14], [1, 2], [1, 3], [1, 6], [0, 9], [0, 12]].concat(R.newer ? [[0, 15], [15, 1]] : [[0, 1]]);
    const v3 = (p, i) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    // signed bend of a knee (positive: the right way, backwards) or an elbow (positive: forwards), in degrees
    R.bends = (p, r) => {
        if (r && r.limb && r.limb.length === 4 && R.newer) {
            // the new ragdoll: the knee about the hips' axis square to the thigh, the elbow about its tracked axis
            const L = v3(p, 9).sub(v3(p, 12)).normalize(), out = [];
            for (const [a, b, c, side] of [[9, 10, 11, 0], [12, 13, 14, 1], [3, 4, 5, 2], [6, 7, 8, 3]]) {
                const u = v3(p, b).sub(v3(p, a)).normalize(), s = v3(p, c).sub(v3(p, b)).normalize();
                const ax = side < 2 ? L.clone().addScaledVector(u, -L.dot(u)).normalize() : r.ax[side - 2].clone();
                const fr = new THREE.Vector3().crossVectors(u, ax);
                // the angle between the bones in 3D; negative (the wrong way) only when the lower bone is
                // in the hinge's plane enough for "which way" to mean something
                const ang = Math.acos(Math.max(-1, Math.min(1, u.dot(s)))) * 57.3, lean = Math.asin(Math.max(-1, Math.min(1, s.dot(ax)))) * 57.3;
                // (the wrong way: the bend measured in the hinge's plane, the turn out of it is the limb's twist)
                const inPlane = Math.atan2(s.dot(fr) * (side < 2 ? -1 : 1), s.dot(u)) * 57.3;
                out.push(inPlane < 0 && Math.abs(lean) < 45 ? inPlane : ang);
            }
            return out;
        }
        const L = v3(p, 9).sub(v3(p, 12)).normalize(), up = v3(p, 1).sub(v3(p, 0)).normalize(), F = new THREE.Vector3().crossVectors(L, up).normalize();
        const CL = v3(p, 3).sub(v3(p, 6)).normalize(), CF = new THREE.Vector3().crossVectors(CL, up).normalize();
        const out = [];
        for (const [a, b, c, arm] of [[9, 10, 11, 0], [12, 13, 14, 0], [3, 4, 5, 1], [6, 7, 8, 1]]) {
            const u = v3(p, b).sub(v3(p, a)).normalize(), s = v3(p, c).sub(v3(p, b)).normalize();
            const ang = Math.acos(Math.max(-1, Math.min(1, u.dot(s)))) * 57.3;
            // which way: the lower bone's part across the upper one, against the body's forward
            const across = s.clone().addScaledVector(u, -s.dot(u));
            const fw = arm ? CF : F;
            const sign = across.length() < 0.05 ? 1 : (arm ? 1 : -1) * Math.sign(across.dot(fw));
            out.push(ang * sign);
        }
        return out;
    };
    R.measure = (b, dt) => {
        const p = b.r.p, n = p.length / 3;
        let low = 1e9, wall = 0, vmax = 0;
        for (let i = 0; i < Math.min(n, 15); i++) {
            const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], g = R.ground(x, z, y + 0.3);
            low = Math.min(low, y - g);
            for (const c of R.cols) {
                if (y < c.y0 || y > c.y1) continue;
                const dx = c.hx - Math.abs(x - c.x), dz = c.hz - Math.abs(z - c.z);
                if (dx > 0 && dz > 0) wall = Math.max(wall, Math.min(dx, dz, y - c.y0, c.y1 - y));
            }
            if (b.prev) vmax = Math.max(vmax, Math.hypot(x - b.prev[i * 3], y - b.prev[i * 3 + 1], z - b.prev[i * 3 + 2]) / dt);
        }
        let stretch = 0;
        if (!b.len0) b.len0 = BONES.map(([a, c]) => len(p, a, c));
        // (limbs and neck by their length; the trunk's short braces by centimetres: 2 cm counts as 4 %)
        BONES.forEach(([a, c], k) => { const l = len(p, a, c); if (k < 9) stretch = Math.max(stretch, Math.abs(l / b.len0[k] - 1)); else b.trunk = Math.max(b.trunk || 0, Math.abs(l - b.len0[k])); });
        if (b.sleepAt === undefined && b.r.sleeping) b.sleepAt = R.t;
        const bends = R.bends(p, b.r);
        b.prev = Float32Array.from(p);
        const hipG = p[1] - R.ground(p[0], p[2], p[1] + 0.3);
        if (b.contact < 0 && hipG < 0.32) { b.contact = R.t; b.contactAt = [p[0], p[2]]; }
        b.log.push([+R.t.toFixed(3), +low.toFixed(3), +wall.toFixed(3), +vmax.toFixed(3), +stretch.toFixed(3), bends.map((x) => Math.round(x)), +p[0].toFixed(3), +p[1].toFixed(3), +p[2].toFixed(3), +hipG.toFixed(3)]);
    };
    // what a run came to
    R.sum = (b) => {
        const L = b.log, T = L.length ? L[L.length - 1][0] : 0;
        let rest = -1;
        for (let i = L.length - 1; i >= 0; i--) { if (L[i][3] > 0.12) { rest = i + 1 < L.length ? L[i + 1][0] : -1; break; } if (i === 0) rest = L[0][0]; }
        if (R.newer) rest = b.sleepAt !== undefined ? b.sleepAt : -1;
        const low = Math.min(...L.map((r) => r[1])), wall = Math.max(...L.map((r) => r[2])), stretch = Math.max(...L.map((r) => r[4]));
        const kneeBad = L.filter((r) => r[5][0] < -12 || r[5][1] < -12 || r[5][0] > 165 || r[5][1] > 165).length, elbowBad = L.filter((r) => r[5][2] < -12 || r[5][3] < -12 || r[5][2] > 165 || r[5][3] > 165).length;
        const last = L[L.length - 1];
        const badAt = L.filter((r) => r[5].some((x, k) => x < -12 || x > 165)).slice(0, 3).map((r) => `${r[0]}:${r[5].join('/')}`).join(' ');
        // slide: how far the hips go along the ground, once down, in frames where the body itself is barely turning
        let slideAfter = 0;
        const it = L.findIndex((r) => r[0] >= b.contact && b.contact >= 0);
        if (it >= 0) for (let i = it + 1; i < L.length; i++) slideAfter += Math.hypot(L[i][6] - L[i - 1][6], L[i][8] - L[i - 1][8]);
        // once at rest (1 s after), how much it still moves
        let jitter = 0;
        if (rest >= 0) for (const r of L) if (r[0] > rest + 0.5) jitter = Math.max(jitter, r[3]);
        const thrown = Math.hypot(last[6] - b.hip0[0], last[8] - b.hip0[2]);
        return { badAt, sleepAt: b.sleepAt, T, rest, trunk: +(b.trunk || 0).toFixed(3), low: +low.toFixed(3), wall: +wall.toFixed(3), stretch: +stretch.toFixed(3), kneeBad, elbowBad, slideAfter: +slideAfter.toFixed(2), jitter: +jitter.toFixed(3), thrown: +thrown.toFixed(2), frames: L.length, end: { hipY: last[7], hipG: last[9] } };
    };
    R.view = (x, y, z, tx, ty, tz, fov = 40) => st.view(x, y, z, tx, ty, tz, fov);
    // getting up: the figure leaves the ragdoll (as people.js ragEnd does) and plays the clip, the
    // ragdoll's bones fading out over 0.6 s; how far the clip's first pose lies from the body is kept
    R.getUp = (b) => {
        const fig = b.fig, r = b.r, p = r.p;
        const faceUp = r.faceUp ? r.faceUp() : true;
        b.kept = fig.keepBones(b.kept); b.blend = 1;
        if (R.newer) st.ragMod.placeForGetUp(fig, p, (x, z, y) => R.ground(x, z, y), faceUp);
        else { fig.yaw = Math.atan2(-(p[6] - p[0]), -(p[8] - p[2])); fig.pos.set(p[0], R.ground(p[0], p[2], p[1] + 0.5), p[2]); }
        b.anim = b.p.anim; b.anim.name = 'down'; b.anim.play('getUp', { u: 0 }, 0); b.anim.update(0); fig.solve();
        const F = fig.f, d = (q, i) => Math.hypot(q.x - p[i * 3], q.y - p[i * 3 + 1], q.z - p[i * 3 + 2]);
        b.snap = { faceUp, front: !!fig.lieFront, pelvis: +d(F.pelvis.p, 0).toFixed(3), neck: +d(F.neck.p, 1).toFixed(3), head: +d(F.head.p, 2).toFixed(3) };
        b.up = 0; b.gettingUp = true;
    };
    R.upFrame = (b, dt) => {
        b.up = Math.min(1, b.up + dt / 1.6);
        b.anim.play('getUp', { u: b.up }, 0); b.anim.update(dt); b.fig.solve();
        if (b.blend > 0) { b.fig.blendBones(b.kept, b.blend * b.blend * (3 - 2 * b.blend)); b.blend -= dt / 0.6; }
        b.fig.draw();
    };
    return { newer: R.newer };
};

// each case: build(R, st) sets the stage and returns the first body; secs to run; where to look
const CASES = {
    car30: { secs: 7, about: 'a saloon at 30 km/h, braking after the hit', car: { kind: 'saloon', kmh: 30 } },
    car70: { secs: 6.5, about: 'a saloon at 70 km/h, braking 0.5 s after the hit', car: { kind: 'saloon', kmh: 70 } },
    van50: { secs: 6.5, about: 'a van (high front) at 50 km/h', car: { kind: 'van', kmh: 50 } },
    bonnet: { secs: 7, about: 'scooped onto the bonnet at 18 km/h, then the car brakes hard', car: { kind: 'saloon', kmh: 18, brakeAt: 0.9, decel: 9 } },
    shotLeg: { secs: 4, about: 'pistol in the leg (dies)', shot: { y: 0.55, imp: 1, cause: 'legs' } },
    shotChest: { secs: 4, about: 'pistol in the chest', shot: { y: 1.25, imp: 1, cause: 'chest' } },
    shotHead: { secs: 4, about: 'pistol in the head', shot: { y: 1.62, imp: 1, cause: 'head' } },
    minigun: { secs: 4, about: 'minigun burst in the chest', shot: { y: 1.2, imp: 2.2, cause: 'chest', burst: 8 } },
    shove: { secs: 8, about: 'a shove from behind (alive)', shove: true },
    c4: { secs: 5, about: 'a C-4 blast 2.5 m away' },
    wall: { secs: 6.5, about: 'thrown by a blast into a wall 1.5 m behind' },
    roof: { secs: 7, about: 'off a roof 8 m up' },
    stairs: { secs: 10, about: 'pushed down a flight of stairs' },
    slope: { secs: 7, about: 'knocked down a 25 degree slope' },
    water: { secs: 7, about: 'pushed into deep water' },
    bike: { secs: 7, about: 'off a motorbike at 50 km/h' },
    pile: { secs: 5, about: 'two bodies falling on each other' },
    getupBack: { secs: 6, about: 'pushed over backwards, then gets up (from the back)', getup: -1 },
    getupFront: { secs: 6, about: 'pushed over forwards, then gets up (from the front)', getup: 1 },
};

async function studio(page) {
    await page.goto(pathToFileURL(html).href + '#studio-manual');
    await page.waitForFunction(() => window.__NH_STUDIO, null, { timeout: 600000 });
    const info = await page.evaluate(STAGE);
    console.log(`[ragdoll] studio (${info.newer ? 'new' : 'old'} ragdoll), tag ${TAG}`);
    await page.evaluate(() => { const st = window.__NH_STUDIO; st.paused = true; st.hold = true; st.orbit = false; st.setQuality('high'); });
    const ev = (fn, arg) => page.evaluate(fn, arg);
    for (const [name, C] of Object.entries(CASES)) {
        if (ONLY && !ONLY.includes(name)) continue;
        console.log(`${name}: ${C.about}`);
        // build
        await ev(([name, C]) => {
            const st = window.__NH_STUDIO, R = window.__RG, THREE = st.THREE;
            R.clear();
            const look = { id: undefined };
            const yawX = Math.PI / 2;           // facing +x
            const mk = (x, y, z, yaw, clip, arg) => R.person(x, y, z, yaw, clip || 'stand', arg || {}, look);
            R.cam = { near: [0, 1.1, 4.5], at: [0, 0.6, 0], far: 15 };
            R.case = name;
            if (C.car) {
                const p = mk(0, 0, 0, 0);                    // side on to the car
                const car = st.add(C.car.kind, -8, 0, yawX, { paint: 0x1c3f8f });
                const v = new THREE.Vector3(C.car.kmh / 3.6, 0, 0);
                const c = { car, v, box: null, hitX: -0.2, brakeAt: C.car.brakeAt, decel: C.car.decel || 8 };
                c.box = R.carBox(car);
                car.pos.x = -car.hl - 0.3 - v.x * 0.06;
                c.onContact = (c) => {
                    const s = c.v.length();
                    // what the game hands the ragdoll today: people.js (knocked down) or deaths.js (killed, over 54 km/h)
                    let b;
                    if (R.newer) b = R.knock(p, 0, 0, 0, 1, { hitBy: c.box, speed: s, cause: s > 15 ? 'car' : 'down' });
                    else if (s > 15) b = R.knock(p, s * 0.7, 2.2 + s * 0.12, 0, 0.1);
                    else b = R.knock(p, s * 0.6 * 1.2, 1.2 + s * 0.6 * 0.25, 0, 1);
                    if (c.brakeAt === undefined) c.brakeAt = R.t + (s > 15 ? 0.5 : 0.3);
                    b.impactX = c.car.pos.x + c.car.hl;
                };
                R.cars.push(c);
                R.cam = { near: [2, 1.4, 6.5], at: [3, 0.6, 0], far: 18, follow: true };
            } else if (C.shot) {
                const p = mk(0, 0, 0, -yawX);              // facing -x: the shot comes from -x, pushes +x
                const S = C.shot;
                R.pending = () => {
                    if (R.newer) {
                        const b = R.knock(p, 0, 0, 0, S.cause === 'head' ? 0 : 1, { cause: S.cause, alive: false });
                        b.r.hit(0, S.y * 1.0, 0, 1, 0, 0, 25 * S.imp);
                        if (S.burst) b.burst = S.burst;
                        return b;
                    }
                    const D = { head: [0.6, 0.2, 0], chest: [1.3, 0.3, 0.25], legs: [-0.7, 0.1, 0.45] }[S.cause];
                    return R.knock(p, D[0] * S.imp, D[1], 0, D[2]);
                };
            } else if (C.shove) {
                const p = mk(0, 0, 0, yawX);
                R.pending = () => R.newer ? R.knock(p, 2.6, 0.2, 0, 1, { cause: 'shove', alive: true }) : R.knock(p, 2.6 * 1.2, 1.2 + 0.8, 0, 1);
            } else if (name === 'c4' || name === 'wall') {
                const p = mk(0, 0, 0, yawX);
                if (name === 'wall') { R.box(2.2, 1.5, 0, 1, 3, 6); R.cols.push({ type: 0, x: 2.2, z: 0, hx: 0.5, hz: 3, y0: 0, y1: 3, r: 3.04, alive: true }); }
                R.pending = () => {
                    if (R.newer) { const b = R.knock(p, 0, 0, 0, 0, { cause: 'explosion' }); b.r.blast(-2.5, 0.3, 0, 52); return b; }
                    return R.knock(p, 6, 4.5, 0, 0);
                };
                R.cam = { near: [1.5, 1.3, 6], at: [2, 0.8, 0], far: 18 };
            } else if (name === 'roof') {
                R.ground = (x, z, y) => (x < 0 && y > 7.6 ? 8 : 0);
                R.box(-4, 4, 0, 8, 8, 6);
                R.cols.push({ type: 0, x: -4, z: 0, hx: 4, hz: 3, y0: 0, y1: 8, r: 5, alive: true });
                const p = mk(-0.25, 8, 0, yawX);
                R.pending = () => R.newer ? R.knock(p, 1.6, 0, 0, 1, { cause: 'fall', alive: true }) : R.knock(p, 1.6, 0, 0, 1);
                R.cam = { near: [3, 4, 11], at: [1, 3.5, 0], far: 22 };
            } else if (name === 'stairs') {
                const n = 10, rise = 0.17, run = 0.3, H = n * rise;
                R.ground = (x) => (x < 0 ? H : x < n * run ? H - rise * (Math.floor(x / run) + 1) : 0);
                R.box(-2, H / 2, 0, 4, H, 3);
                for (let i = 0; i < n; i++) R.box(i * run + run / 2, (H - rise * (i + 1)) / 2, 0, run, Math.max(0.01, H - rise * (i + 1)), 3);
                const p = mk(-0.3, H, 0, yawX);
                R.pending = () => R.newer ? R.knock(p, 2.4, 0.3, 0, 1, { cause: 'shove', alive: true }) : R.knock(p, 2.4 * 1.2, 1.2 + 0.7, 0, 1);
                R.cam = { near: [1.5, 2.2, 6], at: [1.5, 0.9, 0], far: 18 };
            } else if (name === 'slope') {
                const tn = Math.tan(25 / 57.3);
                R.ground = (x) => (x < -8 ? 8 * tn : x < 0 ? -x * tn : 0);
                const g = new THREE.Mesh(new THREE.PlaneGeometry(8 / Math.cos(25 / 57.3), 6), new THREE.MeshStandardMaterial({ color: 0x6b6f5a, roughness: 0.95, side: THREE.DoubleSide }));
                g.rotation.set(-Math.PI / 2, 25 / 57.3, 0, 'XYZ'); g.position.set(-4, 4 * tn, 0); g.receiveShadow = true; st.scene.add(g); R.meshes.push(g);
                R.box(-10, 8 * tn / 2, 0, 4, 8 * tn, 6);
                const p = mk(-5, 5 * tn, 0, yawX);
                R.pending = () => R.newer ? R.knock(p, 3, 0.3, 0, 1, { cause: 'down', alive: true }) : R.knock(p, 3 * 1.2, 1.2 + 0.9, 0, 1);
                R.cam = { near: [-2, 2.5, 7], at: [-2, 1, 0], far: 18 };
            } else if (name === 'water') {
                R.ground = (x) => (x > 0.5 && x < 8 ? -3 : 0);
                R.waterAt = (x) => (x > 0.5 && x < 8 ? -0.3 : -100);
                // (the stage's own floor would hide the pool: banks, a bottom and the water as boxes instead)
                st.ground.visible = false;
                R.box(-10, -1.5, 0, 21, 3, 30); R.box(18, -1.5, 0, 20, 3, 30); R.box(4.25, -3.25, 0, 7.5, 0.5, 30);
                R.box(4.25, -0.3 - 1.35, 0, 7.5, 2.7, 30, R.waterMat);
                const p = mk(0, 0, 0, yawX);
                R.pending = () => R.newer ? R.knock(p, 3, 1.5, 0, 1, { cause: 'shove', alive: true }) : R.knock(p, 3 * 1.2, 1.2 + 0.9, 0, 1);
                R.cam = { near: [2, 1.2, 6], at: [2.5, -0.3, 0], far: 18 };
            } else if (name === 'bike') {
                const p = mk(0, 0.35, 0, yawX, 'ride', { lean: 0, steer: 0, footDown: 0 });
                R.pending = () => R.newer ? R.knock(p, 13.9, 1.5, 0, 1, { cause: 'down', alive: true }) : R.knock(p, 13.9, 1.5 + 0.3, 0, 1);
                R.cam = { near: [8, 1.6, 9], at: [9, 0.5, 0], far: 22, follow: true };
            } else if (C.getup) {
                const p = mk(0, 0, 0, yawX);
                R.pending = () => R.newer ? R.knock(p, 2.2 * C.getup, 0.3, 0, 0.3, { cause: 'down', alive: true }) : R.knock(p, 2.2 * C.getup * 1.2, 1.6, 0, 1);
                R.getupAt = 3.0;
            } else if (name === 'pile') {
                const a = mk(-0.45, 0, 0, yawX), b = mk(0.45, 0, 0.1, -yawX);
                R.pending = () => {
                    const A = R.newer ? R.knock(a, 2.4, 0.4, 0, 0.2, { cause: 'shove' }) : R.knock(a, 2.4, 1.6, 0, 0.3);
                    R.knock(b, -2.4, 0.4, 0, 0.2, R.newer ? { cause: 'shove' } : undefined);
                    return A;
                };
            }
            if (R.pending) { const b = R.pending(); R.pending = null; void b; }
            st.view(...R.cam.near, ...R.cam.at, 40);
        }, [name, C]);
        // run, with a strip of pictures near and far
        const fps = 60, total = Math.round(C.secs * fps);
        const at = [0, 0.1, 0.2, 0.35, 0.55, 0.8, 1.2, 2, C.secs - 0.02].map((t) => Math.round(t * fps));
        const near = [], far = [];
        for (let f = 0; f <= total; f++) {
            const want = at.includes(f);
            await ev(([want, burstOn]) => {
                const R = window.__RG;
                R.frame(1 / 60);
                // the minigun: more bullets into the same body, 20 a second
                const b = R.bodies[0];
                if (burstOn && b && b.burst && R.newer && Math.round(R.t * 60) % 3 === 0 && b.burst-- > 0) b.r.hit(b.r.p[3], b.r.p[4] - 0.15, b.r.p[5], 1, 0, 0, 45);
                if (want) { const st = window.__NH_STUDIO; if (R.cam.follow && b) { const x = b.r.p[0]; st.view(x - 1.5, R.cam.near[1], R.cam.near[2], x, R.cam.at[1], 0, 40); } }
            }, [want, true]);
            if (want) {
                const tag = String(f).padStart(4, '0');
                await ev(() => { const st = window.__NH_STUDIO; st.need = 2; });
                await page.waitForTimeout(30);
                await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
                const a = path.join(outDir, `_${name}_n${tag}.png`); await page.screenshot({ path: a }); near.push(a);
                await ev(() => { const st = window.__NH_STUDIO, R = window.__RG, b = R.bodies[0], x = b ? b.r.p[0] : 0, z = b ? b.r.p[2] : 0; const c = R.cam; st.view(x - c.far * 0.35, (c.at[1] || 0.6) + 2.2, z + c.far * 0.94, x, c.at[1] || 0.6, z, 40); st.need = 2; });
                await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
                const b2 = path.join(outDir, `_${name}_f${tag}.png`); await page.screenshot({ path: b2 }); far.push(b2);
                await ev(() => { const st = window.__NH_STUDIO, R = window.__RG; st.view(...R.cam.near, ...R.cam.at, 40); });
            }
        }
        const sum = await ev(() => { const R = window.__RG; return R.bodies.map((b) => ({ ...R.sum(b), impactX: b.impactX, snap: b.snap })); });
        // strips
        try {
            // a 3 x 3 sheet, read left to right, top to bottom
            const grid = (list, out) => { const rows = []; for (let i = 0; i < list.length; i += 3) rows.push('(', ...list.slice(i, i + 3), '+append', ')'); execFileSync('convert', [...rows, '-append', '-resize', '60%', out]); };
            grid(near, path.join(outDir, `${name}_near.png`));
            grid(far, path.join(outDir, `${name}_far.png`));
            for (const f of [...near, ...far]) fs.unlinkSync(f);
        } catch (e) { console.log('  (no strip: ' + e.message + ')'); }
        report.cases[name] = sum;
        const s = sum[0];
        console.log(`  bad frames: ${s.badAt}\n  rest ${s.rest}s trunk ${s.trunk} low ${s.low} wall ${s.wall} stretch ${s.stretch} knee-bad ${s.kneeBad} elbow-bad ${s.elbowBad} slide-after ${s.slideAfter} jitter ${s.jitter} thrown ${s.thrown} end hips ${s.end.hipG}`);
        // the bars
        expect(s.low > -0.02, `${name}: no point below the ground (lowest ${s.low} m)`);
        expect(s.wall < 0.03, `${name}: no point inside a wall (deepest ${s.wall} m)`);
        expect(s.stretch < 0.05, `${name}: limbs keep their length (worst ${(s.stretch * 100).toFixed(1)} %)`);
        expect(s.trunk < 0.045, `${name}: the trunk keeps its shape (worst ${(s.trunk * 100).toFixed(1)} cm)`);
        expect(s.kneeBad < 3 && s.elbowBad < 3, `${name}: knees and elbows bend the right way and in range (bad frames ${s.kneeBad}, ${s.elbowBad})`);
        if (!C.getup) {
            expect(s.rest >= 0 && s.rest < C.secs - 0.8, `${name}: comes to rest (at ${s.rest} s)`);
            expect(s.jitter < 0.06, `${name}: still once at rest (fastest point ${s.jitter} m/s)`);
        }
        if (C.getup) {
            const g = s.snap || {};
            console.log(`  get-up: lies face ${g.faceUp ? 'up' : 'down'}, clip from the ${g.front ? 'front' : 'back'}; clip's first pose from the body: pelvis ${g.pelvis} m, neck ${g.neck} m, head ${g.head} m`);
            expect(g.faceUp === (C.getup < 0), `${name}: lands face ${C.getup < 0 ? 'up' : 'down'} (${g.faceUp ? 'up' : 'down'})`);
            expect(g.front === !g.faceUp, `${name}: gets up from the ${g.faceUp ? 'back' : 'front'} (clip from the ${g.front ? 'front' : 'back'})`);
            expect(g.pelvis < 0.25 && g.head < 0.45, `${name}: the clip starts where the body lies (pelvis ${g.pelvis} m, head ${g.head} m: no snap)`);
        }
        if (name === 'car70') expect(s.thrown > 8 && s.thrown < 40, `car70: thrown a sensible distance (${s.thrown} m from where it stood)`);
        if (name === 'car30') expect(s.thrown > 1.5 && s.thrown < 12, `car30: thrown a sensible distance (${s.thrown} m)`);
        if (name === 'bonnet') expect(s.end.hipG < 0.4, `bonnet: slid off the bonnet onto the road when the car braked (hips ${s.end.hipG} m up)`);
        if (name === 'water') expect(s.end.hipY > -1.6 && s.end.hipY < 0, `water: floats near the surface (hips at ${s.end.hipY} m, surface -0.3)`);
        if (['shotLeg', 'shotChest', 'shotHead', 'shove', 'c4'].includes(name)) expect(s.slideAfter < (name === 'c4' ? 4 : name === 'shove' ? 1.6 : 1.2), `${name}: little sliding once down (${s.slideAfter} m)`);
    }
}

// ------------------------------------------------------------------ the real game
async function game(page) {
    await page.addInitScript(() => {
        try {
            for (const k of Object.keys(localStorage)) if (k.startsWith('sbs.save')) localStorage.removeItem(k);
            localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.7, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0, people: 0, softBody: false, blood: true }));
        } catch (e) { /* */ }
    });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000 });
    await page.click('#btn-play', { force: true, timeout: 600000 });
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.deaths && window.__NH.people, null, { timeout: 600000 });
    const ev = (fn, arg) => page.evaluate(fn, arg);
    await ev(() => {
        const g = window.__NH;
        g.tuner.bench = null; g.tuner.tick = () => {};
        // frames of exactly 1/60 s, stepped by the test; drawn only for the pictures
        g.clock.getDelta = () => 1 / 60;
        g.noDraw = true;
        if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
        if (g.police) g.police.wanted = 0;
        g.hour = 13;
    });
    // frames stepped by hand: 1/60 s each
    const frames = (n) => ev((n) => { const g = window.__NH; for (let i = 0; i < n; i++) g.frame(); }, n);
    await frames(30);
    // a picture with the camera 4 m from the body (or the player), a little above it
    const snap = async (name, player = false) => {
        await ev((player) => {
            const g = window.__NH, P = g.people;
            let x, y, z;
            const e = player ? P.playerRag : (window.__ps && window.__ps[0] && P.pedFigs.get(window.__ps[0]));
            if (e && e.rag) { x = e.rag.p[0]; y = e.rag.p[1]; z = e.rag.p[2]; } else if (player) { x = g.player.pos.x; y = g.player.pos.y + 0.5; z = g.player.pos.z; } else { const p = window.__ps[0]; x = p.x; y = p.y + 0.5; z = p.z; }
            const cx = x + 3.2, cz = z + 2.6, cy = y + 1.6;
            g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(x - cx, z - cz), pitch: -Math.atan2(cy - y, Math.hypot(cx - x, cz - z)) };
            g.noDraw = false; g.frame(); g.frame();
        }, player);
        await page.screenshot({ path: path.join(outDir, `game_${name}.png`) });
        await ev(() => { window.__NH.noDraw = true; });
    };
    const R = report.game;
    // a stage in front of the player
    const spawn = (opts) => ev((opts) => {
        const g = window.__NH, peds = g.peds, pl = g.player;
        for (let k = peds.list.length - 1; k >= 0; k--) peds.remove(k);
        const yaw = pl.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
        const out = [];
        for (let i = 0; i < (opts.n || 1); i++) {
            const x = pl.pos.x + fx * (4 + i * 0.0) + Math.cos(yaw) * (i - (opts.n || 1) / 2) * 1.6, z = pl.pos.z + fz * 4 - Math.sin(yaw) * (i - (opts.n || 1) / 2) * 1.6;
            const p = peds.spawnFleeing(x, z, yaw);
            p.x = x; p.z = z; p.y = g.world.groundAt(x, z); p.mode = 'idle'; p.idle = 99; p.vx = 0; p.vz = 0; p.yaw = yaw + Math.PI;
            out.push(p);
        }
        window.__ps = out;
        const p = out[0];
        g.debugCam = { x: p.x + Math.cos(yaw) * 4.5, y: p.y + 1.6, z: p.z - Math.sin(yaw) * 4.5, yaw: Math.atan2(-Math.cos(yaw), Math.sin(yaw)), pitch: -0.18 };
        return { fx, fz, lx: Math.cos(yaw), lz: -Math.sin(yaw) };
    }, opts);
    const state = () => ev(() => {
        const g = window.__NH, P = g.people, out = [];
        for (const p of window.__ps) {
            const e = P.pedFigs.get(p), r = e && e.rag;
            let low = 9;
            if (r && r.p) for (let i = 0; i < 15; i++) low = Math.min(low, r.p[i * 3 + 1] - g.world.groundAt(r.p[i * 3], r.p[i * 3 + 2], r.p[i * 3 + 1] + 0.3));
            out.push({ mode: p.mode, rag: !!r, sleeping: !!(r && r.sleeping), low: +low.toFixed(3), x: +p.x.toFixed(2), z: +p.z.toFixed(2) });
        }
        return out;
    });
    const watch = async (name, n, every = 20) => {
        let lowest = 9; const seq = [];
        for (let i = 0; i < n; i += every) {
            await frames(every);
            const s = await state();
            for (const q of s) lowest = Math.min(lowest, q.low);
            seq.push(s[0]);
        }
        return { lowest, seq };
    };
    // 1. shots: pistol in the leg, the chest; minigun
    for (const [name, y, dmg, burst] of [['pistolLeg', 0.55, 30, 1], ['pistolChest', 1.25, 500, 1], ['minigun', 1.2, 30, 12]]) {
        const S = await spawn({ n: 1 });
        await frames(10);
        for (let k = 0; k < burst; k++) {
            await ev(([S, y, dmg]) => {
                const g = window.__NH, p = window.__ps[0], W = g.weapons;
                W.personHit({ ref: p, x: p.x, y: p.y + y, z: p.z, head: false, kind: 'ped' }, -S.fx, 0, -S.fz, dmg, false, false);
            }, [S, y, dmg]);
            await frames(3);
        }
        const w = await watch(name, 240);
        await snap(name);
        R[name] = w;
        console.log(`${name}: ${w.seq.map((q) => (q.rag ? (q.sleeping ? 'zz' : 'rag') : q.mode)).join(' ')} lowest ${w.lowest}`);
        expect(w.lowest > -0.03, `game ${name}: no point below the ground (${w.lowest})`);
    }
    // 2. run over by a real car at 60 km/h
    {
        const S = await spawn({ n: 1 });
        const r0 = await ev((S) => {
            const g = window.__NH, p = window.__ps[0];
            const car = g.spawnCarAt ? null : null; void car;
            const v = g.vehicles.find((c) => c.type === 'car');
            if (!v) return { err: 'no car' };
            const yaw = Math.atan2(S.lx, S.lz);
            // (the bumper just reaching the person, at 60 km/h: too late to jump aside)
            v.place(p.x - S.lx * (v.hl + 0.1), p.y, p.z - S.lz * (v.hl + 0.1), yaw);
            v.vel.set(S.lx * 16.7, 0, S.lz * 16.7); v.awake = true;
            window.__car = v;
            g.crimes.hurtPed(p, 200, v.vel.x, v.vel.z, 'car');
            return { ok: true, kind: v.kind };
        }, S);
        if (r0.err) console.log('  car: ' + r0.err);
        else {
            const w = await watch('car', 300);
            await snap('car60');
            R.car60 = w;
            const thrown = await ev(() => { const p = window.__ps[0]; return p.mode; });
            console.log(`car60: ${w.seq.map((q) => (q.rag ? (q.sleeping ? 'zz' : 'rag') : q.mode)).join(' ')} lowest ${w.lowest} (${thrown})`);
            expect(w.seq.some((q) => q.rag), 'game car60: a ragdoll takes the body');
            expect(w.lowest > -0.03, `game car60: no point below the ground (${w.lowest})`);
        }
    }
    // 3. the player thrown off a motorbike at 50 km/h (people.js: a knock with the bike's speed)
    {
        const r = await ev(() => {
            const g = window.__NH, pl = g.player, P = g.people;
            for (let k = g.peds.list.length - 1; k >= 0; k--) g.peds.remove(k);
            // (the blast above may have knocked the player down too: up again first)
            pl.knock = 0; if (g.weapons.down && g.weapons.wake) g.weapons.wake(); g.weapons.health = 100;
            // (the camera back near the player first: a figure far from it is not given a ragdoll)
            g.debugCam = null;
            for (let i = 0; i < 30; i++) g.frame();
            const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
            pl.vel.set(fx * 13.9, 1.5, fz * 13.9); pl.knock = 1.8; pl.onGround = false;
            const p0 = { x: pl.pos.x, z: pl.pos.z };
            let rag = false, low = 9;
            for (let i = 0; i < 150; i++) { g.frame(); const e = P.playerRag; if (e.rag) { rag = true; for (let k = 0; k < 15; k++) low = Math.min(low, e.rag.p[k * 3 + 1] - g.world.groundAt(e.rag.p[k * 3], e.rag.p[k * 3 + 2], e.rag.p[k * 3 + 1] + 0.3)); } }
            return { rag, low: +low.toFixed(3), moved: +Math.hypot(pl.pos.x - p0.x, pl.pos.z - p0.z).toFixed(2) };
        });
        await snap('bike', true);
        R.bike = r;
        console.log(`bike: ${JSON.stringify(r)}`);
        expect(r.rag, 'game bike: the player falls as a ragdoll');
        expect(r.low > -0.03, `game bike: no point below the ground (${r.low})`);
        await ev(() => { const g = window.__NH; g.player.knock = 0; g.player.vel.set(0, 0, 0); for (let i = 0; i < 90; i++) g.frame(); g.debugCam = null; });
    }
    // 4. a C-4 blast 3 m from someone (destruction.blast, as the charge does)
    {
        const S = await spawn({ n: 1 });
        await frames(5);
        const x0 = await ev((S) => { const g = window.__NH, p = window.__ps[0]; window.__p0 = { x: p.x, z: p.z }; g.destruction.blast(p.x - S.lx * 3, p.y + 0.3, p.z - S.lz * 3, 1900, 11.5, { byPlayer: false }); return true; }, S);
        void x0;
        const w = await watch('c4', 300);
        const moved = await ev(() => { const p = window.__ps[0]; return +Math.hypot(p.x - window.__p0.x, p.z - window.__p0.z).toFixed(2); });
        await snap('c4');
        R.c4 = { ...w, moved };
        console.log(`c4: ${w.seq.map((q) => (q.rag ? (q.sleeping ? 'zz' : 'rag') : q.mode)).join(' ')} lowest ${w.lowest}, thrown ${moved} m`);
        expect(w.seq.some((q) => q.rag), 'game c4: a ragdoll takes the body');
        expect(w.lowest > -0.03, `game c4: no point below the ground (${w.lowest})`);
        expect(moved > 1.5 && moved < 25, `game c4: thrown away from the blast (${moved} m)`);
    }
    // 5. ten at once: the cost
    {
        await spawn({ n: 10 });
        await frames(5);
        await ev(() => { const g = window.__NH; for (const p of window.__ps) g.crimes.hurtPed(p, 200, Math.random() - 0.5, 1, 'explosion'); });
        const cost = await ev(() => {
            const g = window.__NH, P = g.people, t = [];
            const step = P.ragStep.bind(P);
            let acc = 0, n = 0;
            P.ragStep = (e, fig, dt) => { const t0 = performance.now(); const r = step(e, fig, dt); acc += performance.now() - t0; n++; return r; };
            for (let i = 0; i < 120; i++) { acc = 0; n = 0; g.frame(); t.push([acc, n]); }
            P.ragStep = step;
            const busy = t.filter((x) => x[1] > 0);
            const per = busy.map((x) => x[0] / x[1]);
            per.sort((a, b) => a - b);
            const tot = busy.map((x) => x[0]).sort((a, b) => a - b);
            const q = (a, f) => +a[Math.min(a.length - 1, Math.floor(a.length * f))].toFixed(3);
            return { frames: busy.length, perMedian: q(per, 0.5), perP95: q(per, 0.95), totalMedian: q(tot, 0.5), totalP95: q(tot, 0.95), totalMax: q(tot, 1), active: Math.max(...t.map((x) => x[1])), asleepAtEnd: g.people.rags.stats.asleep, frozen: g.people.rags.stats.frozen };
        });
        R.ten = cost;
        await snap('ten');
        console.log(`ten bodies: ${JSON.stringify(cost)}`);
    }
}

try {
    if (on('studio')) {
        const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
        page.on('pageerror', (e) => problems.push('studio page error: ' + e.message));
        await studio(page);
        await page.close();
    }
    if (on('game')) {
        const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
        page.on('pageerror', (e) => problems.push('game page error: ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
        page.on('console', (m) => { if (m.type() === 'error') problems.push('console error: ' + m.text()); });
        await game(page);
        await page.close();
    }
} catch (e) {
    problems.push('test error: ' + (e.stack || e.message));
} finally {
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.log(`\n${problems.length} problem(s):`); for (const p of problems) console.log('  - ' + p.slice(0, 400)); process.exit(1); }
console.log('\nall ragdoll checks passed');
