// The seam between the soft-body vehicles and the rest of the game: one check for each
// defect that was found there. Soft bodies are on (the default), so the player's car is
// one throughout.
//
//   node web/build.mjs --lite && node web/test/softbody_seam.mjs [check ...]
//   NH_HTML=web/dist/NeonHarbor.html node web/test/softbody_seam.mjs reset kick
//
// Opens the lite build from file:// in Chromium, starts a game and drives it through
// window.__NH. Nothing is drawn (game.noDraw): what is checked is the game's state.
// The checks, by name:
//   reset    the player's own car that has gone into the sea is put back on the road once and stays there;
//            a repair in the garage leaves the car in the garage
//   kick     driving into a bus at 90 km/h stops the car: it is not thrown backwards
//   tyre     a burst tyre is whole after a repair and stays whole
//   post     a car at walking pace does not drive through a lamp post
//   tune     engine, brakes, tyres and armour bought in the garage reach the car being driven
//   parts    a soft car's doors open, its indicators and reversing lamps work, its lamp clock runs
//   near     a rigid car pushes a soft car that has another soft car beside it
//   centre   on a motorbike the cars round the rider are the soft ones, not those where the rider got on
//   scrape   rubbing along a wall is reported for the scrape sound
//   straight a car driven straight on a flat road keeps level (roll under 0.5 deg) and on its line (under 0.3 m
//            to the side over 200 m): the player's own car and a hatch, a pickup, an SUV and a van
// Exit code 1 if a check fails, on any page error or console error and on any network request.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'NeonHarbor-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const only = process.argv.slice(2);

