// What a crash looks like to the player.
//
//   node web/build.mjs --lite && node web/test/crashlook.mjs
//   NH_Q=verylow,high NH_KINDS=saloon,suv NH_SCEN=wall60,side NH_SOFT=on node web/test/crashlook.mjs
//
// Drives each body type into a wall at 30, 60 and 100 km/h, into a wall sideways and backwards, rolls it over
// and drops it, at Very low, Low and High, with soft bodies on and off, and writes down what is on the screen
// afterwards: how far the vertices of the DRAWN body have moved from where they were built (the shell and each
// panel, not the solver's nodes), which panels hang or have come off, the glass, the lamps, the wheels, the
// smoke, and whether the car still drives. A traffic car that the player rams is measured the same way.
// With the frame counter on it reads the second line ("body: 180 nodes ...") and checks it against the solver.
//
// Results: web/test/shots/crashlook/results.json and a table on the console. Pictures (chase camera and from
// outside, front and side) are taken for the cases in NH_SHOTS (default: saloon wall60, side, rollover, traffic).
// Exit code 1 when a crash leaves a car looking untouched, on any page error or console error.
//
//   NH_Q      verylow,low,high          NH_SOFT   on,off
//   NH_KINDS  saloon,hatch,suv,pickup,van,muscle,boxtruck,bus
//   NH_SCEN   wall30,wall60,wall100,side,rear,rollover,drop,traffic
//   NH_SHOTS  kind:scenario,... or 'none'   NH_COST=1  the cost of a 60 km/h crash frame by frame (saloon)
//   NH_OUT    a name for the results file (results-<name>.json)
//   NH_FRAME_MS=55  every frame lasts at least that long (a slow laptop: 18 frames a second); 'offset' is a further
//             scenario for it (into a standing car at 100 km/h, half a width to one side)
//   NH_EXTRA=1  instead of the crashes: the Settings row, the engine (steam, cutting out, fire), damage kept over a save

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.join(here, 'shots', 'crashlook');
fs.mkdirSync(shotDir, { recursive: true });

const list = (name, def) => (process.env[name] || def).split(',').map((s) => s.trim()).filter(Boolean);
const QUALITIES = list('NH_Q', 'verylow,low,high');
const KINDS = list('NH_KINDS', 'saloon,hatch,suv,pickup,van,muscle,boxtruck,bus');
const SCENARIOS = list('NH_SCEN', 'wall30,wall60,wall100,side,rear,rollover,drop,traffic');
const SOFTS = list('NH_SOFT', 'on,off');
const SHOTS = process.env.NH_SHOTS === 'none' ? [] : list('NH_SHOTS', 'saloon:wall60,saloon:side,saloon:rollover,saloon:traffic,suv:wall100');
const COST = !!process.env.NH_COST;

