// Round 31: the watchdogs' scheduler (core/watch.js) and the dogs of game/dogs.js, without a browser. For each dog, its
// fault is made on purpose in a fake game and the dog must catch it (and fix it where it has a fix); and each dog must
// leave the healthy case alone. (The dogs of game/watchdog.js: web/test/watchdog.test.mjs.)
//
//   node --import ./web/test/lib/three-node.mjs web/test/watchdogs.test.mjs
import * as THREE from 'three';
import { Colliders } from '../src/world/collision.js';
import { Watchdog } from '../src/game/watchdog.js';
import { makeDogs, DOG } from '../src/game/dogs.js';
import { WatchSet, WATCH } from '../src/core/watch.js';

let fails = 0;
const ok = (c, name, detail) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined ? ': ' + detail : ''}`); if (!c) fails++; };

function fakeGame() {
    const C = new Colliders(-200, -200, 200, 200);
    const g = {
        state: 'playing', mode: 'foot', money: 500, vehicles: [], systems: [], settings: { watchdog: true },
        world: { colliders: C, groundAt: () => 0, waterLevelAt: () => -10, plan: { nearestRoad: (x, z) => ({ x: 20, z: 0, dist: Math.hypot(20 - x, z), edge: null }) } },
        input: { state: { moveX: 0, moveY: 0 }, keys: new Set(), physDown: new Set(), lastDevice: 'keyboard' },
        player: { pos: new THREE.Vector3(5, 0, 5), vel: new THREE.Vector3(), radius: 0.35, still: false, knock: 0, yaw: 0, place(x, y, z) { this.pos.set(x, y, z); } },
        ui: { toast() {}, current: null, stack: [] }, perf: { note() {}, hitches: [] },
        playerPos() { return this.player.pos; }, resume() { this.state = 'playing'; },
    };
    return g;
}
function car(x, z) {
    const v = { type: 'car', name: 'test car', pos: new THREE.Vector3(x, 0.5, z), vel: new THREE.Vector3(), angVel: new THREE.Vector3(), quat: new THREE.Quaternion(), hw: 0.9, hl: 2.2, controls: {}, gear: 1,
        get speed() { return this.vel.length(); }, get yaw() { return 0; }, place(px, py, pz) { this.pos.set(px, py + 0.5, pz); this.quat.set(0, 0, 0, 1); this.placed = (this.placed || 0) + 1; } };
    return v;
}
const setup = (env = {}) => { const g = fakeGame(); const W = new Watchdog(g); const dogs = makeDogs(W, env); const by = (id) => dogs.find((d) => d.id === id); return { g, W, dogs, by }; };
const runDog = (d, secs, step = 0.25) => { for (let t = 0; t < secs; t += step) d.run(step); };

console.log('[watchdogs] 0. the scheduler');
{
    let clock = 0;
    const set = new WatchSet({ budget: 0.3, now: () => clock });
    const ran = [];
    for (let i = 0; i < 20; i++) set.add({ id: 'd' + i, every: 0.25, run() { ran.push(i); clock += 0.05; } });
    let maxPerFrame = 0, frames = 0;
    for (let f = 0; f < 600; f++) { const before = ran.length; set.frame(1 / 60, true, false); maxPerFrame = Math.max(maxPerFrame, ran.length - before); frames++; }
    const per = new Array(20).fill(0); for (const i of ran) per[i]++;
    ok(maxPerFrame <= WATCH.MAX_PER_FRAME, 'at most 3 dogs in one frame', maxPerFrame);
    ok(Math.min(...per) >= 20, 'every dog still runs (10 s at 60 fps, a look every 0.25 s wanted)', `${Math.min(...per)} to ${Math.max(...per)} runs each`);
    ok(set.summary().maxFrameMs <= 0.3 + 0.05, 'never more than the budget (plus one dog) in a frame', set.summary().maxFrameMs.toFixed(2));
    const set2 = new WatchSet({ budget: 0.3, now: () => clock });
    let n2 = 0; set2.add({ id: 'x', every: 0.25, run() { n2++; } });
    for (let f = 0; f < 60; f++) set2.frame(1 / 60, true, true);
    ok(n2 === 1, 'on heavy frames only an overdue dog runs (1 run in 1 s instead of 4)', n2);
    const set3 = new WatchSet({ budget: 0.3, now: () => clock });
    let p3 = 0, a3 = 0; set3.add({ id: 'p', every: 0.25, run() { p3++; } }); set3.add({ id: 'a', every: 0.25, when: 'any', run() { a3++; } });
    for (let f = 0; f < 60; f++) set3.frame(1 / 60, false, false);
    ok(p3 === 0 && a3 > 0, 'in a menu only the dogs for any state run', `${p3}, ${a3}`);
    const set4 = new WatchSet({ budget: 0.15, mini: true });
    set4.add({ id: 'full only', mini: false, run() {} }); set4.add({ id: 'all', run() {} });
    ok(set4.dogs.length === 1, 'Mini leaves out the dogs marked not for it');
    let left = 10; const set5 = new WatchSet({ now: () => clock }); let i5 = 0; set5.add({ id: 'i', every: 1, run() { i5++; } });
    set5.frame(0.6, true); set5.idle(() => left, true);
    ok(i5 === 1, 'idle time runs a dog due within half a period (outside any frame)');
}

console.log('[watchdogs] 1. physics: not-a-number and exploding speeds');
{
    const { g, W, by } = setup(); const d = by('physics');
    const a = car(0, 0), b = car(10, 0), c = car(20, 0), e = car(30, 0); g.vehicles.push(a, b, c, e);
    d.run(0.25);
    ok(W.log.length === 0, 'healthy cars: nothing');
    b.vel.set(400, 0, 0); c.pos.x = NaN; e.angVel.set(0, 90, 0); a.quat.set(0, 0, 0, 3);
    d.run(0.25);
    ok(b.vel.length() === 0 && e.angVel.length() === 0, 'a speed of 400 m/s and a spin of 90 rad/s: calmed down');
    ok(Number.isFinite(c.pos.x) && c.placed === 1, 'a position that is not a number: back on the road', c.pos.x);
    ok(Math.abs(a.quat.length() - 1) < 1e-6, 'a turn that is not whole: made whole');
    g.player.vel.set(NaN, 0, 0); d.run(0.25);
    ok(g.player.vel.x === 0, 'the player on foot too');
    ok(W.counts.physics === 5, 'five log lines', W.counts.physics);
}
{
    // (round 31 integration) the game's own fast vehicles are left alone: a jet near its vmax (MiG-31 450 m/s) and a Chiron
    // at its 420 km/h top speed; only a speed no vehicle can reach is calmed down
    const { g, W, by } = setup(); const d = by('physics');
    const jet = car(0, 0), chiron = car(10, 0), wild = car(20, 0);
    jet.type = 'plane'; jet.name = 'F-22'; wild.type = 'plane';
    jet.vel.set(440, 0, 0); chiron.vel.set(117, 0, 0); wild.vel.set(900, 0, 0);
    g.vehicles.push(jet, chiron, wild);
    runDog(d, 1);
    ok(jet.vel.length() === 440 && chiron.vel.length() === 117, 'a jet at 440 m/s and a Chiron at 117 m/s: left alone', `${jet.vel.length()}, ${chiron.vel.length()}`);
    ok(wild.vel.length() === 0 && W.counts.physics === 1, 'a plane at 900 m/s: calmed down', W.counts.physics);
}

console.log('[watchdogs] 2. tunnel: the car through a wall');
{
    const { g, W, by } = setup(); const d = by('tunnel');
    g.world.colliders.addBox(50, 0, 10, 10, 0, 20, { bld: 7 });
    const v = car(30, 0); g.vehicles.push(v); g.vehicle = v; g.mode = 'drive';
    runDog(d, 2);
    ok(W.log.length === 0, 'a car beside the building: nothing');
    v.pos.set(50, 0.5, 2); runDog(d, 1);
    ok(v.placed === 1 && Math.abs(v.pos.x - 50) > 10 - 0.01 || Math.abs(v.pos.z - 2) > 0, 'inside the building: lifted out to a free spot', `${v.pos.x.toFixed(1)}, ${v.pos.z.toFixed(1)}`);
    ok(W.counts.tunnel === 1, 'logged');
}

console.log('[watchdogs] 3. ai: people and traffic with impossible positions');
{
    const { g, W, by } = setup(); const d = by('ai');
    const removed = [];
    g.peds = { list: [{ x: 1, z: 1 }, { x: 2, z: 2 }], remove(i) { removed.push(this.list.splice(i, 1)[0]); } };
    g.traffic = { agents: [{ x: 0, z: 0, v: 10 }, { x: 5, z: 5, v: 10 }] };
    d.run(0.5);
    g.peds.list[0].x += 1; g.traffic.agents[0].x += 6; d.run(0.5);
    ok(W.log.length === 0, 'walking and driving normally: nothing');
    g.peds.list[1].x = NaN; g.traffic.agents[1].x += 500; d.run(0.5);
    ok(removed.length === 1 && g.traffic.agents[1].leave === true, 'a person at "not a number" removed; a car that jumped 500 m sent away', `${removed.length} ${g.traffic.agents[1].leave}`);
}

console.log('[watchdogs] 4. input: keys held after the focus was lost');
{
    let focus = true;
    const doc = { hasFocus: () => focus, hidden: false, visibilityState: 'visible' };
    const { g, W, by } = setup({ document: doc }); const d = by('input');
    g.input.keys.add('KeyW'); d.run(0.5);
    ok(g.input.keys.size === 1, 'W held in a focused window: left alone');
    focus = false; d.run(0.5);
    ok(g.input.keys.size === 0 && W.counts.input === 1, 'focus lost with W held: let go');
}

console.log('[watchdogs] 5. audio: the browser stopped the sound');
{
    const { g, W, by } = setup({ document: { hidden: false } }); const d = by('audio');
    let resumed = 0;
    const ctx = { state: 'running', resume() { resumed++; this.state = 'running'; } };
    g.audio = { ctx, resume() { ctx.resume(); } };
    runDog(d, 2, 1);
    ctx.state = 'suspended'; runDog(d, 2, 1);
    ok(resumed === 0, 'not at once (2 s)');
    runDog(d, 2, 1);
    ok(resumed === 1 && ctx.state === 'running' && W.counts.audio === 1, 'stopped for 3 s while playing: started again');
    g.settings.soundOff = true; ctx.state = 'suspended'; runDog(d, 6, 1);
    ok(resumed === 1, 'with sound off: left alone');
}

console.log('[watchdogs] 6. memory: growing for two minutes');
{
    const perf = { memory: { usedJSHeapSize: 200 * 1048576 } };
    const { g, W, by } = setup({ performance: perf }); const d = by('memory');
    g.renderer = { info: { memory: { geometries: 1000, textures: 100 } } };
    for (let i = 0; i < 12; i++) { W.t += 10; d.run(10); }
    ok(W.log.length === 0, 'flat memory: nothing');
    for (let i = 0; i < 12; i++) { W.t += 10; perf.memory.usedJSHeapSize += 15 * 1048576; g.renderer.info.memory.geometries += 60; d.run(10); }
    ok(W.counts.memory === 1, 'growing every sample (+180 MB, +720 geometries): logged once', W.log.slice(-1)[0] && W.log.slice(-1)[0].text);
}

console.log('[watchdogs] 7. spikes: long frames coming often');
{
    const { g, W, by } = setup(); const d = by('spikes');
    g.hitchCause = () => 'world chunk built';
    g.perf.hitches.push({ frame: 10, interval: 80 }); W.t = 1; d.run(2);
    ok(W.log.length === 0, 'one long frame: nothing');
    g.perf.hitches.push({ frame: 20, interval: 90 }, { frame: 30, interval: 70 }); W.t = 3; d.run(2);
    ok(W.counts.spikes === 1 && /world chunk/.test(W.log[0].text), 'three in ten seconds: logged with the cause', W.log[0] && W.log[0].text);
}

console.log('[watchdogs] 8. gl: context lost, shader errors');
{
    const g = fakeGame(); let lost = false, getErrorCalls = 0;
    g.renderer = { debug: {}, getContext: () => ({ isContextLost: () => lost, getError: () => { getErrorCalls++; return 0; }, getProgramInfoLog: () => 'test' }) };
    const W = new Watchdog(g); const d = makeDogs(W, {}).find((x) => x.id === 'gl');
    d.run(5);
    ok(W.log.length === 0, 'healthy: nothing');
    const ce = console.error; console.error = () => {}; g.renderer.debug.onShaderError(g.renderer.getContext(), {}, null, null); console.error = ce;
    d.run(5);
    ok(W.counts.gl === 1 && /shader error/.test(W.log[0].text), 'a shader that failed: logged');
    lost = true; d.run(5); d.run(5);
    ok(W.counts.gl === 2, 'the context lost: logged once');
    ok(getErrorCalls === 0, 'never gl.getError() (it would stall the graphics driver)');
}

console.log('[watchdogs] 9. save: a save that does not read back');
{
    const store = {};
    let breakIt = false;
    const g0 = fakeGame();
    g0.save = function (slot = 'auto') { store[slot] = breakIt ? '{broken' : JSON.stringify({ money: this.money }); return true; };
    const W = new Watchdog(g0); const dogs = makeDogs(W, { loadGame: (slot) => JSON.parse(store[slot]) }); const d = dogs.find((x) => x.id === 'save');
    g0.save('auto'); d.run(1);
    ok(W.log.length === 0, 'a good save: nothing');
    breakIt = true; g0.save('slot1'); breakIt = false; d.run(1);
    ok(W.counts.save === 1 && JSON.parse(store.slot1).money === 500, 'a save that does not read back: written again, now whole');
}

console.log('[watchdogs] 10. focus: a menu with nothing focused');
{
    let focused = null;
    const btn = { focus() { focused = this; } };
    const root = { contains: () => false, querySelector: () => btn };
    const doc = { body: {}, activeElement: null, getElementById: () => root };
    doc.activeElement = doc.body;
    const { g, W, by } = setup({ document: doc }); const d = by('focus');
    g.state = 'paused'; g.ui.current = 'pause'; g.input.lastDevice = 'gamepad';
    runDog(d, 1.5, 0.5);
    ok(!focused, 'not at once');
    runDog(d, 1, 0.5);
    ok(focused === btn && W.counts.focus === 1, 'after 2 s: the first button focused');
}

console.log('[watchdogs] 11. ground: none under the player');
{
    const { g, W, by } = setup(); const d = by('ground');
    let ensured = 0; const r = { land: true, state: 1, ch: { groundDone: false } };
    g.world.city = { stream: { S: 200, chunk: () => r, ensureGround() { ensured++; r.ch.groundDone = true; } } };
    runDog(d, 1.5, 0.5);
    ok(ensured === 0, 'not at once (the streaming may be about to build it)');
    runDog(d, 1, 0.5);
    ok(ensured === 1 && W.counts.ground === 1, 'missing for 2 s: built now');
}

console.log('[watchdogs] 11b. camera lost; slow motion that does not end');
{
    const { g, W, by } = setup(); const d = by('camera');
    g.camera = { position: new THREE.Vector3(5, 3, -1) }; g.rig = { yaw: 0, pitch: 0 };
    runDog(d, 3, 0.5);
    ok(W.log.length === 0, 'a camera behind the player: nothing');
    g.camera.position.x = NaN; g.rig.yaw = NaN; runDog(d, 1.5, 0.5);
    ok(Number.isFinite(g.camera.position.x) && g.rig.yaw === 0 && W.counts.camera === 1, 'not a number: put back behind the player');
    const s2 = by('slowmo'); let ended = 0; g.slowmo = { on: true, end() { ended++; this.on = false; } };
    runDog(s2, 10, 1); ok(ended === 0, 'a slow-motion moment of 10 s: left alone');
    runDog(s2, 6, 1); ok(ended === 1 && W.counts.slowmo === 1, 'on for 15 s: ended');
}

console.log('[watchdogs] 12. the whole set in a game');
{
    const { g, W } = setup();
    const set = new WatchSet({ budget: WATCH.BUDGET });
    for (const d of W.dogs()) set.add(d);
    for (const d of makeDogs(W, {})) set.add(d);
    const ids = set.dogs.map((d) => d.id);
    ok(ids.length >= 24 && new Set(ids).size === ids.length, `${ids.length} dogs, each with its own job`, ids.join(', '));
    for (let f = 0; f < 600; f++) set.frame(1 / 60, true, false);
    const S = set.summary();
    ok(S.each.every((e) => !e.error), 'none throws on a quiet game', S.each.filter((e) => e.error).map((e) => `${e.id}: ${e.error}`).join('; '));
    ok(S.perFrameMs < WATCH.BUDGET, 'their time per frame under the budget (node, this machine)', S.perFrameMs.toFixed(4) + ' ms');
}

console.log(fails ? `[watchdogs] FAILED: ${fails}` : '[watchdogs] all checks passed');
process.exit(fails ? 1 : 0);