const problems = [];
const deadline = setTimeout(() => { console.error('timed out'); process.exit(3); }, 45 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const LONG = 600000;
let page;

// ---------------------------------------------------------------------- helpers
const waitFor = (fn, arg) => page.waitForFunction(fn, arg, { timeout: LONG });
// seconds of the game's own clock (a slow machine makes long frames, not a slow game)
const waitTime = async (s) => { const t0 = await page.evaluate(() => window.__NH.realTime); await waitFor((t) => window.__NH.realTime >= t, t0 + s); };
const softReady = () => waitFor(() => { const v = window.__NH.ownCar; return window.__NH.vehicle === v && v._soft && v._soft.handle.ready; });

// What the page side of the test needs, once.
async function install() {
    await page.evaluate(() => {
        const g = window.__NH;
        g.noDraw = true;
        // (the game sets quality, traffic and people by the device on a first start, whatever was seeded: say here what the checks need)
        g.settings.traffic = 0; g.settings.people = 0;
        if (g.traffic) g.traffic.agents.length = 0;
        g.soft.host.cap = 4;
        g.softAll = true;          // (at Low the game makes only the player's car and cars just hit soft: these checks want the near ones too)
        const T = window.__T = { spawned: [], colliders: [], drive: null, each: null, cap: 4, roads: null };
        // the test's hand on the controls, and something to run every frame
        const poll = g.input.poll.bind(g.input);
        g.input.poll = () => { poll(); if (T.drive) Object.assign(g.input.state, T.drive(g.vehicle)); if (T.each) T.each(); };
        // straight, level stretches of road (120 m of it ahead) away from the water, nearest to the start first
        T.road = (n) => {
            const plan = g.world.plan;
            if (!T.roads) {
                const s0 = g.startSpot();
                T.roads = [];
                for (const e of plan.edges) {
                    for (const dir of [1, -1]) {
                        const s = g.laneSpot(dir > 0 ? e : { ...e, a: e.b, b: e.a }, 0.5);
                        const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
                        let ok = true, y = g.world.groundAt(s.x, s.z);
                        const y0 = y;
                        for (let d = -15; d <= 120 && ok; d += 7.5) {
                            const x = s.x + dx * d, z = s.z + dz * d, h = g.world.groundAt(x, z), nr = plan.nearestRoad(x, z, 14);
                            if (!nr || nr.dist > 9 || h < 2.5 || Math.abs(h - y) > 0.5 || Math.abs(h - y0) > 3 || g.world.waterLevelAt(x, z) > h - 1) ok = false;
                            y = h;
                        }
                        if (ok) T.roads.push({ x: s.x, y: y0, z: s.z, yaw: s.yaw, dx, dz, d: Math.hypot(s.x - s0.x, s.z - s0.z) });
                    }
                }
                T.roads.sort((p, q) => p.d - q.d);
            }
            return T.roads[Math.min(n, T.roads.length - 1)];
        };
        // parked cars and street furniture off a strip of road
        T.clear = (s, ahead) => {
            for (let d = -10; d <= ahead; d += 5) {
                const x = s.x + s.dx * d, z = s.z + s.dz * d;
                if (g.parked) g.parked.clearAround(x, z, 9);
                for (const c of g.world.colliders.query(x, z, 5)) if (c.breakable && Math.hypot(c.x - x, c.z - z) < 4.5) c.alive = false;
            }
        };
        T.spawn = (kind, x, z, yaw, opts) => { const c = g.spawnCar(kind, x, z, yaw, opts || {}); T.spawned.push(c); return c; };
        // back to the start of a check: the player in their own car, nothing of the last check left
        T.clean = () => {
            T.drive = null; T.each = null;
            g.timeScale = 0;
            for (const c of T.spawned) g.removeVehicle(c);
            T.spawned.length = 0;
            for (const c of T.colliders) c.alive = false;
            T.colliders.length = 0;
            g.soft.host.cap = T.cap;
            if (g.state === 'garage') g.garage.close();
            if (g.vehicle !== g.ownCar) {
                if (g.vehicle) { const v = g.vehicle; g.exitVehicle(true); if (T.home && v === T.home.v) v.place(T.home.x, T.home.y, T.home.z, T.home.yaw); }
                g.player.knock = 0;
                g.enterVehicle(g.ownCar, true);
            }
            g.sunk = 0; g.sinkFade = 0;
            const v = g.ownCar;
            const hurt = v.damage > 0.01 || (v.burst && v.burst.some((b) => b)) || v.wheels.some((w) => w.flat);
            if (hurt) v.repair();
            return hurt;
        };
        T.dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    });
}

// The player's car, whole and a soft body, standing on stretch n of road.
async function setup(n = 0, ahead = 80) {
    await page.evaluate(() => window.__T.clean());
    await softReady();
    const s = await page.evaluate(([n, ahead]) => { const T = window.__T, s = T.road(n); T.clear(s, ahead); window.__NH.vehicle.place(s.x, s.y, s.z, s.yaw); return s; }, [n, ahead]);
    // until the soft body stands there
    await waitFor((s) => { const v = window.__NH.vehicle; return v._soft && v._soft.handle.ready && Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 2 && v.speed < 0.15 && v.groundedCount >= 3; }, s);
    await waitTime(0.3);
    return s;
}

const checks = [];
const check = (name, what, fn) => checks.push({ name, what, fn });
// a check's findings: expect(condition, 'what is wrong')
let failed = [];
const expect = (ok, text) => { if (!ok) failed.push(text); return ok; };

// ---------------------------------------------------------------------- the checks
check('reset', "the player's own car is put back on the road once, and a garage repair leaves it in the garage", async () => {
    await setup(0);
    // into the sea, 3 m under: the game's own checkSunk has to fetch it back
    const sea = await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, plan = g.world.plan;
        let spot = null;
        for (let r = 40; r < 3000 && !spot; r += 20) for (let a = 0; a < 24 && !spot; a++) {
            const x = v.pos.x + Math.cos(a * 0.2618) * r, z = v.pos.z + Math.sin(a * 0.2618) * r;
            if (plan.heightAt(x, z) < -3.5 && plan.heightAt(x, z) > -30 && g.world.waterLevelAt(x, z) === 0 && plan.nearestRoad(x, z, 800)) spot = { x, z, y: plan.heightAt(x, z) };
        }
        if (!spot) return null;
        const reset = g.resetVehicle.bind(g);
        window.__T.resets = 0;
        g.resetVehicle = (...a) => { window.__T.resets++; return reset(...a); };
        v.place(spot.x, spot.y, spot.z, 0);
        return spot;
    });
    if (!expect(sea, 'no sea found to put the car in')) return;
    await waitFor(() => window.__T.resets >= 1);
    await waitTime(5);
    const r = await page.evaluate((sea) => {
        const g = window.__NH, v = g.vehicle, nr = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 800);
        return { resets: window.__T.resets, fromSea: Math.hypot(v.pos.x - sea.x, v.pos.z - sea.z), road: nr ? nr.dist : 999, above: v.pos.y - g.world.waterLevelAt(v.pos.x, v.pos.z), soft: !!v._soft, speed: v.speed, sunk: g.sunk || 0 };
    }, sea);
    console.log(`  after sinking: ${r.resets} reset(s) in 5 s; the car is ${r.fromSea.toFixed(0)} m from where it sank, ${r.road.toFixed(1)} m from the middle of a road, ${r.above.toFixed(2)} m above the water, ${r.soft ? 'a soft body again' : 'not a soft body'}`);
    expect(r.resets === 1, `the game reset the sunk car ${r.resets} times in 5 s (once is right)`);
    expect(r.fromSea > 20 && r.road < 12 && r.above > 0.3, 'the car is not back on the road after sinking');
    expect(r.soft, 'the car is not a soft body again after the reset');
    await page.evaluate(() => { delete window.__NH.resetVehicle; });
    // the garage: drive in damaged, pay for the repair
    await setup(0);
    const m = await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, m = g.activities.markers.find((x) => x.type === 'garage');
        const from = Math.hypot(v.pos.x - m.spot.x, v.pos.z - m.spot.z);
        g.money = 90000;
        v.damage = 0.6;                       // (as a bullet does it: the game's own damage on a soft car)
        g.garage.open(m);
        return { x: m.spot.x, z: m.spot.z, from };
    });
    await waitTime(0.4);
    const shown = await page.evaluate((m) => { const g = window.__NH, p = g.vehicle.group.position; return Math.hypot(p.x - m.x, p.z - m.z); }, m);
    expect(shown < 1.5, `in the garage the car is drawn ${shown.toFixed(1)} m from the garage's spot`);
    await page.evaluate(() => { window.__NH.garage.buy('repair', 1); });
    await waitTime(0.3);
    await page.evaluate(() => { window.__NH.garage.close(); });
    await waitTime(1.5);
    const q = await page.evaluate((m) => { const g = window.__NH, v = g.vehicle; return { d: Math.hypot(v.pos.x - m.x, v.pos.z - m.z), speed: v.speed, damage: v.damage, soft: !!v._soft }; }, m);
    console.log(`  garage: driven in from ${m.from.toFixed(0)} m away; after the repair the car is ${q.d.toFixed(2)} m from the garage's spot at ${(q.speed * 3.6).toFixed(1)} km/h, damage ${q.damage.toFixed(2)}`);
    expect(q.d < 1.5, `after a repair in the garage the car is ${q.d.toFixed(1)} m from the garage (back where it drove in from)`);
    expect(q.damage < 0.05, 'the repair did not repair');
    expect(q.soft, 'the car is not a soft body again after the repair');
});