const problems = [];
const rows = [];
const deadline = setTimeout(() => { console.error('timed out'); process.exit(3); }, 170 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const LONG = 600000;
let page;
const waitFor = (fn, arg) => page.waitForFunction(fn, arg, { timeout: LONG });
const waitTime = async (s) => { const t0 = await page.evaluate(() => window.__NH.realTime); await waitFor((t) => window.__NH.realTime >= t, t0 + s); };

// ---------------------------------------------------------------------- the page's side
async function install() {
    await page.evaluate(() => {
        const g = window.__NH;
        g.noDraw = true;
        g.settings.traffic = 0; g.settings.people = 0;
        if (g.traffic) g.traffic.agents.length = 0;
        const T = window.__T = { car: null, others: [], wall: null, drive: null, each: null, rec: null, roads: null, crashes: [], sounds: [], shake: 0, hurt: 0 };
        const poll = g.input.poll.bind(g.input);
        // (T.slow: every frame is made to last at least that many milliseconds, as on a slow laptop: 55 is 18 frames a second)
        let lastPoll = performance.now();
        g.input.poll = () => {
            if (T.slow) { while (performance.now() - lastPoll < T.slow) { /* busy */ } }
            lastPoll = performance.now();
            poll(); if (T.drive) Object.assign(g.input.state, T.drive(g.vehicle)); if (T.each) T.each();
        };
        // what the player feels: the crunch (strength asked of the sound), the shake, the hurt
        if (g.audio && g.audio.impact) { const im = g.audio.impact.bind(g.audio); g.audio.impact = (s, own) => { T.sounds.push(s); return im(s, own); }; }
        const sh = g.rig.addShake.bind(g.rig);
        g.rig.addShake = (a) => { T.shake = Math.max(T.shake, a); return sh(a); };
        // a straight, level stretch of road (100 m of it) away from the water, nearest to the start
        T.road = () => {
            if (T.roads) return T.roads[0];
            const plan = g.world.plan, s0 = g.startSpot();
            T.roads = [];
            for (const e of plan.edges) {
                for (const dir of [1, -1]) {
                    const s = g.laneSpot(dir > 0 ? e : { ...e, a: e.b, b: e.a }, 0.5);
                    const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
                    let ok = true, y = g.world.groundAt(s.x, s.z);
                    const y0 = y;
                    for (let d = -15; d <= 100 && ok; d += 5) {
                        const x = s.x + dx * d, z = s.z + dz * d, h = g.world.groundAt(x, z), nr = plan.nearestRoad(x, z, 14);
                        if (!nr || nr.dist > 9 || h < 2.5 || Math.abs(h - y) > 0.25 || Math.abs(h - y0) > 1 || g.world.waterLevelAt(x, z) > h - 1) ok = false;
                        y = h;
                    }
                    if (ok) T.roads.push({ x: s.x, y: y0, z: s.z, yaw: s.yaw, dx, dz, d: Math.hypot(s.x - s0.x, s.z - s0.z) });
                }
            }
            T.roads.sort((p, q) => p.d - q.d);
            const s = T.roads[0];
            for (let d = -20; d <= 105; d += 5) {
                const x = s.x + s.dx * d, z = s.z + s.dz * d;
                if (g.parked) g.parked.clearAround(x, z, 14);
                for (const c of g.world.colliders.query(x, z, 12)) if (c.breakable && Math.hypot(c.x - x, c.z - z) < 11) { c.alive = false; if (c.prop && c.prop.field) c.prop.field.hide(c.prop.index); }
            }
            // the wall: across the road 60 m on, 3 m thick, 5 m high
            const wx = s.x + s.dx * 61.5, wz = s.z + s.dz * 61.5, wy = g.world.groundAt(wx, wz);
            T.wall = g.world.colliders.addOBB(wx, wz, 11, 1.5, Math.atan2(-s.dx, s.dz), wy - 1, wy + 5, {});
            T.wallAt = 60;
            return s;
        };
        // the player in a new car of a kind, standing `along` metres up the stretch, turned by `turn` from the road's direction
        T.fresh = (kind, soft, along, turn, side) => {
            const s = T.road();
            T.drive = null; T.each = null; T.rec = null; T.crashes.length = 0; T.sounds.length = 0; T.shake = 0;
            g.timeScale = 1;
            g.settings.softBody = soft;
            if (g.weapons) { g.weapons.health = 100; g.weapons.down = false; }
            const old = T.car;
            const x = s.x + s.dx * along - s.dz * (side || 0), z = s.z + s.dz * along + s.dx * (side || 0);
            const car = g.spawnCar(kind, x, z, s.yaw + turn, { paint: 0xb8bcc2, finish: 'metallic', tint: 0.3 });
            const oc = car.onCrash;
            car.onCrash = (c, impact, px, py, pz) => { T.crashes.push(impact); return oc(c, impact, px, py, pz); };
            if (g.vehicle) g.exitVehicle(true);
            g.player.knock = 0;
            g.enterVehicle(car, true);
            T.car = car;
            for (const o of T.others) g.removeVehicle(o);
            T.others.length = 0;
            if (old && old !== g.ownCar) g.removeVehicle(old);
            else if (old) { old.place(s.x - s.dx * 18, s.y, s.z - s.dz * 18, s.yaw); }
            if (g.ownCar && g.ownCar !== car && !T.parkedOwn) { T.parkedOwn = true; g.ownCar.place(s.x - s.dx * 18 + s.dz * 30, g.world.groundAt(s.x - s.dx * 18 + s.dz * 30, s.z - s.dz * 18 - s.dx * 30), s.z - s.dz * 18 - s.dx * 30, s.yaw); g.ownCar.awake = false; }
            g.rig.mode = 0;
            return { nodes: 0 };
        };
        // send a car off: a velocity (along the road, across it to the car's... world axes of the stretch), a lift, a spin about the road's direction
        T.launch = (car, along, across, lift, roll) => {
            const s = T.road();
            const vx = s.dx * along - s.dz * across, vz = s.dz * along + s.dx * across;
            const wx = s.dx * roll, wz = s.dz * roll;
            if (car._soft) {
                const h = car._soft.handle, B = h.cur;
                const O = { POS: 0 };
                void O;
                const u = { x: 0, y: 1, z: 0 };
                // the origin of the soft body's frame is on the road under the car
                const p = [car.pos.x - u.x * car.cg, car.pos.y - car.cg + lift, car.pos.z - u.z * car.cg];
                g.soft.host.setPose(h, p, [car.quat.x, car.quat.y, car.quat.z, car.quat.w], [vx, 0, vz], [wx, 0, wz]);
                car._soft.vel.set(vx, 0, vz); car._soft.ang.set(wx, 0, wz); car._soft.pend.length = 0;
                car.vel.set(vx, 0, vz); car.angVel.set(wx, 0, wz); car.pos.y += lift;
                void B;
            } else {
                car.pos.y += lift; car.prevPos.copy(car.pos);
                car.vel.set(vx, 0, vz); car.angVel.set(wx, 0, wz);
            }
        };
        // watch a crash until the car has come to rest (or 8 s of the game's time)
        T.watch = (car, least = 1.2, most = 8) => {
            const R = T.rec = { t0: g.realTime, still: 0, done: false, top: 0, hp0: g.weapons ? g.weapons.health : 100 };
            T.each = () => {
                const t = g.realTime - R.t0, sp = car.speed;
                if (sp > R.top) R.top = sp;
                R.still = sp < 0.5 && car.angVel.length() < 0.5 ? R.still + g.frameDt : 0;
                if ((t > least && R.still > 0.6) || t > most) { R.done = true; R.t = t; T.each = null; }
            };
        };
        const dist3 = (a, b, i) => Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]);
        // what is drawn: how far the vertices of a mesh are from where they were built
        const moved = (now, base, zLo, zHi, out) => {
            let max = 0, sum = 0, n = 0, over = 0;
            for (let i = 0; i < base.length; i += 3) {
                const z = base[i + 2];
                if (z < zLo || z > zHi) continue;
                const d = dist3(now, base, i);
                if (d > max) max = d;
                sum += d; n++;
                if (d > 0.02) over++;
            }
            out.max = max; out.mean = n ? sum / n : 0; out.share = n ? over / n : 0;
            return out;
        };
        T.look = (car) => {
            const o = { kind: car.kind, soft: !!car._soft, damage: car.damage, lod: car.model.lod };
            const pos = car.bodyGeo.attributes.position.array, base = car.basePos;
            let z0 = 1e9, z1 = -1e9;
            for (let i = 2; i < base.length; i += 3) { if (base[i] < z0) z0 = base[i]; if (base[i] > z1) z1 = base[i]; }
            const L = z1 - z0;
            o.body = moved(pos, base, -1e9, 1e9, {});
            o.front = moved(pos, base, z1 - L * 0.28, 1e9, {}).max;
            o.cabin = moved(pos, base, z0 + L * 0.38, z1 - L * 0.38, {}).max;
            o.rear = moved(pos, base, -1e9, z0 + L * 0.28, {}).max;
            o.parts = {};
            let hang = 0, off = 0, bentParts = 0;
            for (const [name, p] of Object.entries(car.parts || {})) {
                const hp = p.def.hinge || p.def.centre || [0, 0, 0];
                const q = p.pivot.quaternion, ang = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
                const shift = Math.hypot(p.pivot.position.x - hp[0], p.pivot.position.y - hp[1], p.pivot.position.z - hp[2]);
                const m = moved(p.mesh.geometry.attributes.position.array, p.base, -1e9, 1e9, {});
                const gone = !!p.gone || !p.pivot.visible || (p.softState || 0) >= 1.5;
                const loose = !gone && (ang > 0.06 || shift > 0.04 || !p.latched);
                if (gone) off++; else if (loose) hang++;
                if (m.max > 0.03) bentParts++;
                o.parts[name] = { state: gone ? 'off' : loose ? 'hangs' : 'on', deg: +(ang * 180 / Math.PI).toFixed(1), shift: +shift.toFixed(3), bent: +m.max.toFixed(3), jammed: !!p.jammed };
            }
            o.hang = hang; o.off = off; o.bentParts = bentParts;
            o.panes = { ...(car.paneState || {}) };
            o.cracked = Object.values(o.panes).filter((v) => v === 1).length;
            o.broken = Object.values(o.panes).filter((v) => v >= 2).length;
            o.paneCount = Object.keys(car.model.panes || {}).length;
            o.lampsOut = car.lampOut ? car.lampOut.size : 0; o.lamps = (car.model.lamps || []).length;
            o.wheels = car.wheelMeshes.map((wm, i) => {
                const w = car.model.wheels[i];
                return { burst: !!(car.burst && car.burst[i]) || !!car.wheels[i].flat, camber: +(wm.pivot.rotation.z * 180 / Math.PI).toFixed(1), toe: +((wm.pivot.rotation.y - (car.wheels[i].steer || 0)) * 180 / Math.PI).toFixed(1), dx: +(wm.pivot.position.x - w.x).toFixed(3), dz: +(wm.pivot.position.z - w.z).toFixed(3), gone: !wm.pivot.visible };
            });
            o.burst = o.wheels.filter((w) => w.burst).length;
            o.bentWheels = o.wheels.filter((w) => Math.abs(w.camber) > 3 || Math.abs(w.toe) > 3 || Math.hypot(w.dx, w.dz) > 0.05).length;
            o.smoke = car.crashFx ? car.crashFx.smoke || 0 : (car.damage > 0.85 ? 1 : 0);
            o.fire = !!car.fire || !!(car.crashFx && car.crashFx.burning);
            o.stalled = !!(car.crashFx && car.crashFx.stalled);
            const up = new (car.pos.constructor)(0, 1, 0).applyQuaternion(car.quat);
            o.upright = up.y > 0.7;
            if (car._soft) { const h = car._soft.handle; o.solver = { nodes: h.nodes, beams: h.beams, plastic: h.plastic, broken: h.broken, bent: h.bent, damage: h.damage }; let cm = 0; if (h.cage && h.cageRest) for (let i = 0; i < h.cageRest.length; i += 3) cm = Math.max(cm, dist3(h.cage, h.cageRest, i)); o.solver.cage = cm; }
            // "looks untouched": nothing drawn has moved 3 cm, no panel hangs or is off, no glass cracked, no lamp out
            o.touched = o.body.max > 0.03 || bentParts > 0 || hang > 0 || off > 0 || o.cracked > 0 || o.broken > 0 || o.lampsOut > 0 || o.burst > 0;
            const el = document.getElementById('fpsmeter');
            o.meter = el && !el.classList.contains('hidden') ? el.textContent : '';
            o.crashes = T.crashes.length; o.hardest = T.crashes.reduce((a, b) => Math.max(a, b), 0);
            o.sound = T.sounds.reduce((a, b) => Math.max(a, b), 0); o.shake = T.shake;
            o.hurt = T.rec ? T.rec.hp0 - (g.weapons ? g.weapons.health : 100) : 0;
            return o;
        };
        // a picture from outside: a camera of the test's own, the frame drawn by hand (the game's loop draws nothing)
        T.snap = (car, ax, ay, az, dist) => {
            const cam = g.camera.clone();
            const p = car.group.position;
            const f = { x: 0, z: 1 };
            const q = car.group.quaternion;
            const v = new (p.constructor)(ax, ay, az).normalize().multiplyScalar(dist);
            const yawOnly = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
            void f;
            const c = Math.cos(yawOnly), s = Math.sin(yawOnly);
            cam.position.set(p.x + v.x * c + v.z * s, Math.max(g.world.groundAt(p.x, p.z) + 0.5, p.y + v.y), p.z - v.x * s + v.z * c);
            cam.lookAt(p.x, p.y, p.z);
            cam.updateMatrixWorld(true);
            g.renderer.setRenderTarget(null);
            g.renderer.render(g.scene, cam);
        };
    });
}

