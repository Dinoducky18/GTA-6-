// Round 31 (sbs-r31-optimize): the glitch watchdog in the real game (game/watchdog.js). Each stuck situation is made on
// purpose, then the test waits for the watchdog to free the player (or the car) and checks how:
//   1 stuck on a sofa                    seated, getting up made not to work, W held
//   2 boxed in, trying to walk           four pieces of furniture round the player, W held
//   3 the car on its roof                the player's car turned over beside him
//   4 under the map                      the player dropped 80 m under the ground; the car 25 m under the road
//   5 the door animation stuck           a step of getting into the car that never ends
//   6 a screen state with no screen      paused with the pause screen gone
//   7 a shop's action stuck             an action at a shop whose step never ends (it holds the player still)
//   8 "Get unstuck" in the pause menu    the button, with the player in a table
//   9 the cost                           the watchdog's part of the frame (core/perf.js), ms
// (traffic cars in each other and a mission whose car is lost: web/test/watchdog.test.mjs, with no browser)
//
//   NH_HTML=<file> timeout 900 node web/test/r31watchdog.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
let fails = 0;
const ok = (c, name, detail) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined ? ': ' + detail : ''}`); if (!c) fails++; };
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(SEED, seedFor('low', { resScale: 0.4 }));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000, polling: 500 });
    await page.evaluate(() => window.__NH.startGame(false));
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await page.waitForTimeout(3000);
    const has = await page.evaluate(() => !!window.__NH.watchdog);
    ok(has, 'the watchdog is on in this build');
    if (!has) throw new Error('no watchdog');
    // on foot, somewhere open
    await page.evaluate(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } });
    await page.waitForTimeout(800);
    const count = (k) => page.evaluate((kk) => window.__NH.watchdog.counts[kk], k);
    const waitCount = async (k, n, ms) => { try { await page.waitForFunction(([kk, nn]) => window.__NH.watchdog.counts[kk] >= nn, [k, n], { timeout: ms, polling: 200 }); return true; } catch (e) { return false; } };
    // an open spot: the watchdog's own search, from where the player stands
    const inside = () => page.evaluate(() => { const g = window.__NH, p = g.player.pos; return window.__NH_wd.embedDepth(g.world.colliders, p.x, p.y, p.z, 0.35); });
    await page.evaluate(() => { window.__NH_wd = window.__NH.watchdog.constructor.lib; });

    console.log('[r31watchdog] 1. stuck on a sofa: seated, and getting up does not work');
    // (a seated player is inside the sofa's box by design: the watchdog must leave him there while he sits; when getting up
    // is broken, here on purpose, a step held for 2.5 s stands him up, and he is moved clear of the sofa)
    await page.evaluate(() => {
        const g = window.__NH, p = g.player.pos, C = g.world.colliders, IA = g.interiors.interact;
        g.__t1 = C.addBox(p.x, p.z, 1.0, 0.45, p.y, p.y + 0.9, { furniture: 'a test sofa' });
        IA.sit({ t: 'sofa', x: p.x, y: p.y, z: p.z, rot: 0 });
        g.__stand = IA.stand; IA.stand = () => {};      // getting up broken
    });
    await page.waitForTimeout(4000);
    ok(await page.evaluate(() => !!window.__NH.player.sitting) && (await count('embed')) === 0, 'seated for 4 s: left alone', `${await count('embed')} moves`);
    await page.keyboard.down('KeyW');
    const t1 = Date.now();
    ok(await waitCount('still', 1, 90000), 'W held, still seated: stood up', `${((Date.now() - t1) / 1000).toFixed(1)} s (real time)`);
    await page.keyboard.up('KeyW');
    await page.waitForFunction(() => window.__NH.watchdog.counts.embed + window.__NH.watchdog.counts.trapped >= 1 || window.__NH_wd.embedDepth(window.__NH.world.colliders, window.__NH.player.pos.x, window.__NH.player.pos.y, window.__NH.player.pos.z, 0.35) < 0.05, null, { timeout: 60000, polling: 300 }).catch(() => {});
    ok((await inside()) < 0.05, 'and clear of the sofa', (await inside()).toFixed(2));
    console.log(`  (log: ${JSON.stringify(await page.evaluate(() => window.__NH.watchdog.log.slice(-2).map((e) => `${e.text} at ${e.x}, ${e.z}`)))})`);
    await page.evaluate(() => { const g = window.__NH; g.interiors.interact.stand = g.__stand; g.world.colliders.remove(g.__t1); });

    console.log('[r31watchdog] 2. boxed in between furniture, W held');
    await page.evaluate(() => {
        const g = window.__NH, p = g.player.pos, C = g.world.colliders, y0 = p.y, y1 = p.y + 1.2;
        g.__box = [C.addBox(p.x, p.z + 0.9, 1.2, 0.5, y0, y1, { furniture: 'a sofa' }), C.addBox(p.x, p.z - 0.9, 1.2, 0.5, y0, y1, { furniture: 'a cupboard' }),
            C.addBox(p.x + 1.0, p.z, 0.2, 1.4, y0, y1, { furniture: 'a bookcase' }), C.addBox(p.x - 1.0, p.z, 0.2, 1.4, y0, y1, { furniture: 'a desk' })];
    });
    await page.keyboard.down('KeyW');
    ok(await waitCount('trapped', 1, 60000) || (await count('embed')) >= 2, 'freed from the pocket', JSON.stringify(await page.evaluate(() => window.__NH.watchdog.counts)));
    await page.keyboard.up('KeyW');
    await page.evaluate(() => { const g = window.__NH; for (const c of g.__box) g.world.colliders.remove(c); });

    console.log('[r31watchdog] 3. the car on its roof');
    const r3 = await page.evaluate(() => {
        const g = window.__NH, car = g.ownCar || g.vehicles.find((v) => v.type === 'car');
        if (!car) return null;
        const p = g.player.pos;
        car.place(p.x + 6, g.world.groundAt(p.x + 6, p.z, p.y + 2), p.z, 0.4);
        car.quat.set(1, 0, 0, 0).multiply(new car.quat.constructor().setFromAxisAngle({ x: 0, y: 1, z: 0 }, 0.4));
        car.pos.y += 1.2; car.vel.set(0, 0, 0); car.angVel.set(0, 0, 0);
        g.__car = car;
        return { up: 1 - 2 * (car.quat.x ** 2 + car.quat.z ** 2) };
    });
    ok(r3 && r3.up < 0, 'the car is on its roof', r3 && r3.up.toFixed(2));
    ok(await waitCount('flipped', 1, 90000), 'put back on its wheels');
    const up3 = await page.evaluate(() => { const q = window.__NH.__car.quat; return 1 - 2 * (q.x * q.x + q.z * q.z); });
    ok(up3 > 0.9, 'upright now', up3.toFixed(2));

    console.log('[r31watchdog] 4. under the map: on foot, then the car');
    await page.evaluate(() => { const g = window.__NH; g.player.pos.y -= 80; g.player.vel.set(0, 0, 0); });
    await page.waitForTimeout(2000);
    const y4 = await page.evaluate(() => { const g = window.__NH, p = g.player.pos; return p.y - g.world.groundAt(p.x, p.z, p.y + 0.5); });
    ok(Math.abs(y4) < 2.5, 'on foot: back at the ground\'s height (the player\'s own rule or the watchdog)', `${y4.toFixed(2)} m, watchdog ${await count('under')}`);
    const u0 = await count('under');
    const r4 = await page.evaluate(() => {
        const g = window.__NH, car = g.__car;
        g.enterVehicle(car, true);
        car.pos.y -= 25; car.vel.set(0, 0, 0);
        return car.pos.y - g.world.groundAt(car.pos.x, car.pos.z, 1e4);
    });
    ok(r4 < -10, 'the car is put 25 m under the road', r4.toFixed(1));
    await page.waitForFunction(() => { const g = window.__NH, p = g.vehicle.pos; return p.y > g.world.groundAt(p.x, p.z, 1e4) - 1.5; }, null, { timeout: 60000, polling: 300 }).catch(() => {});
    console.log(`  (fixed by: ${(await count('under')) > u0 ? 'the watchdog' : 'the car\'s own rule (car.js bodyGround), before the watchdog had to'})`);
    const y4b = await page.evaluate(() => { const g = window.__NH, p = g.vehicle.pos; return p.y - g.world.groundAt(p.x, p.z, p.y + 0.5); });
    ok(y4b > -1 && y4b < 3, 'at the road\'s height', y4b.toFixed(2));
    await page.evaluate(() => { const g = window.__NH; g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); });

    console.log('[r31watchdog] 5. getting into the car, stuck on one step');
    const r5 = await page.evaluate(() => {
        const g = window.__NH, car = g.__car, seq = g.people && g.people.seq;
        if (!seq || !car) return 'no sequence';
        const p = g.player.pos;
        car.place(p.x + 3, g.world.groundAt(p.x + 3, p.z, p.y + 2), p.z, 0);
        if (!seq.enter(car, false, false) && !seq.player) return 'did not start';
        const r = seq.player;
        if (!r) return 'no runner';
        r.steps[r.i] = { tick() { return false; } };      // a step that never ends
        return 'started';
    });
    ok(r5 === 'started', 'the sequence started and its step made endless', r5);
    if (r5 === 'started') {
        ok(await waitCount('seq', 1, 90000), 'the step was skipped (or the sequence called off)');
        await page.waitForFunction(() => !window.__NH.people.seq.player, null, { timeout: 90000, polling: 300 }).catch(() => {});
        const free5 = await page.evaluate(() => ({ busy: !!window.__NH.people.seq.player, mode: window.__NH.mode }));
        ok(!free5.busy, 'the player is free again', JSON.stringify(free5));
    }
    await page.evaluate(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } });

    console.log('[r31watchdog] 6. paused, with the pause screen gone');
    await page.evaluate(() => { const g = window.__NH; g.state = 'paused'; g.ui.hideAll(); g.ui.stack.length = 0; });
    ok(await waitCount('menu', 1, 30000), 'back in play', await page.evaluate(() => window.__NH.state));

    console.log('[r31watchdog] 7. a shop action that never ends holds the player');
    const s7 = await count('still');
    const r7 = await page.evaluate(() => { const S = window.__NH.shopping; if (!S) return 'no shopping'; S.run('test', [{ d: 0.1, wait: () => false }]); return 'started'; });
    ok(r7 === 'started', 'the endless action started', r7);
    if (r7 === 'started') {
        await page.waitForTimeout(1500);
        ok(await page.evaluate(() => !!window.__NH.player.still), 'the player is held still by it');
        ok(await waitCount('still', s7 + 1, 150000), 'the action called off');
        ok(await page.evaluate(() => !window.__NH.player.still && !window.__NH.shopping.act), 'the player can move again');
    }

    console.log('[r31watchdog] 8. "Get unstuck" in the pause menu');
    await page.evaluate(() => { const g = window.__NH, p = g.player.pos; g.__t8 = g.world.colliders.addBox(p.x, p.z, 1, 0.5, p.y, p.y + 0.9, { furniture: 'a table' }); g.watchdog.enabled = false; g.settings.watchdog = false; g.pause(); });
    await page.waitForTimeout(500);
    const btn = await page.evaluate(() => !!document.querySelector('#pausemenu button[data-act="unstuck"]'));
    ok(btn, 'the button is in the pause menu');
    const m0 = await count('manual');
    await page.evaluate(() => document.querySelector('#pausemenu button[data-act="unstuck"]').click());
    await page.waitForTimeout(800);
    const r8 = await page.evaluate(() => ({ state: window.__NH.state, manual: window.__NH.watchdog.counts.manual, text: (window.__NH.watchdog.log.slice(-1)[0] || {}).text }));
    ok(r8.state === 'playing' && r8.manual > m0, 'pressed (with the automatic watchdog switched off): back in play and moved', JSON.stringify(r8));
    ok((await inside()) < 0.05, 'clear of the table');
    await page.evaluate(() => { const g = window.__NH; g.world.colliders.remove(g.__t8); g.settings.watchdog = true; });
    const toggle = await page.evaluate(() => [...document.querySelectorAll('#settings *')].some((e) => /Glitch watchdog/.test(e.textContent || '')));
    ok(toggle, 'Settings has the "Glitch watchdog" switch');

    console.log('[r31watchdog] 9. what the watchdogs cost (all of them, on their scheduler)');
    const cost = await page.evaluate(() => { const P = window.__NH.perf, i = P.index.get('watchdogs'); const S = window.__NH.watchSet.summary(); return { meanMs: i === undefined ? null : P.sum[i] / Math.max(1, P.frames), maxMs: i === undefined ? null : P.max[i], dogs: S.dogs, idleRuns: S.idleRuns, errors: S.each.filter((e) => e.error).map((e) => e.id + ': ' + e.error), top: S.each.slice().sort((a, b) => b.maxMs - a.maxMs).slice(0, 4).map((e) => `${e.id} worst ${e.maxMs.toFixed(2)} mean ${e.meanMs.toFixed(3)} (${e.runs} runs)`) }; });
    console.log(`  (the dogs' slowest looks: ${cost.top.join('; ')})`);
    ok(cost.meanMs !== null && cost.meanMs < 0.3, 'under 0.3 ms a frame on average', `${cost.meanMs && cost.meanMs.toFixed(3)} ms mean, ${cost.maxMs && cost.maxMs.toFixed(2)} ms worst, ${cost.dogs} dogs, ${cost.idleRuns} runs in idle time`);
    ok(!cost.errors.length, 'no dog threw', cost.errors.join('; '));
    console.log(`[r31watchdog] log: ${JSON.stringify(await page.evaluate(() => window.__NH.watchdog.log.map((e) => e.text)))}`);
    ok(!errors.length, 'no page errors', errors.slice(0, 3).join(' | '));
} catch (e) { console.error('[r31watchdog] stopped:', e.message); fails++; }
await browser.close();
console.log(fails ? `[r31watchdog] FAILED: ${fails}` : '[r31watchdog] all checks passed');
process.exit(fails ? 1 : 0);
