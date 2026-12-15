// Round 30: the drive-in garage, played: drive up to a tuning garage, the door rolls up, drive in onto
// the bay, the door comes down; the engine designer builds "10-rotor engine with 2 superchargers and 4
// turbos"; the team tunes it; the lift goes up for the suspension; the dyno runs; the parts are bought;
// reverse out of the door. Pictures for the report go to web/test/shots/r30garage/.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/garage.mjs
//   (NH_SHOTS=0: no pictures, only the checks; NH_TAG=mini: picture names get a suffix)
//
// Checks: the door opens as the car comes near; the car gets in (state 'workshop'); the screen opens;
// the design is what was asked; the team's tune finishes; the car on the bay goes up on the lift; the
// dyno draws a curve; the purchase changes the car's numbers and the money; driving out puts the car
// back on the road in play; no page errors, no network requests. Exit code 1 on a failure.

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startGame } from './lib/play.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots', 'r30garage');
fs.mkdirSync(shots, { recursive: true });
const TAG = process.env.NH_TAG ? '-' + process.env.NH_TAG : '';
const SHOTS = process.env.NH_SHOTS !== '0';
const { browser, page, problems, wait } = await startGame({ shots, quality: process.env.NH_QUALITY || 'low', width: 1280, height: 720, resScale: 0.75 });
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(shots, `${name}${TAG}.png`), timeout: 180000 }); };
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const until = async (fn, arg, ms = 120000) => { try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); return true; } catch (e) { return false; } };