// ---------------------------------------------------------------------- one crash
const SC = {
    // [where the car starts along the stretch, turned by, sideways, launch: along, across, lift, roll, the least and most seconds to watch]
    wall30: { along: 50, turn: 0, v: [30 / 3.6, 0, 0, 0] },
    wall60: { along: 48, turn: 0, v: [60 / 3.6, 0, 0, 0] },
    wall100: { along: 44, turn: 0, v: [100 / 3.6, 0, 0, 0] },
    side: { along: 'side', turn: Math.PI / 2, v: [45 / 3.6, 0, 0, 0] },       // the car's right-hand side goes into the wall at 45 km/h
    rear: { along: 'rear', turn: 0, v: [40 / 3.6, 0, 0, 0], back: true },            // backwards into the wall at 40 km/h
    rollover: { along: 10, turn: Math.PI / 2, v: [60 / 3.6, 0, 0.5, 4.5], most: 10 },   // tripped sideways at 60 km/h, turning over
    drop: { along: 10, turn: 0, v: [0, 0, 5, 0] },                             // let go 5 m above the road
    traffic: { along: 20, turn: 0, v: [60 / 3.6, 0, 0, 0], other: true },      // into the back of a standing car at 60 km/h
    offset: { along: 20, turn: 0, v: [100 / 3.6, 0, 0, 0], other: true, side: 0.95 },   // ... at 100 km/h, half a car's width to one side
};