check('kick', 'driving into a standing bus at 90 km/h stops the car instead of throwing it backwards', async () => {
    const s = await setup(1, 110);
    await page.evaluate((s) => {
        const g = window.__NH, T = window.__T, v = g.vehicle;
        g.soft.host.cap = 1;                          // the bus stays on the game's cheap model, as woken traffic is at first
        // (slow motion: on a loaded test machine a frame can be a fifth of a second, which is 5 m at this speed,
        // and the game would first see the car when it is already deep inside the bus)
        g.timeScale = 0.2;
        const bus = T.spawn('bus', s.x + s.dx * 34, s.z + s.dz * 34, s.yaw);
        bus.controls.handbrake = 1;           // (not the foot brake: held at a standstill it selects reverse)
        const R = T.rec = { min: 1e9, max: -1e9, busMax: 0, hit: false, end: 0, frames: 0, bus, gap: 0, deep: 0 };
        // 25 m/s, as softbody_game.mjs sets a soft car going
        g.soft.host.kick(v._soft.handle, [s.dx * 25, 0, s.dz * 25]);
        T.drive = () => ({ throttle: R.hit ? 0 : 1, brake: 0, steer: 0, handbrake: 0 });
        T.each = () => {
            const f = v.vel.x * s.dx + v.vel.z * s.dz;
            R.frames++;
            if (v.collisionCooldown > 0 || bus.collisionCooldown > 0) R.hit = true;
            if (R.hit) { if (f < R.min) R.min = f; R.busMax = Math.max(R.busMax, bus.vel.x * s.dx + bus.vel.z * s.dz); }
            if (f > R.max) R.max = f;
            R.end = f;
            R.gap = (bus.pos.x - v.pos.x) * s.dx + (bus.pos.z - v.pos.z) * s.dz - bus.hl - v.hl;      // between the car's nose and the bus's tail
            if (R.hit && R.gap < R.deep) R.deep = R.gap;
        };
    }, s);
    await waitFor(() => window.__T.rec.hit);
    await waitTime(1.5);
    const r = await page.evaluate(() => { const R = window.__T.rec; return { min: R.min, max: R.max, busMax: R.busMax, end: R.end, gap: R.gap, deep: R.deep, bus: R.bus.mass, car: window.__NH.vehicle.mass }; });
    console.log(`  a ${r.car.toFixed(0)} kg car into a ${r.bus.toFixed(0)} kg bus at ${(r.max * 3.6).toFixed(0)} km/h: the car's speed along the road afterwards was ${(r.min * 3.6).toFixed(0)} km/h at the least (${(r.end * 3.6).toFixed(0)} km/h after 1.5 s), the bus was pushed to ${(r.busMax * 3.6).toFixed(1)} km/h; the car's box was ${(-r.deep).toFixed(2)} m inside the bus's at the most, ${r.gap.toFixed(2)} m from it at the end`);
    expect(r.max > 18, 'the car did not get up to speed');
    expect(r.busMax > 0.5, 'the bus was not pushed at all');
    // one push of the right size leaves the car at about -1 m/s; it used to leave at -10 to -58 m/s
    expect(r.min > -5, `the car was thrown backwards at ${(-r.min * 3.6).toFixed(0)} km/h`);
    expect(r.deep > -1.5, `the car went ${(-r.deep).toFixed(1)} m into the bus`);
});

check('tyre', 'a burst tyre is whole after a repair and stays whole', async () => {
    await setup(0);
    // shot, as the game does it; then until the soft body's own wheel has burst
    const had = await page.evaluate(() => { const v = window.__NH.vehicle; return v.burstTyre ? v.burstTyre(0) : false; });
    if (!expect(had, 'the car has no tyre to burst')) return;
    await waitFor(() => { const v = window.__NH.vehicle, st = v._soft; return st && st.wmap && st.handle.wheels[st.wmap[0] * 14 + 13] > 1.5; });
    await waitTime(0.3);
    await page.evaluate(() => { window.__NH.vehicle.repair(); });        // the R key and the garage both end here
    await waitTime(1.5);
    const r = await page.evaluate(() => {
        const v = window.__NH.vehicle, st = v._soft;
        return { burst: v.burst ? v.burst.filter((b) => b).length : 0, flat: v.wheels.filter((w) => w.flat).length, soft: !!st, softBurst: st && st.handle.wheels ? [0, 1, 2, 3].filter((i) => st.handle.wheels[i * 14 + 13] > 1.5).length : -1 };
    });
    console.log(`  1.5 s after the repair: ${r.burst} tyre(s) shown burst, ${r.flat} wheel(s) flat for the physics, ${r.softBurst} burst in the soft body`);
    expect(r.burst === 0 && r.flat === 0, 'the repaired tyre is burst again');
    expect(r.soft && r.softBurst === 0, 'the new soft body has a burst tyre');
});

