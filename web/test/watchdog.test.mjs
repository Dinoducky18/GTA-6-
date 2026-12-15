// Round 31: the glitch watchdog (game/watchdog.js) without a browser. A small room of real colliders (world/collision.js)
// and a fake game; each stuck situation is made on purpose and the watchdog must free it, and must NOT act on a player
// who only walks into a wall.
//
//   node web/test/watchdog.test.mjs
import { Colliders } from '../src/world/collision.js';
import { Watchdog, WD, freeSpot, embedDepth, boxedIn } from '../src/game/watchdog.js';

let fails = 0;
const ok = (c, name, detail) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined ? ': ' + detail : ''}`); if (!c) fails++; };

// ---- a room 10 x 10 m with a table (2 x 1 m) and a sofa against the north wall
function room() {
    const C = new Colliders(-50, -50, 50, 50);
    C.addBox(0, 5.1, 5.2, 0.1, 0, 3, { bld: 1 }); C.addBox(0, -5.1, 5.2, 0.1, 0, 3, { bld: 1 });
    C.addBox(5.1, 0, 0.1, 5.2, 0, 3, { bld: 1 }); C.addBox(-5.1, 0, 0.1, 5.2, 0, 3, { bld: 1 });
    const table = C.addBox(0, 0, 1, 0.5, 0, 0.9, { furniture: 'a table' });
    C.addBox(0, 4.3, 1.5, 0.6, 0, 1.0, { furniture: 'a sofa' });
    return { C, table };
}
const flat = () => 0;

console.log('[watchdog] 1. the pieces');
{
    const { C } = room();
    ok(embedDepth(C, 0, 0, 0, 0.35) > 0.5, 'inside the table counts as inside', embedDepth(C, 0, 0, 0, 0.35).toFixed(2));
    ok(embedDepth(C, 2.5, 0, 2.5, 0.35) === 0, 'the middle of the floor is free');
    ok(embedDepth(C, 0, 1.5, 0, 0.35) === 0, 'standing ON the table (feet above it) is not inside');
    const s = freeSpot(C, flat, null, 0, 0, 0, 0.43);
    ok(!!s && embedDepth(C, s.x, 0, s.z, 0.43) === 0, 'free spot next to the table', s && `${s.x.toFixed(2)}, ${s.z.toFixed(2)}, ${s.d.toFixed(1)} m`);
    ok(s && s.d < 1.5, 'and it is the nearest (under 1.5 m)');
    ok(!boxedIn(C, 4.6, 0, 0, 0.35), 'against a wall is not boxed in');
    // a gap of 0.5 m between the sofa and a cupboard: boxed in
    const C2 = new Colliders(-50, -50, 50, 50);
    C2.addBox(0, 0.9, 2, 0.6, 0, 1, { furniture: 'a sofa' }); C2.addBox(0, -0.9, 2, 0.6, 0, 1, { furniture: 'a cupboard' });
    C2.addBox(-2.2, 0, 0.2, 2, 0, 3, { bld: 1 }); C2.addBox(2.2, 0, 0.2, 2, 0, 3, { bld: 1 });
    ok(boxedIn(C2, 0, 0, 0, 0.35), 'between two pieces of furniture and two walls: boxed in');
    const s2 = freeSpot(C2, flat, null, 0, 0, 0, 0.43);
    ok(!!s2, 'a way out is found', s2 && `${s2.d.toFixed(1)} m`);
    // no free spot on a roof or in a pit
    const s3 = freeSpot(C, (x) => (x > 1 ? 4 : 0), null, 0, 0, 0, 0.43);
    ok(!!s3 && s3.x <= 1, 'does not put you up on a roof (4 m higher)', s3 && s3.x.toFixed(2));
    const s4 = freeSpot(C, flat, () => 2, 0, 0, 0, 0.43);
    ok(s4 === null, 'does not put you in deep water');
}

// ---- a fake game around a real Watchdog
function fakeGame(C) {
    const toasts = [];
    const g = {
        state: 'playing', mode: 'foot', realTime: 0, vehicles: [], systems: [], settings: { watchdog: true },
        world: { colliders: C, groundAt: () => 0, waterLevelAt: () => -10, plan: { nearestRoad: (x, z) => ({ x: 20, z: 0, dist: Math.hypot(20 - x, z), edge: null }) } },
        input: { state: { moveX: 0, moveY: 0 } },
        player: { pos: { x: 0, y: 0, z: 0 }, radius: 0.35, still: false, knock: 0, yaw: 0, place(x, y, z) { this.pos.x = x; this.pos.y = y; this.pos.z = z; } },
        ui: { toast: (t) => toasts.push(t), current: 'pause', stack: [] },
        perf: { note() {} },
        playerPos() { return this.player.pos; },
        resume() { this.state = 'playing'; },
    };
    return { g, toasts };
}
const run = (W, secs, dt = 1 / 30) => { for (let t = 0; t < secs; t += dt) W.update(dt); };

console.log('[watchdog] 2. stuck in the table (no key pressed)');
{
    const { C } = room(); const { g, toasts } = fakeGame(C); const W = new Watchdog(g);
    g.player.pos.x = 0.2; g.player.pos.z = 0.1;
    run(W, WD.EMBED_S * 0.5);
    ok(W.counts.embed === 0, 'not at once (a passing overlap is the collision\'s job)');
    run(W, WD.EMBED_S + 0.5);
    ok(W.counts.embed === 1, 'freed within about a second', `${W.counts.embed}`);
    ok(embedDepth(C, g.player.pos.x, 0, g.player.pos.z, 0.35) === 0, 'now on free floor', `${g.player.pos.x.toFixed(2)}, ${g.player.pos.z.toFixed(2)}`);
    ok(/table/.test(toasts.join()), 'the message names the table', toasts[0]);
    ok(W.log.length === 1 && W.log[0].kind === 'embed', 'and it is in the log');
}

console.log('[watchdog] 2b. seated on the sofa (inside its box by design): left alone; getting up broken: stood up');
{
    const { C } = room(); const { g, toasts } = fakeGame(C); const W = new Watchdog(g);
    g.player.pos.z = 4.3; g.player.sitting = { recline: 0.2 };
    run(W, 10);
    ok(W.log.length === 0, 'seated for 10 s: nothing done');
    let stood = 0; g.interiors = { interact: { seat: {}, stand() { stood++; } } };
    g.input.state.moveY = 1; run(W, WD.SIT_S + 0.6); g.input.state.moveY = 0;
    ok(stood === 1 && !g.player.sitting, 'a step held, still seated: stood up', `${stood} ${JSON.stringify(g.player.sitting)}`);
    run(W, WD.EMBED_S + 0.6);
    ok(embedDepth(C, g.player.pos.x, 0, g.player.pos.z, 0.35) === 0, 'and then moved clear of the sofa', toasts.join(' | '));
}

console.log('[watchdog] 3. boxed in between furniture, trying to walk');
{
    const C = new Colliders(-50, -50, 50, 50);
    C.addBox(0, 0.9, 2, 0.55, 0, 1, { furniture: 'a sofa' }); C.addBox(0, -0.9, 2, 0.55, 0, 1, { furniture: 'a cupboard' });
    C.addBox(-1.0, 0, 0.2, 2, 0, 3, { bld: 1 }); C.addBox(1.0, 0, 0.2, 2, 0, 3, { bld: 1 });
    ok(boxedIn(C, 0, 0, 0, 0.35), 'a pocket 1.6 x 0.7 m: boxed in');
    const { g } = fakeGame(C); const W = new Watchdog(g);
    g.input.state.moveY = 1;
    run(W, WD.TRAP_S + 0.6);
    ok(W.counts.trapped + W.counts.embed >= 1, 'freed', JSON.stringify(W.counts));
    ok(!boxedIn(C, g.player.pos.x, 0, g.player.pos.z, 0.35), 'no longer boxed in');
}

console.log('[watchdog] 4. walking into a wall is NOT stuck');
{
    const { C } = room(); const { g } = fakeGame(C); const W = new Watchdog(g);
    g.player.pos.x = 4.7; g.input.state.moveX = 1;
    run(W, 10);
    ok(W.log.length === 0, 'nothing done in 10 s', JSON.stringify(W.counts));
}

console.log('[watchdog] 5. held in place with nothing busy; under the map; a lost screen');
{
    const { C } = room(); const { g } = fakeGame(C); const W = new Watchdog(g);
    g.player.pos.x = 2.5; g.player.still = true;
    run(W, WD.STILL_S + 1);
    ok(g.player.still === false && W.counts.still === 1, 'the "hands busy" flag let go');
    g.player.pos.y = -60;
    run(W, 0.5);
    ok(g.player.pos.y === 0 && W.counts.under === 1, 'back on the ground from under the map');
    g.state = 'paused'; g.ui.current = null;
    for (let t = 0; t < WD.MENU_S + 0.5; t += 1 / 30) W.menuFrame(1 / 30);
    ok(g.state === 'playing' && W.counts.menu === 1, 'paused with no pause screen: back to play');
    g.state = 'modal'; g.modal = null;
    for (let t = 0; t < WD.MENU_S + 0.5; t += 1 / 30) W.menuFrame(1 / 30);
    ok(g.state === 'playing' && W.counts.menu === 2, 'a window state with no window: back to play');
    g.state = 'paused'; g.ui.current = 'pause';
    for (let t = 0; t < 20; t += 1 / 30) W.menuFrame(1 / 30);
    ok(g.state === 'paused', 'a real pause screen is left alone');
}

console.log('[watchdog] 6. the door animation stuck on one step');
{
    const { C } = room(); const { g } = fakeGame(C); const W = new Watchdog(g);
    const steps = [{ dur: 0 }, { dur: 0 }, { dur: 0 }];
    const r = { i: 0, steps, over: false, pos: { x: 0, z: 0 }, next() { this.i++; if (this.i >= steps.length) this.finish(); }, finish(c) { this.over = true; this.cancelled = c; } };
    g.people = { seq: { player: r, get active() { return !!this.player; } } };
    g.player.pos.x = 2.5;
    run(W, WD.SEQ_STEP_S + 0.5);
    ok(r.i === 1, 'the stuck step is skipped', r.i);
    run(W, WD.SEQ_ALL_S);
    ok(r.over, 'still stuck: called off, the player is free', `${r.over} ${r.cancelled}`);
}

console.log('[watchdog] 7. a car on its roof; the player\'s car wedged');
{
    const { C } = room(); const { g } = fakeGame(C); const W = new Watchdog(g);
    g.player.pos.x = 2.5;
    const car = { type: 'car', pos: { x: 10, y: 0.5, z: 10 }, quat: { x: 1, y: 0, z: 0, w: 0 }, speed: 0, yaw: 0.3, hw: 0.9, hl: 2.2, vel: { set() {} }, angVel: { set() {} },
        controls: {}, forwardSpeed: () => 0, place(x, y, z, yaw) { this.pos = { x, y, z }; this.quat = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }; this.placed = yaw; } };
    g.vehicles.push(car);
    run(W, WD.FLIP_S + 0.5);
    ok(car.placed === 0.3 && W.counts.flipped === 1, 'put back on its wheels, its heading kept');
    // wedged: the player drives it, throttle then reverse, it does not move
    g.mode = 'drive'; g.vehicle = car; car.gear = 1; car.controls.throttle = 1;
    run(W, 2); car.controls.throttle = 0; car.controls.brake = 1; car.gear = -1; run(W, 2.5);
    ok(W.counts.wedged === 1, 'wedged (both ways tried): lifted out', JSON.stringify(W.counts));
    car.controls.brake = 0; car.gear = 1; car.controls.throttle = 1; run(W, 20); car.controls.throttle = 0;
    ok(W.counts.wedged === 1, 'pushing into a wall in one gear for 20 s: left alone');
    car.controls.brake = 1; car.gear = 1; run(W, 20); car.controls.brake = 0;
    ok(W.counts.wedged === 1, 'the brake held at a standstill for 20 s: left alone');
}

console.log('[watchdog] 8. traffic cars in each other');
{
    const { C } = room(); const { g } = fakeGame(C); const W = new Watchdog(g);
    g.player.pos.x = 2.5;
    let backed = 0;
    const a = { x: 30, z: 0, v: 0, stuck: 9 }, b = { x: 30.8, z: 0.3, v: 0 };
    g.traffic = { agents: [a, b], backUp: () => { backed++; } };
    run(W, WD.TRAFFIC_S + 1.2);
    ok(backed === 1, 'one backs away', backed);
    run(W, WD.TRAFFIC_S * 3 + 1);
    ok(a.leave === true, 'still in each other after 3 tries: taken away');
}

console.log('[watchdog] 9. a mission with no way forward; off; the button');
{
    const { C } = room(); const { g } = fakeGame(C); const W = new Watchdog(g);
    g.player.pos.x = 2.5;
    let failed = '';
    g.missions = { current: { o: { def: { type: 'goto', at: { near: 'nowhere' } }, p: null, t: 0 } }, fail: (why) => { failed = why; g.missions.current.failed = true; } };
    run(W, WD.MISSION_S * 0.5);
    ok(!failed, 'not at once (missions.js keeps trying to find the place)');
    run(W, WD.MISSION_S * 0.5 + 1);
    ok(/could not be found/.test(failed), 'its place never found: ended, with Retry and Quit', failed);
    const W2 = new Watchdog(g); W2.enabled = false; g.player.pos.x = 0.1; run(W2, 5);
    ok(W2.log.length === 0, 'switched off: does nothing');
    W2.unstuck();
    ok(embedDepth(C, g.player.pos.x, 0, g.player.pos.z, 0.35) === 0 && W2.counts.manual === 1, '"Get unstuck" frees at once, even when off');
}

console.log(fails ? `[watchdog] FAILED: ${fails}` : '[watchdog] all checks passed');
process.exit(fails ? 1 : 0);