try {
    // a car, put on the road in front of the first tuning garage, facing its door
    const site = await page.evaluate(() => {
        const g = window.__NH, W = g.workshop;
        const s = W.sites.find((x) => x.kind === 'tune') || W.sites[0];
        g.money = 1000000;      // (round 31: the workshop in 2026 dollars)
        const yaw = Math.atan2(s.ox, s.oz);
        const x = s.dx - s.ox * 13, z = s.dz - s.oz * 13;
        if (g.mode === 'drive') g.exitVehicle(true);
        const car = g.spawnCar('muscle', x, z, yaw, { owned: true, paint: 0xc8102e, finish: 'metallic' });
        g.enterVehicle(car, true);
        g.ownCar = car; g.carConfig = { kind: 'muscle', paint: 0xc8102e, finish: 'metallic', rim: 'five', rimColor: 0xc8ccd0, tint: 0.35, tune: {} };
        g.hour = 11;
        return { name: s.name, n: W.sites.length, x: s.dx, z: s.dz };
    });
    console.log(`${site.n} garages; driving to ${site.name}`);
    check(site.n >= 3, `garage fronts at the tuning garages and body shops (${site.n})`);
    await wait(30);
    const opened = await until(() => window.__NH.workshop.sites.some((s) => s.door > 0.95), null, 60000);
    check(opened, 'the roller door rolls up as the car comes near');
    // a view of the door from behind the car
    await page.evaluate(() => { const g = window.__NH, c = g.vehicle; g.rig.yaw = Math.atan2(c.forward(new c.pos.constructor()).x, c.forward(new c.pos.constructor()).z) + Math.PI; });
    await wait(10);
    await shot('01-garage-door-open');
    // drive in: at a walking pace towards the door (the car's own physics; a test at 2 frames a second
    // cannot feather the throttle, so the speed is held at 3 m/s)
    await page.evaluate(() => { const g = window.__NH; window.__crawl = setInterval(() => { const c = g.vehicle; if (g.state !== 'playing' || !c) { clearInterval(window.__crawl); return; } const f = c.forward(new c.pos.constructor()); c.vel.x = f.x * 3; c.vel.z = f.z * 3; }, 30); });
    const inside = await until(() => window.__NH.state === 'workshop', null, 60000);
    await page.keyboard.down('KeyW');
    check(inside, 'driving through the door takes the car inside (state "workshop")');
    await wait(8);
    await shot('02-rolling-in');
    const onBay = await until(() => window.__NH.workshop.state && window.__NH.workshop.state.phase === 'bay', null, 60000);
    await page.keyboard.up('KeyW');
    check(onBay, 'the car rolls onto the bay');
    const screen = await until(() => window.__NH.ui.current === 'workshop', null, 20000);
    check(screen, 'the garage screen opens');
    await wait(40);
    await shot('03-on-the-bay-door-down');
    // the engine designer: the owner's example
    await page.fill('#wsprompt', '10-rotor engine with 2 superchargers and 4 turbos');
    await page.click('[data-w="design"]');
    await wait(5);
    const d = await page.evaluate(() => { const W = window.__NH.workshop, d = W.designD, r = W.designRes; return { layout: d.layout, cyl: d.cyl, turbos: d.turbos, blowers: d.blowers, hp: r.hp, nm: r.nm, kg: r.mass, rel: r.reliability, name: r.name, fitted: !!W.draft.engine, carHp: Math.round(W.state.car.spec.power / 745.7), notes: [...W.designNotes, ...r.tradeoffs] }; });
    console.log(`      ${d.name}: ${d.hp} hp, ${d.nm} Nm, ${d.kg} kg, reliability ${d.rel}; fitted, the car now ${d.carHp} hp`);
    for (const n of d.notes) console.log(`        - ${n}`);
    check(d.layout === 'rotary' && d.cyl === 10 && d.turbos === 4 && d.blowers === 2 && d.fitted && d.carHp === d.hp, 'the designer builds the 10-rotor with 2 superchargers and 4 turbos and fits it');
    await page.evaluate(() => { window.__NH.workshop.view = 'stand'; });
    await wait(50);
    await shot('04-engine-designer-on-the-stand');
    await page.evaluate(() => { window.__NH.workshop.view = 'bay'; });
    await wait(50);
    await shot('05-engine-in-the-bay-bonnet-up');
    // the auto-tune, with the team of three, for acceleration
    await page.click('[data-w="tab"][data-v="tune"]');
    await page.click('[data-w="goal"][data-v="accel"]');
    await page.click('[data-w="team"][data-v="3"]');
    await page.click('[data-w="tune"]');
    await wait(30);
    await shot('06-team-tuning');
    const tuned = await until(() => { const W = window.__NH.workshop; return W.tuner && W.tuner.done; }, null, 240000);
    const tr = await page.evaluate(() => { const T = window.__NH.workshop.tuner; return T ? { b: T.before, a: T.after, i: T.i } : null; });
    check(tuned && tr && tr.a.z100 <= tr.b.z100 + 0.01, `the team's tune finishes (${tr ? `${tr.i} tries: 0-100 ${tr.b.z100} -> ${tr.a.z100} s, ${tr.b.hp} -> ${tr.a.hp} hp, reliability ${tr.b.reliability} -> ${tr.a.reliability}` : 'none'})`);
    await wait(10);
    await shot('07-tuned-before-after');
    // suspension: the car goes up on the lift
    await page.click('[data-w="tab"][data-v="chassis"]');
    const lifted = await until(() => window.__NH.workshop.state.liftH > 1.6, null, 60000);
    check(lifted, 'the lift takes the car up for the suspension');
    await page.evaluate(() => { const W = window.__NH.workshop; W.draft.ride = -3; W.draft.camber = -2.2; W.draft.springs = 'coil'; W.applyDraft(); W.render(); });
    await wait(20);
    await shot('08-on-the-lift-suspension');
    await page.click('[data-w="tab"][data-v="aero"]');
    await page.click('[data-w="aero"][data-v="splitter"]');
    await page.click('[data-w="part"][data-k="wing"][data-v="gt"]');
    await page.click('[data-w="tab"][data-v="drive"]');
    await page.click('[data-w="part"][data-k="trans"][data-v="dct7"]');
    await page.click('[data-w="part"][data-k="drive"][data-v="A"]');
    await wait(20);
    await shot('09-gearbox-and-drive');
    // the dyno
    await page.click('[data-w="tab"][data-v="dyno"]');
    await until(() => window.__NH.workshop.state.liftH < 0.02, null, 60000);
    await page.click('[data-w="dyno"]');
    await wait(60);
    await shot('10-dyno-running');
    const dyno = await until(() => { const D = window.__NH.workshop.state.dyno; return D && D.done; }, null, 120000);
    const dn = await page.evaluate(() => { const D = window.__NH.workshop.state.dyno; return D ? { pts: D.pts.length, whp: Math.round(D.peakW / 745.7) } : null; });
    check(dyno && dn.pts > 20 && dn.whp > 300, `the dyno draws the curve (${dn ? `${dn.pts} points, ${dn.whp} hp at the wheels` : 'none'})`);
    await wait(10);
    await shot('11-dyno-chart');
    // buy
    const before = await page.evaluate(() => ({ money: window.__NH.money, bill: window.__NH.workshop.bill().total }));
    await until(() => window.__NH.workshop.state.phase === 'bay', null, 20000);
    await page.click('#wsbuy');
    await wait(5);
    const after = await page.evaluate(() => { const g = window.__NH; return { money: g.money, build: !!(g.carConfig && g.carConfig.build && g.carConfig.build.engine), hp: Math.round(g.vehicle.spec.power / 745.7) }; });
    check(after.build && Math.abs(before.money - after.money - before.bill) < 1, `bought for $${before.bill}: the car's build is saved (${after.hp} hp)`);
    // out: reverse through the door
    await page.click('[data-w="out"]');
    await wait(10);
    await page.keyboard.down('KeyS');
    const outside = await until(() => window.__NH.state === 'playing', null, 90000);
    await page.keyboard.up('KeyS');
    check(outside, 'reversing out of the door puts the car back on the street, in play');
    await wait(30);
    const st = await page.evaluate(() => { const g = window.__NH, v = g.vehicle; return { hp: Math.round(v.spec.power / 745.7), engine: v.engine, cyl: v.engineCyl, y: v.pos.y, ground: g.world.groundAt(v.pos.x, v.pos.z) }; });
    check(st.hp === after.hp && st.engine === 'rotary' && Math.abs(st.y - st.ground) < 3, `outside the car keeps its engine (${st.hp} hp, sounds as a ${st.cyl / 2}-rotor)`);
    await shot('12-back-on-the-street');
    // nothing to customise outside: the body shop's and the tuning garage's rings open only the door
    const outsideOpen = await page.evaluate(() => { const g = window.__NH; return !!(g.bodyshop.shops.every((s) => s.workshop) && g.activities.markers.filter((m) => m.type === 'garage').every((m) => m.workshop)); });
    check(outsideOpen, 'every kerb ring of a body shop or tuning garage leads to a garage door (no customising outside)');
} catch (e) {
    console.log('FAIL  ' + (e.stack || e.message));
    fails++;
}
for (const p of problems) { console.log('FAIL  ' + p.slice(0, 400)); fails++; }
await browser.close();
console.log(fails ? `${fails} check(s) failed` : 'garage: all checks passed');
process.exit(fails ? 1 : 0);