check('post', 'a car at walking pace does not drive through a lamp post', async () => {
    const s = await setup(0);
    const ok = await page.evaluate((s) => {
        const g = window.__NH, T = window.__T, v = g.vehicle, cols = g.world.colliders;
        // a lamp post's collider (the same numbers as the street's own) standing in the lane 6 m ahead
        const lamp = cols.list.find((c) => c.breakable && c.type === 1 && c.phys && c.phys.breakSpeed === 7);
        if (!lamp) return false;
        const x = s.x + s.dx * 6, z = s.z + s.dz * 6, y = g.world.groundAt(x, z);
        const post = cols.addCircle(x, z, lamp.r, y, y + (lamp.y1 - lamp.y0), { breakable: true, prop: null, phys: lamp.phys });
        T.colliders.push(post);
        const R = T.rec = { post, gap: 1e9, past: -1e9, now: 0, top: 0, dt: 0, r: lamp.r, breakSpeed: lamp.phys.breakSpeed };
        // walking pace, the throttle held whenever the car is slower than that
        T.drive = (c) => ({ throttle: c.vel.x * s.dx + c.vel.z * s.dz < 2 ? 0.45 : 0, brake: 0, steer: 0, handbrake: 0 });
        T.each = () => {
            const nose = (v.pos.x - x) * s.dx + (v.pos.z - z) * s.dz + v.hl;       // how far the car's nose is past the post's middle
            if (-nose < R.gap) R.gap = -nose;
            if (nose > R.past) R.past = nose;
            R.now = nose;
            if (v.speed > R.top) R.top = v.speed;
            if (g.frameDt > R.dt) R.dt = g.frameDt;
        };
        return true;
    }, s);
    if (!expect(ok, 'no lamp post in the city to copy')) return;
    await waitTime(9);
    const r = await page.evaluate(() => { const R = window.__T.rec, v = window.__NH.vehicle; return { past: R.past, now: R.now, top: R.top, dt: R.dt, alive: R.post.alive, r: R.r, breakSpeed: R.breakSpeed, hl: v.hl }; });
    console.log(`  nine seconds at up to ${(r.top * 3.6).toFixed(1)} km/h against a post of ${r.r} m (it breaks from ${(r.breakSpeed * 0.6 * 3.6).toFixed(0)} km/h): the car's nose got ${r.past.toFixed(2)} m past the middle of the post at the most and is ${r.now.toFixed(2)} m past it at the end (longest frame ${(r.dt * 1000).toFixed(0)} ms)`);
    expect(r.top < r.breakSpeed * 0.6, 'the car was not slow enough for this check');
    expect(r.past > -r.r - 0.3, 'the car never reached the post');
    expect(r.alive, 'the post is gone');
    // (the push comes a frame or two after the touch: at 60 frames a second that is 0.1 m, on a loaded test machine more)
    expect(r.past < Math.min(r.hl, 0.3 + r.top * 4 * r.dt), `the car drove ${r.past.toFixed(2)} m into the post`);
    expect(r.now < 0.3, `the car ends ${r.now.toFixed(2)} m inside the post`);
});

check('tune', 'engine, brakes, tyres, springs and armour bought in the garage reach the car being driven', async () => {
    await setup(0);
    const before = await page.evaluate(() => {
        const g = window.__NH, v = g.vehicle, m = g.activities.markers.find((x) => x.type === 'garage'), p = v._soft.handle.params;
        const was = { power: p.power, torque: p.torque, mass: p.mass, brake: p.brake, grip: p.grip, rideHz: p.rideHz, tune: { ...v.tune } };
        g.money = 90000;
        g.garage.open(m);
        for (const [k, lv] of [['engine', 3], ['brakes', 2], ['tyres', 2], ['suspension', 2], ['armour', 1]]) g.garage.buy('up_' + k, lv);
        return was;
    });
    await waitTime(0.3);
    await page.evaluate(() => { window.__NH.garage.close(); });
    await waitTime(1.5);
    const r = await page.evaluate((before) => {
        const g = window.__NH, v = g.vehicle, S = v.spec, st = v._soft, p = st ? st.handle.params : {};
        const out = { soft: !!st, spec: { power: S.power, torque: S.torque, mass: S.mass, brake: S.brake, grip: S.grip }, body: { power: p.power, torque: p.torque, mass: p.mass, brake: p.brake, grip: p.grip }, rideHz: p.rideHz, armour: v.armour };
        // back to the car as it was, for the checks that follow
        for (const k of Object.keys(v.tune)) v.tune[k] = before.tune[k] || 0;
        v.applyTune(); g.carConfig.tune = { ...v.tune };
        return out;
    }, before);
    console.log(`  bought: ${(before.power / 745.7).toFixed(0)} to ${(r.spec.power / 745.7).toFixed(0)} hp, ${before.mass.toFixed(0)} to ${r.spec.mass.toFixed(0)} kg; the soft body after the garage: ${(r.body.power / 745.7 || 0).toFixed(0)} hp, ${(r.body.mass || 0).toFixed(0)} kg, brake ${(r.body.brake || 0).toFixed(2)} (was ${before.brake.toFixed(2)}), grip ${(r.body.grip || 0).toFixed(2)} (was ${before.grip.toFixed(2)}), springs ${(r.rideHz || 0).toFixed(2)} Hz (was ${before.rideHz.toFixed(2)})`);
    expect(r.spec.power > before.power * 1.2 && r.spec.mass > before.mass * 1.03, 'the garage did not sell the parts');
    expect(r.soft, 'the car is not a soft body after the garage');
    for (const k of ['power', 'torque', 'mass', 'brake', 'grip']) expect(Math.abs(r.body[k] - r.spec[k]) < 1e-6 * r.spec[k], `the soft body's ${k} is ${r.body[k]}, the car's is ${r.spec[k]}`);
    expect(r.rideHz > before.rideHz * 1.2, 'the suspension upgrade did not reach the soft body');
    await waitTime(0.6);       // (the car is built once more, from the numbers put back)
});