async function crash(q, kind, scen, soft) {
    const S = SC[scen];
    const tag = `${q} ${soft ? 'soft' : 'rigid'} ${kind} ${scen}`;
    const dims = await page.evaluate(([kind, soft, S]) => {
        const g = window.__NH, T = window.__T;
        T.road();
        // (the side and the rear start close to the wall: tyres do not slide far sideways, and nobody reverses 50 m)
        const probe = g.spawnCar(kind, 0, 0, 0, {}); const hw = probe.hw, hl = probe.hl; g.removeVehicle(probe);
        const along = S.along === 'side' ? T.wallAt - hw - 1.6 : S.along === 'rear' ? T.wallAt - hl - 5 : S.along;
        T.fresh(kind, soft, along, S.back ? Math.PI : S.turn, 0);
        if (S.other) {
            const s = T.road();
            const sd = S.side || 0;
            const o = g.spawnCar('saloon', s.x + s.dx * (along + hl + 2.4 + 12) - s.dz * sd, s.z + s.dz * (along + hl + 2.4 + 12) + s.dx * sd, s.yaw, { paint: 0x2f6fb0 });
            o.npcBrake = true; o.controls.brake = 1; o.controls.handbrake = 1; o.hasDriver = true;
            T.others.push(o);
        }
        return { hw, hl };
    }, [kind, soft, S]);
    // the car stands there (as a soft body, with its mesh bound to the cage, if soft bodies are on)
    await waitFor((soft) => { const v = window.__T.car; return window.__NH.vehicle === v && v.speed < 0.3 && (soft ? v._soft && v._soft.handle.ready && v._soft.bound !== false : !v._soft); }, soft);
    await waitTime(0.5);
    await page.evaluate(([S]) => { const T = window.__T; T.launch(T.car, S.v[0], S.v[1], S.v[2], S.v[3]); T.watch(T.car, 1.2, S.most || 8); }, [S]);
    await waitFor(() => window.__T.rec && window.__T.rec.done);
    await waitTime(0.6);
    const look = await page.evaluate((other) => { const T = window.__T; const o = T.look(T.car); if (other && T.others[0]) o.other = T.look(T.others[0]); o.softCount = window.__NH.soft ? window.__NH.soft.cars.length : 0; return o; }, !!S.other);
    if (SHOTS.includes(`${kind}:${scen}`)) {
        const name = `${q}_${soft ? 'soft' : 'rigid'}_${kind}_${scen}`;
        // as the player sees it: the game's own frame from the chase camera
        await page.evaluate(() => { window.__NH.noDraw = false; });
        await waitTime(0.8);
        await page.screenshot({ path: path.join(shotDir, name + '_chase.png') });
        await page.evaluate(() => { window.__NH.noDraw = true; });
        await waitTime(0.1);
        for (const [view, a] of [['front', [-0.55, 0.42, 1]], ['left', [1, 0.3, 0.15]], ['right', [-1, 0.3, 0.15]], ['rear', [0.6, 0.45, -1]]]) {
            await page.evaluate(([a, other]) => { const T = window.__T; T.snap(other ? T.others[0] : T.car, a[0], a[1], a[2], 7.5); }, [a, false]);
            await page.screenshot({ path: path.join(shotDir, `${name}_${view}.png`) });
        }
        if (S.other) { await page.evaluate(() => { const T = window.__T; T.snap(T.others[0], 0.7, 0.45, -1, 7.5); }); await page.screenshot({ path: path.join(shotDir, `${name}_struck.png`) }); }
    }
    // does it still drive? full throttle for 3 s, away from the wall (in reverse if the nose is against it)
    const d0 = await page.evaluate(([back]) => {
        const g = window.__NH, T = window.__T, v = T.car;
        const s = T.road();
        const f = v.forward(new (v.pos.constructor)());
        const toWall = f.x * s.dx + f.z * s.dz > 0.3 && (T.wallAt - ((v.pos.x - s.x) * s.dx + (v.pos.z - s.z) * s.dz)) < 14;
        void back;
        T.drive = () => (toWall ? { throttle: 0, brake: 1, steer: 0, handbrake: 0 } : { throttle: 1, brake: 0, steer: 0, handbrake: 0 });
        return { x: v.pos.x, z: v.pos.z, yaw: v.yaw, toWall };
    }, [!!S.back]);
    await waitTime(3.5);
    const drv = await page.evaluate((d0) => {
        const T = window.__T, v = T.car;
        T.drive = null;
        let dy = v.yaw - d0.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        return { went: Math.hypot(v.pos.x - d0.x, v.pos.z - d0.z), speed: v.speed * 3.6, turned: dy * 180 / Math.PI, rpm: v.rpm };
    }, d0);
    look.q = q; look.scen = scen; look.softOn = soft; look.drive = drv;
    rows.push(look);
    const b = look.body;
    const parts = Object.entries(look.parts).filter(([, p]) => p.state !== 'on').map(([n, p]) => `${n} ${p.state}`).join(', ') || 'none';
    console.log(`${tag}: drawn body moved ${(b.max * 100).toFixed(1)} cm at most (front ${(look.front * 100).toFixed(0)}, cabin ${(look.cabin * 100).toFixed(0)}, rear ${(look.rear * 100).toFixed(0)}; ${(b.share * 100).toFixed(0)} % of it over 2 cm); panels bent ${look.bentParts}, loose or off: ${parts}; glass ${look.cracked} cracked ${look.broken} out of ${look.paneCount}; lamps out ${look.lampsOut}/${look.lamps}; wheels bent ${look.bentWheels} burst ${look.burst}; damage ${look.damage.toFixed(2)}${look.smoke ? ' smoking' : ''}${look.fire ? ' BURNING' : ''}${look.stalled ? ' stalled' : ''}; ${look.upright ? '' : 'NOT upright; '}then drove ${drv.went.toFixed(1)} m to ${drv.speed.toFixed(0)} km/h turning ${drv.turned.toFixed(0)} deg`
        + (look.solver ? ` | solver ${look.solver.nodes} nodes ${look.solver.beams} beams, cage moved ${(look.solver.cage * 100).toFixed(0)} cm, ${look.solver.broken} broken` : ' | not a soft body')
        + ` | crunch ${look.sound.toFixed(1)}, shake ${look.shake.toFixed(2)}, hurt ${look.hurt.toFixed(0)}` + (look.meter ? ` | "${look.meter}"` : ''));
    if (look.other) { const o = look.other; console.log(`    the car that was struck (${o.soft ? 'soft' : 'rigid'}): drawn body moved ${(o.body.max * 100).toFixed(1)} cm (rear ${(o.rear * 100).toFixed(0)}), panels bent ${o.bentParts}, loose/off ${o.hang}/${o.off}, glass ${o.cracked}+${o.broken}, lamps out ${o.lampsOut}, damage ${o.damage.toFixed(2)}`); }
    // the rules
    const hard = scen !== 'wall30' || true;
    if (hard && !look.touched) problems.push(`${tag}: the car looks untouched`);
    if (look.other && !look.other.touched) problems.push(`${tag}: the struck car looks untouched`);
    if (look.solver && look.solver.cage > 0.1 && look.body.max < look.solver.cage * 0.4) problems.push(`${tag}: the solver's cage moved ${(look.solver.cage * 100).toFixed(0)} cm but the drawn body only ${(look.body.max * 100).toFixed(0)} cm`);
    if (!Number.isFinite(look.body.max) || look.body.max > 3) problems.push(`${tag}: the drawn body has exploded (${look.body.max} m)`);
    return look;
}