check('parts', "a soft car's doors open, its indicators and reversing lamps work, the lamps' clock runs", async () => {
    await setup(0);
    // a door, as the getting-in animation asks for it (setPartOpen in carparts.js)
    const has = await page.evaluate(() => {
        const v = window.__NH.vehicle, p = v.parts && v.parts.doorFL;
        if (!p) return false;
        p.target = 1; p.latched = true; p.scripted = true;
        window.__T.t0 = v.material.userData.uTime.value;
        return true;
    });
    if (!expect(has, "the player's car has no door to open")) return;
    await waitTime(1.2);
    const d = await page.evaluate(() => {
        const v = window.__NH.vehicle, p = v.parts.doorFL, out = { angle: p.angle, max: p.def.max, turned: Math.abs(p.pivot.rotation.x) + Math.abs(p.pivot.rotation.y), clock: v.material.userData.uTime.value - window.__T.t0, soft: !!v._soft };
        p.target = 0;
        return out;
    });
    console.log(`  the driver's door asked open: ${(d.angle * 57.3).toFixed(0)} of ${(d.max * 57.3).toFixed(0)} degrees after 1.2 s; the lamps' clock ran ${d.clock.toFixed(2)} s`);
    expect(d.soft, 'the car is not a soft body');
    expect(Number.isFinite(d.angle) && d.angle > d.max * 0.8 && d.turned > 0.3, 'the door did not open');
    expect(d.clock > 0.8, "the lamps' clock stands still (roof lamps and indicators do not flash)");
    await waitTime(0.8);
    // the indicator: the driver turns in at town speed
    await page.evaluate(() => {
        const T = window.__T, v = window.__NH.vehicle, R = T.rec = { ind: 0, lamp: 0, rev: 0, gear: 9 };
        T.drive = () => ({ throttle: v.speed < 5 ? 0.7 : 0.1, brake: 0, steer: v.speed > 2.5 ? 1 : 0, handbrake: 0 });
        T.each = () => { const u = v.material.userData.uState.value; if (u.w > R.lamp) R.lamp = u.w; };
    });
    await waitTime(3);
    const i = await page.evaluate(() => window.__T.rec);
    console.log(`  turning right at town speed: indicator lamps ${i.lamp === 2 ? 'right' : i.lamp === 1 ? 'left' : 'dark'}`);
    expect(i.lamp === 2, 'the indicator does not come on when the player turns in');
    // reverse: the brake held at a standstill selects it
    await page.evaluate(() => {
        const T = window.__T, v = window.__NH.vehicle, R = T.rec;
        T.drive = () => ({ throttle: 0, brake: 1, steer: 0, handbrake: 0 });
        T.each = () => { const u = v.material.userData.uState.value; if (v.gear < R.gear) R.gear = v.gear; if (v.gear < 0 && u.y > R.rev) R.rev = u.y; };
    });
    await waitFor(() => window.__T.rec.gear < 0);
    await waitTime(0.3);
    const r = await page.evaluate(() => window.__T.rec);
    console.log(`  in reverse (gear ${r.gear}): lamp state ${r.rev} (2 or more is the reversing lamp)`);
    expect(r.rev >= 2, 'the reversing lamps stay dark');
});

check('near', 'a rigid car pushes a soft car that has another soft car beside it', async () => {
    const s = await setup(1, 60);
    // a second soft car alongside, 2.6 m to the left (not touching)
    await page.evaluate((s) => {
        const g = window.__NH, T = window.__T;
        g.soft.host.cap = 2;
        const lx = Math.cos(s.yaw), lz = -Math.sin(s.yaw);
        const b = T.beside = T.spawn('saloon', s.x + lx * 2.6, s.z + lz * 2.6, s.yaw);
        b.controls.handbrake = 1;
        g.soft.timer = 0;
    }, s);
    await waitFor(() => { const b = window.__T.beside; return b._soft && b._soft.handle.ready; });
    await waitTime(0.5);
    // a van on the cheap model (the cap is reached) runs into the back of the player's car at 32 km/h
    await page.evaluate((s) => {
        const g = window.__NH, T = window.__T, v = g.vehicle;
        g.timeScale = 0.2;                            // (slow motion, as in 'kick')
        const van = T.spawn('van', s.x - s.dx * 9, s.z - s.dz * 9, s.yaw);
        van.vel.set(s.dx * 9, 0, s.dz * 9);
        const R = T.rec = { van, max: 0, moved: 0, hit: false, vanSoft: false, x0: v.pos.x, z0: v.pos.z, d: Math.hypot(T.beside.pos.x - v.pos.x, T.beside.pos.z - v.pos.z), reach: T.beside.hl + v.hl + 0.6 };
        T.drive = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0 });
        T.each = () => {
            if (v.collisionCooldown > 0 || van.collisionCooldown > 0) R.hit = true;
            if (van._soft) R.vanSoft = true;
            R.max = Math.max(R.max, v.vel.x * s.dx + v.vel.z * s.dz);
            R.moved = (v.pos.x - R.x0) * s.dx + (v.pos.z - R.z0) * s.dz;
        };
    }, s);
    await waitFor(() => window.__T.rec.hit);
    await waitTime(1.5);
    const r = await page.evaluate(() => { const R = window.__T.rec; return { max: R.max, moved: R.moved, vanSoft: R.vanSoft, d: R.d, reach: R.reach, besideSoft: !!window.__T.beside._soft }; });
    console.log(`  a soft car ${r.d.toFixed(1)} m beside the player's (the old test reached ${r.reach.toFixed(1)} m); a rigid van hits the player's car from behind at 32 km/h: pushed to ${(r.max * 3.6).toFixed(1)} km/h, moved ${r.moved.toFixed(2)} m in 1.5 s`);
    expect(r.besideSoft && !r.vanSoft, 'the set-up is wrong: the car beside must be soft and the van rigid');
    expect(r.d < r.reach, 'the set-up is wrong: the soft car beside is too far away to matter');
    expect(r.max > 1.5 && r.moved > 0.5, "the van's push did not reach the player's car");
});

check('centre', 'on a motorbike the cars round the rider are the soft ones, not those where the rider got on', async () => {
    await setup(0);
    // out of the car and onto one of the dealers' motorbikes, then 150 m or more away with it, to a standing car
    const far = await page.evaluate(() => {
        const g = window.__NH, T = window.__T, own = g.ownCar;
        const bike = g.vehicles.find((v) => v.type === 'bike');
        if (!bike) return null;
        T.home = { v: bike, x: bike.pos.x, y: bike.pos.y, z: bike.pos.z, yaw: bike.yaw };
        g.exitVehicle(true);
        g.player.knock = 0;
        g.enterVehicle(bike, true);
        T.road(0);
        const s = T.roads.find((r) => Math.hypot(r.x - own.pos.x, r.z - own.pos.z) > 150);
        if (!s) return null;
        T.clear(s, 30);
        bike.place(s.x, s.y, s.z, s.yaw);
        const car = T.there = T.spawn('saloon', s.x + s.dx * 9, s.z + s.dz * 9, s.yaw);
        car.controls.handbrake = 1;
        return { d: Math.hypot(s.x - own.pos.x, s.z - own.pos.z), afoot: Math.hypot(g.player.pos.x - own.pos.x, g.player.pos.z - own.pos.z) };
    });
    if (!expect(far, 'no motorbike, or no second road, to ride to')) return;
    await waitTime(1.5);
    const r = await page.evaluate(() => { const g = window.__NH, T = window.__T; return { type: g.vehicle && g.vehicle.type, there: !!T.there._soft, own: !!g.ownCar._soft, soft: g.soft.cars.length }; });
    console.log(`  on a ${r.type} ${far.d.toFixed(0)} m from the car (the player last stood ${far.afoot.toFixed(1)} m from it): the car 9 m from the rider is ${r.there ? 'a soft body' : 'not a soft body'}, the player's car back there is ${r.own ? 'still a soft body' : 'on the cheap model again'}`);
    expect(r.type === 'bike', 'the player is not on the motorbike');
    expect(r.there, 'the car next to the rider was not promoted');
    expect(!r.own, "the player's car, 150 m behind the rider, is still simulated as a soft body");
});