// ---------------------------------------------------------------------- the cost of a 60 km/h crash, frame by frame
async function cost(q, soft) {
    // (three crashes of three new cars: one frame of a busy test machine can be long for reasons of its own;
    // the run whose longest crash frame is the middle one of the three is the one printed)
    const runs = [];
    for (let rep = 0; rep < 3; rep++) runs.push(await costOnce(q, soft));
    runs.sort((a, b) => a.worst - b.worst);
    const { frames, win, before } = runs[1];
    const mean = (k, l) => l.reduce((a, f) => a + f[k], 0) / (l.length || 1), max = (k, l) => l.reduce((a, f) => Math.max(a, f[k]), 0);
    console.log(`cost of a 60 km/h crash, ${q}, soft bodies ${soft ? 'on' : 'off'} (saloon; main thread, milliseconds; nothing drawn; the middle one of three runs, whose longest crash frames cost the car ${runs.map((r) => r.worst.toFixed(1)).join(', ')} ms):`);
    console.log(`  driving before the wall (${before.length} frames): the car's own work per frame mean ${(mean('sync', before) + mean('step', before) + mean('fx', before)).toFixed(2)} ms, mesh updates ${before.reduce((a, f) => a + f.skins, 0)}`);
    console.log(`  the ${win.length} frames from the impact: the car's work (step, picture, effects) mean ${(mean('sync', win) + mean('step', win) + mean('fx', win)).toFixed(2)} ms, longest ${max('car', win).toFixed(2)}, of which moving the mesh ${max('skin', win).toFixed(2)}; mesh updates ${win.reduce((a, f) => a + f.skins, 0)}; effects mean ${mean('fx', win).toFixed(2)} longest ${max('fx', win).toFixed(2)}; whole script mean ${mean('script', win).toFixed(1)} longest ${max('script', win).toFixed(1)}; solver ${max('us', win).toFixed(0)} us per sub-step, load ${max('load', win).toFixed(2)}`);
    const grew = win.reduce((a, f) => a + Math.max(0, f.heap), 0);
    console.log(`  memory taken by the page's script over these frames: ${(grew / 1024).toFixed(0)} kB (everything the game does in them, not only the crash)`);
    console.log('  frame by frame from the impact (t s | frame ms | script | car step and picture | of it moving the mesh | vertices moved | normals | effects | km/h | beams broken):');
    for (const f of win.slice(0, 26)) console.log(`    ${f.t.toFixed(2)} | ${f.ms.toFixed(1)} | ${f.script.toFixed(1)} | ${(f.sync + f.step).toFixed(2)} | ${f.skin.toFixed(2)} | ${f.verts} | ${f.normals ? 'yes' : ''} | ${f.fx.toFixed(2)} | ${f.speed.toFixed(0)} | ${f.broken}`);
    void frames;
    return { q, soft, frames: win, worst: runs.map((r) => r.worst) };
}
async function costOnce(q, soft) {
    await page.evaluate(([soft]) => { const T = window.__T; T.road(); T.fresh('saloon', soft, 48, 0, 0); }, [soft]);
    await waitFor((soft) => { const v = window.__T.car; return window.__NH.vehicle === v && v.speed < 0.3 && (soft ? v._soft && v._soft.handle.ready && v._soft.bound === true : !v._soft) && (!window.__NH.crashFx || (v.crashWarm && v.crashWarm.done)); }, soft);
    await waitTime(0.5);
    await page.evaluate(() => {
        const g = window.__NH, T = window.__T, car = T.car;
        const C = T.cost = { frames: [], t0: g.realTime };
        // the work of each frame that belongs to the crash: timed round the calls that do it
        const wrap = (obj, name, key) => { const f = obj[name]; if (!f || f.__w) return; const w = function (...a) { const t = performance.now(); const r = f.apply(this, a); C.cur[key] = (C.cur[key] || 0) + performance.now() - t; return r; }; w.__w = true; obj[name] = w; };
        C.cur = {};
        wrap(car, 'syncVisual', 'sync'); wrap(car, 'step', 'step');
        for (const sys of [g.carFx, g.crashFx]) if (sys) { const f = sys.update; sys.update = function (...a) { const t = performance.now(); const r = f.apply(this, a); C.cur.fx = (C.cur.fx || 0) + performance.now() - t; return r; }; T.unwrap = (T.unwrap || []).concat([[sys, f]]); }
        if (car.setCage) { const f = car.setCage; car.setCage = (c, h, n) => { const t = performance.now(); const k = f(c, h, n); C.cur.skin = (C.cur.skin || 0) + performance.now() - t; C.cur.skins = (C.cur.skins || 0) + 1; C.cur.verts = (C.cur.verts || 0) + (k || 0); if (n !== false) C.cur.normals = 1; return k; }; }
        // (the cheap model: the fold and the dent are done inside crash())
        { const f = car.crash; car.crash = function (...a) { const t = performance.now(); const r = f.apply(this, a); C.cur.skin = (C.cur.skin || 0) + performance.now() - t; C.cur.skins = (C.cur.skins || 0) + 1; return r; }; }
        const mem = () => (performance.memory ? performance.memory.usedJSHeapSize : 0);
        let last = performance.now(), m0 = mem();
        T.each = () => {
            const now = performance.now();
            const h = car._soft ? car._soft.handle : null;
            C.frames.push({ t: +(g.realTime - C.t0).toFixed(3), ms: +(now - last).toFixed(2), script: +(g.lastScript || 0).toFixed(2), sync: +(C.cur.sync || 0).toFixed(3), skin: +(C.cur.skin || 0).toFixed(3), skins: C.cur.skins || 0, verts: C.cur.verts || 0, normals: C.cur.normals || 0, fx: +(C.cur.fx || 0).toFixed(3), step: +(C.cur.step || 0).toFixed(3), car: +((C.cur.sync || 0) + (C.cur.step || 0) + (C.cur.fx || 0)).toFixed(3), speed: +(car.speed * 3.6).toFixed(1), heap: mem() - m0, us: g.soft ? +g.soft.host.stats.usPerSubstep.toFixed(1) : 0, load: g.soft ? +g.soft.host.stats.load.toFixed(3) : 0, broken: h ? h.broken : 0 });
            last = now; C.cur = {}; m0 = mem();
        };
        T.launch(car, 60 / 3.6, 0, 0, 0);
    });
    await waitTime(3);
    const frames = await page.evaluate(() => { const T = window.__T; T.each = null; for (const [sys, f] of T.unwrap || []) sys.update = f; T.unwrap = []; return T.cost.frames; });
    const i0 = frames.findIndex((f, i) => i > 2 && f.speed < frames[1].speed - 6);
    const win = frames.slice(Math.max(0, i0 - 3), i0 + 40), before = frames.slice(0, Math.max(1, i0 - 3));
    return { frames, win, before, worst: win.reduce((a, f) => Math.max(a, f.car), 0) };
}

// ---------------------------------------------------------------------- the damage stays with the car over a save
async function saved(q, soft) {
    const tag = `${q} ${soft ? 'soft' : 'rigid'} save`;
    await page.evaluate(([soft]) => {
        const g = window.__NH, T = window.__T, s = T.road();
        T.drive = null; T.each = null; T.crashes.length = 0; T.sounds.length = 0; T.shake = 0;
        g.settings.softBody = soft;
        // (the setting is kept too: the game that is loaded again has soft bodies on or off as this one)
        try { const k = 'sbs.settings.v1', st = JSON.parse(localStorage.getItem(k) || '{}'); st.softBody = soft; localStorage.setItem(k, JSON.stringify(st)); } catch (e) { /* storage blocked */ }
        if (g.vehicle !== g.ownCar) { if (g.vehicle) g.exitVehicle(true); g.player.knock = 0; g.ownCar.awake = true; g.enterVehicle(g.ownCar, true); }
        if (T.car && T.car !== g.ownCar) { g.removeVehicle(T.car); }
        T.car = g.ownCar; T.parkedOwn = false;
        g.ownCar.repair();
        g.ownCar.place(s.x + s.dx * 48, g.world.groundAt(s.x + s.dx * 48, s.z + s.dz * 48), s.z + s.dz * 48, s.yaw);
    }, [soft]);
    await waitFor((soft) => { const v = window.__T.car; return v.speed < 0.3 && (soft ? v._soft && v._soft.handle.ready && v._soft.bound !== false : !v._soft); }, soft);
    await waitTime(0.5);
    await page.evaluate(() => { const T = window.__T; T.launch(T.car, 60 / 3.6, 0, 0, 0); T.watch(T.car, 1.2, 8); });
    await waitFor(() => window.__T.rec && window.__T.rec.done);
    await waitTime(1.2);        // (the solver hands its state over four times a second at most)
    const a = await page.evaluate(() => { const g = window.__NH, T = window.__T; const o = T.look(T.car); g.save('auto'); o.saveOk = g.saveOk; sessionStorage.setItem('crashlook.keep', '1'); return o; });
    await page.reload({ timeout: LONG });
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: LONG });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });      // (the tuner and the 30 fps floor do not change the quality being looked at)
    await page.click('#btn-continue', { force: true, timeout: LONG });
    await waitFor(() => window.__NH.state === 'playing');
    await page.evaluate(() => { sessionStorage.removeItem('crashlook.keep'); window.__NH.hour = 13; });
    await install();
    await page.evaluate(() => { window.__T.car = window.__NH.ownCar; });
    // (a soft body shows its kept shape once the solver has it and the mesh is bound to the cage)
    await waitFor((soft) => { const v = window.__NH.ownCar; return soft ? v._soft && v._soft.handle.ready && v._soft.bound === true && v._soft.shown !== -1 : true; }, soft);
    await waitTime(1);
    const b = await page.evaluate(() => { const T = window.__T; return T.look(T.car); });
    const off = (o) => Object.entries(o.parts).filter(([, p]) => p.state === 'off').map(([n]) => n).sort().join(',');
    console.log(`${tag}: before the save the drawn body had moved ${(a.body.max * 100).toFixed(0)} cm (front ${(a.front * 100).toFixed(0)}), ${a.cracked}+${a.broken} panes, ${a.lampsOut} lamps out, off: ${off(a) || 'nothing'}, damage ${a.damage.toFixed(2)}; after loading it ${(b.body.max * 100).toFixed(0)} cm (front ${(b.front * 100).toFixed(0)}), ${b.cracked}+${b.broken} panes, ${b.lampsOut} lamps out, off: ${off(b) || 'nothing'}, damage ${b.damage.toFixed(2)}${b.soft ? ', a soft body again' : ''}`);
    if (!a.saveOk) problems.push(`${tag}: the save failed`);
    if (!(b.front > a.front * 0.6)) problems.push(`${tag}: the fold did not come back (${(a.front * 100).toFixed(0)} cm before, ${(b.front * 100).toFixed(0)} after)`);
    if (b.cracked + b.broken !== a.cracked + a.broken) problems.push(`${tag}: the glass did not come back as it was`);
    if (b.lampsOut !== a.lampsOut) problems.push(`${tag}: the lamps did not come back as they were`);
    if (off(a) !== off(b)) problems.push(`${tag}: panels that were off are back on (${off(a)} / ${off(b)})`);
    if (Math.abs(b.damage - a.damage) > 0.08) problems.push(`${tag}: damage ${a.damage.toFixed(2)} became ${b.damage.toFixed(2)}`);
    rows.push({ q, scen: 'save', softOn: soft, before: a, after: b });
}