check('scrape', 'rubbing along a wall is reported for the scrape sound', async () => {
    await setup(0);
    // a long plain wall with level, empty ground beside it; the car goes along it at 36 km/h, leaning on it
    const w = await page.evaluate(() => {
        const g = window.__NH, T = window.__T, v = g.vehicle, cols = g.world.colliders;
        const big = cols.list.filter((c) => c.type === 0 && !c.breakable && !c.parked && c.alive && c.y1 - c.y0 > 4 && c.hx > 4 && c.hz > 4)
            .sort((a, b) => Math.hypot(a.x - v.pos.x, a.z - v.pos.z) - Math.hypot(b.x - v.pos.x, b.z - v.pos.z)).slice(0, 200);
        for (const c of big) {
            for (const [nx, nz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
                const face = nx ? c.hx : c.hz, along = nx ? c.hz : c.hx;       // out to the face; half the face's length
                if (along < 14) continue;
                const tx = -nz, tz = nx;                                        // along the wall
                const off = face + v.hw + 0.25;
                let ok = true;
                const y0 = g.world.groundAt(c.x + nx * off, c.z + nz * off);
                for (let t = -12; t <= 12 && ok; t += 2) {
                    const x = c.x + nx * off + tx * t, z = c.z + nz * off + tz * t;
                    if (Math.abs(g.world.groundAt(x, z) - y0) > 0.25 || g.world.waterLevelAt(x, z) > y0 - 0.5) ok = false;
                    for (const o of cols.query(x, z, 3)) if (o !== c && o.alive && Math.hypot(o.x - x, o.z - z) < (o.r || Math.hypot(o.hx, o.hz)) + 2.2) ok = false;
                }
                if (!ok) continue;
                const x = c.x + nx * off - tx * 10, z = c.z + nz * off - tz * 10, yaw = Math.atan2(tx, tz);
                if (g.parked) g.parked.clearAround(c.x + nx * off, c.z + nz * off, 16);
                v.place(x, y0, z, yaw);
                // the sound clears the value every frame after reading it: catch it as it is set
                const R = T.rec = { max: 0, sets: 0, hits: 0 };
                let val = 0;
                Object.defineProperty(v, 'scraping', { configurable: true, get: () => val, set: (q) => { val = q; if (q > 0) { R.sets++; if (q > R.max) R.max = q; } } });
                return { nx, nz, tx, tz };
            }
        }
        return null;
    });
    if (!expect(w, 'no wall with room beside it was found')) return;
    await waitFor(() => { const v = window.__NH.vehicle; return v._soft && v._soft.handle.ready && v.speed < 0.3; });
    await waitTime(0.4);
    await page.evaluate((w) => {
        const g = window.__NH, T = window.__T, v = g.vehicle;
        g.soft.host.kick(v._soft.handle, [w.tx * 10 - w.nx * 1.5, 0, w.tz * 10 - w.nz * 1.5]);
        // steering into the wall: +1 is right, and the wall is on the right if the way out from it is the car's left
        const left = { x: Math.cos(v.yaw), z: -Math.sin(v.yaw) };
        const steer = (w.nx * left.x + w.nz * left.z > 0 ? 1 : -1) * 0.25;
        T.drive = () => ({ throttle: 0.5, brake: 0, steer, handbrake: 0 });
    }, w);
    await waitTime(1.6);
    const r = await page.evaluate(() => { const v = window.__NH.vehicle, R = window.__T.rec; delete v.scraping; return { max: R.max, sets: R.sets, speed: v.speed, damage: v.damage }; });
    console.log(`  along a wall at 36 km/h, leaning on it for 1.6 s: scraping was reported ${r.sets} time(s), ${r.max.toFixed(1)} m/s at the most (the sound is at full level from 10 m/s)`);
    expect(r.sets >= 5 && r.max > 3, 'the car rubbed along a wall and no scrape was reported');
});

check('straight', 'driven straight on a flat road, the car stays level and on its line (the own car and four others)', async () => {
    // a straight, flat stretch of 260 m with nothing across it, nearest to the start
    const road = await page.evaluate(() => {
        const g = window.__NH, plan = g.world.plan, s0 = g.startSpot();
        let best = null;
        for (const e of plan.edges) {
            for (const t of [0.25, 0.5]) {
                const s = g.laneSpot(e, t), dx = Math.sin(s.yaw), dz = Math.cos(s.yaw), d0 = Math.hypot(s.x - s0.x, s.z - s0.z);
                if (best && d0 > best.d) continue;
                let ok = true; const y0 = g.world.groundAt(s.x, s.z);
                for (let d = -20; d <= 260 && ok; d += 10) {
                    const x = s.x + dx * d, z = s.z + dz * d, h = g.world.groundAt(x, z), nr = plan.nearestRoad(x, z, 14);
                    if (!nr || nr.dist > 6 || Math.abs(h - y0) > 0.4 || h < 2.5 || g.world.waterLevelAt(x, z) > h - 1) ok = false;
                    // level across the lane as well (a road that falls across makes any car drift down it a little, as it should)
                    if (Math.abs(g.world.groundAt(x + dz, z - dx) - g.world.groundAt(x - dz, z + dx)) > 0.004) ok = false;      // (0.11 deg: a flat road)
                }
                if (ok) best = { x: s.x, y: y0, z: s.z, yaw: s.yaw, dx, dz, d: d0 };
            }
        }
        if (best) { const T = window.__T; T.clear(best, 270); for (let d = -20; d < 280; d += 6) for (const c of g.world.colliders.query(best.x + best.dx * d, best.z + best.dz * d, 7)) if (c.breakable) c.alive = false; }
        return best;
    });
    if (!expect(road, 'no straight, flat stretch of 260 m found')) return;
    for (const kind of ['own', 'hatch', 'pickup', 'suv', 'van']) {
        await page.evaluate(() => window.__T.clean());
        await softReady();
        await page.evaluate(([kind, s]) => {
            const g = window.__NH, T = window.__T;
            g.soft.host.cap = 2;
            if (kind === 'own') { g.vehicle.place(s.x, s.y, s.z, s.yaw); return; }
            // the player's own car out of the way, behind
            g.vehicle.place(s.x - s.dx * 40, g.world.groundAt(s.x - s.dx * 40, s.z - s.dz * 40), s.z - s.dz * 40, s.yaw);
            g.exitVehicle(true);
            const c = T.spawn(kind, s.x, s.z, s.yaw);
            g.enterVehicle(c, true);
        }, [kind, road]);
        await waitFor((s) => { const v = window.__NH.vehicle; return v._soft && v._soft.handle.ready && Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 2 && v.speed < 0.15; }, road);
        await waitTime(0.5);
        const r = await page.evaluate((s) => new Promise((done) => {
            const g = window.__NH, T = window.__T, V3 = g.vehicle.pos.constructor, left = new V3();
            const R = { n: 0, max: 0, sum: 0, start: null, lat: 0, along: 0 };
            T.drive = (v) => ({ throttle: Math.max(0, Math.min(1, (15 - v.speed) * 0.5)), brake: 0, steer: 0, handbrake: 0 });
            T.each = () => {
                const v = g.vehicle, along = (v.pos.x - s.x) * s.dx + (v.pos.z - s.z) * s.dz, lat = (v.pos.x - s.x) * s.dz - (v.pos.z - s.z) * s.dx;
                if (along < 30) return;
                if (!R.start) R.start = { along, lat, t: g.realTime };
                left.set(1, 0, 0).applyQuaternion(v.group.quaternion);
                const roll = Math.asin(left.y) * 57.2958;
                R.max = Math.max(R.max, Math.abs(roll)); R.sum += roll; R.n++;
                R.lat = lat - R.start.lat; R.along = along - R.start.along;
                if (R.along >= 200 || g.realTime - R.start.t > 40) {
                    T.each = null; T.drive = () => ({ throttle: 0, brake: 1, steer: 0, handbrake: 0 });
                    const h = v._soft && v._soft.handle;
                    done({ kind: v.kind, soft: !!v._soft, max: R.max, mean: R.sum / R.n, drift: R.lat, along: R.along, frames: R.n, bent: h ? h.plastic : 0 });
                }
            };
        }), road);
        console.log(`  ${r.kind}${r.soft ? '' : ' (not a soft body!)'}: over ${r.along.toFixed(0)} m, roll ${r.mean.toFixed(3)} deg on average and ${r.max.toFixed(3)} at most, ${r.drift.toFixed(3)} m to the side, bent ${r.bent.toFixed(1)} J (${r.frames} frames)`);
        expect(r.soft, `${r.kind}: not a soft body`);
        expect(r.along >= 199, `${r.kind}: drove ${r.along.toFixed(0)} m in 40 s`);
        expect(r.max < 0.5, `${r.kind}: rolls ${r.max.toFixed(2)} deg driving straight (want under 0.5)`);
        expect(Math.abs(r.drift) < 0.3, `${r.kind}: ends ${r.drift.toFixed(2)} m to the side over 200 m (want under 0.3)`);
        await waitTime(1.5);
    }
});

// ---------------------------------------------------------------------- run
try {
    page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    // (settings seeded at start-up: fine here because this test never reloads the page)
    await page.addInitScript(() => {
        try { localStorage.setItem('neonharbor.settings.v1', JSON.stringify({ softBody: true, weather: 'clear' })); } catch (e) { /* the game copes */ }
    });
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console error: ' + m.text()); });
    page.on('pageerror', (e) => problems.push('page error: ' + e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push('network request: ' + r.url()); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000 });
    // (round 28: the 480 x 270 window cuts the title screen; a click from the page itself, as web/test/lib/play.mjs does)
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: LONG }); await page.evaluate(() => document.getElementById('btn-play').click());
    await waitFor(() => window.__NH.state === 'playing' && window.__NH.soft);
    await softReady();
    await install();
    const info = await page.evaluate(() => { const g = window.__NH; return { mode: g.soft.host.mode, cap: g.soft.host.cap, kind: g.vehicle.kind, agents: g.traffic ? g.traffic.agents.length : 0 }; });
    console.log(`${path.basename(html)}: the player's ${info.kind} is a soft body, solver on the ${info.mode}, up to ${info.cap} soft bodies, ${info.agents} cars in traffic`);
    if (info.mode !== 'worker') problems.push('the solver is not in the worker');
    for (const c of checks) {
        if (only.length && !only.includes(c.name)) continue;
        console.log(`${c.name}: ${c.what}`);
        failed = [];
        const before = problems.length;
        try { await c.fn(); } catch (e) { failed.push('threw: ' + String(e && e.message || e).split('\n')[0]); }
        if (problems.length > before) failed.push(...problems.splice(before));
        for (const f of failed) problems.push(`${c.name}: ${f}`);
        console.log(failed.length ? `  FAILED: ${failed.join('; ')}` : '  ok');
    }
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.log('PROBLEMS:'); for (const p of problems) console.log('  - ' + p); process.exit(1); }
console.log('soft-body seam ok');