// ---------------------------------------------------------------------- the engine: smoke, cutting out, fire
async function engine(q, soft) {
    const tag = `${q} ${soft ? 'soft' : 'rigid'} engine`;
    await page.evaluate(([soft]) => { const T = window.__T; T.road(); T.fresh('saloon', soft, 40, 0, 0); window.__NH.driverHurt = false; }, [soft]);
    const out = [];
    for (let n = 0; n < 9; n++) {
        await waitFor((soft) => { const v = window.__T.car; return v.speed < 0.6 && (soft ? v._soft && v._soft.handle.ready : !v._soft); }, soft);
        const st = await page.evaluate(() => {
            const g = window.__NH, T = window.__T, v = T.car, s = T.road(), c = v.crashFx || {};
            const r = { damage: v.damage, smoke: c.smoke || 0, fire: !!v.fire, wreck: !!v.wreck, stalls: g.crashFx.counts.stalls, fires: g.crashFx.counts.fires, driving: g.vehicle === v };
            if (!v.fire && !v.wreck && g.vehicle === v) { v.place(s.x + s.dx * 40, g.world.groundAt(s.x + s.dx * 40, s.z + s.dz * 40), s.z + s.dz * 40, s.yaw); }
            return r;
        });
        out.push(st);
        if (st.fire || st.wreck || !st.driving) break;
        await waitFor(() => window.__T.car.speed < 0.3);
        await waitTime(0.4);
        await page.evaluate(() => { const T = window.__T; T.launch(T.car, 100 / 3.6, 0, 0, 0); T.watch(T.car, 1.2, 6); });
        await waitFor(() => window.__T.rec && window.__T.rec.done);
        await waitTime(2.2);
    }
    const last = out[out.length - 1];
    console.log(`${tag}: wall at 100 km/h again and again: ` + out.map((o, i) => `${i}: damage ${o.damage.toFixed(2)} smoke ${o.smoke}${o.fire ? ' ON FIRE' : ''}${o.wreck ? ' wreck' : ''}`).join('; ') + `; the engine cut out ${last.stalls} times, ${last.fires} fire(s) started`);
    if (!out.some((o) => o.smoke >= 1)) problems.push(`${tag}: no steam or smoke`);
    if (!(last.stalls > 0)) problems.push(`${tag}: the engine never cut out`);
    if (!(last.fire || last.wreck || last.fires > 0)) problems.push(`${tag}: the car never caught fire`);
    await page.evaluate(() => { window.__NH.driverHurt = true; });
    rows.push({ q, scen: 'engine', softOn: soft, steps: out });
}

// ---------------------------------------------------------------------- run
const costs = [];
try {
    for (const q of QUALITIES) {
        const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
        page = await ctx.newPage();
        // (the device is given as already detected and measured, or the first start would choose the quality itself)
        await page.addInitScript((s) => {
            try {
                let name = '';
                const c = document.createElement('canvas'), gl = c.getContext('webgl2');
                if (gl) {
                    name = String(gl.getParameter(gl.RENDERER) || '');
                    if (!name || /^webkit webgl$/i.test(name)) { const i = gl.getExtension('WEBGL_debug_renderer_info'); if (i) name = String(gl.getParameter(i.UNMASKED_RENDERER_WEBGL) || name); }
                    const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
                }
                s.device = { v: 1, raw: name, ms: 5, tier: 4, base: 4, chosen: {}, stepped: null };
                if (!sessionStorage.getItem('crashlook.keep')) {       // (the save check reloads the page and wants what it saved)
                    localStorage.removeItem('sbs.save.v1');
                    localStorage.setItem('sbs.settings.v1', JSON.stringify(s));
                }
            } catch (e) { /* storage blocked */ }
        }, { quality: q, resScale: 0.6, shadows: false, drawDistance: 450, autoRes: false, weather: 'clear', wxv: 2, traffic: 0, people: 0, softBody: true, showFps: true, fpsCap: 0, manual: { quality: true, autoRes: true, resScale: true, shadows: true, drawDistance: true, traffic: true, people: true } });
        page.on('console', (m) => { if (m.type() === 'error') problems.push(`${q}: console error: ${m.text()}`); });
        page.on('pageerror', (e) => problems.push(`${q}: page error: ${e.message}`));
        await page.goto(pathToFileURL(html).href);
        await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: LONG });
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });      // (the tuner and the 30 fps floor do not change the quality being looked at)
        await page.click('#titlemenu button[data-act="play"]', { force: true, timeout: LONG });
        await waitFor(() => window.__NH.state === 'playing');
        const got = await page.evaluate(() => ({ q: window.__NH.settings.quality, name: window.__NH.quality.name, hour: window.__NH.hour }));
        console.log(`---- ${q}: the game runs at "${got.q}" (${got.name})`);
        if (got.q !== q) problems.push(`asked for ${q}, the game chose ${got.q}`);
        await page.evaluate(() => { window.__NH.hour = 13; });
        await install();
        if (process.env.NH_FRAME_MS) await page.evaluate((ms) => { window.__T.slow = ms; }, Number(process.env.NH_FRAME_MS));
        if (process.env.NH_EXTRA) {
            const setting = await page.evaluate(() => {
                const g = window.__NH;
                g.ui.buildSettings();
                const lab = [...document.querySelectorAll('label')].find((l) => l.textContent === 'Crash detail');
                const sel = lab && lab.nextElementSibling && lab.nextElementSibling.querySelector ? (lab.nextElementSibling.tagName === 'SELECT' ? lab.nextElementSibling : lab.nextElementSibling.querySelector('select')) : null;
                const note = sel && sel.nextElementSibling ? sel.nextElementSibling.textContent : '';
                return { row: !!lab, options: sel ? [...sel.options].map((o) => o.textContent) : [], note, simple: g.soft ? g.soft.simple : null, cap: g.soft ? g.soft.host.cap : 0 };
            });
            console.log(`settings: "Crash detail" ${setting.row ? 'is there' : 'IS MISSING'} (${setting.options.join(' | ')}): "${setting.note}"; now ${setting.simple ? 'Simple' : 'Full'}, ${setting.cap} soft bodies at most`);
            if (!setting.row || setting.options.length !== 3 || !setting.note) problems.push(`${q}: the "Crash detail" setting is not on the Settings screen`);
            for (const so of SOFTS) { try { await engine(q, so === 'on'); } catch (e) { problems.push(`${q} ${so} engine: threw ${String(e.message || e).split('\n')[0]}`); } }
            for (const so of SOFTS) { try { await saved(q, so === 'on'); } catch (e) { problems.push(`${q} ${so} save: threw ${String(e.message || e).split('\n')[0]}`); } }
        } else if (COST) { for (const so of SOFTS) costs.push(await cost(q, so === 'on')); }
        else for (const so of SOFTS) for (const kind of KINDS) for (const scen of SCENARIOS) {
            try { await crash(q, kind, scen, so === 'on'); } catch (e) { problems.push(`${q} ${so} ${kind} ${scen}: threw ${String(e.message || e).split('\n')[0]}`); }
        }
        await ctx.close();
    }
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await browser.close();
    clearTimeout(deadline);
}
const out = path.join(shotDir, `results${process.env.NH_OUT ? '-' + process.env.NH_OUT : ''}.json`);
fs.writeFileSync(out, JSON.stringify(COST ? costs : rows));
if (!COST && !process.env.NH_EXTRA) {
    // the table: one line per quality, soft or not, and scenario, over the body types
    console.log('\n| Preset | Soft bodies | Crash | Drawn body moved, cm (least to most over the types) | Panels loose / off | Glass cracked / out | Lamps out | Wheels bent / burst | Still drives | Looks untouched |');
    console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const q of QUALITIES) for (const so of SOFTS) for (const scen of SCENARIOS) {
        const l = rows.filter((r) => r.q === q && r.softOn === (so === 'on') && r.scen === scen);
        if (!l.length) continue;
        const mm = (f) => { const v = l.map(f); return `${Math.min(...v).toFixed(0)} to ${Math.max(...v).toFixed(0)}`; };
        const sum = (f) => l.reduce((a, r) => a + f(r), 0);
        console.log(`| ${q} | ${so} | ${scen} | ${mm((r) => r.body.max * 100)} | ${sum((r) => r.hang)} / ${sum((r) => r.off)} | ${sum((r) => r.cracked)} / ${sum((r) => r.broken)} | ${sum((r) => r.lampsOut)} | ${sum((r) => r.bentWheels)} / ${sum((r) => r.burst)} | ${l.filter((r) => r.drive.went > 3).length} of ${l.length} | ${l.filter((r) => !r.touched).length} of ${l.length} |`);
    }
}
console.log(`\nresults: ${path.relative(process.cwd(), out)}`);
if (problems.length) { console.log('PROBLEMS:'); for (const p of problems) console.log('  - ' + p); process.exit(1); }
console.log('crash look ok');
