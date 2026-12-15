// Round 31 (multiplayer): the twenty watchdogs (net/watchdogs.js), each on its own, in node. For each: a healthy session
// gives no note; the fault it is for is simulated and must be caught (and fixed, where it fixes). Then: no two have the
// same job; the cost of a tick of all twenty, and the budget holding.
//   node web/test/r31watch.test.mjs
import { DOGS, Watch } from '../src/net/watchdogs.js';
import { Track } from '../src/net/interp.js';
import { QUICK } from '../src/net/protocol.js';

let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[r31watch] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const dog = (name) => DOGS.find((d) => d.name === name);

// A fake session and game, healthy unless a test breaks something
function fake(role = 'join') {
    const calls = [];
    const S = {
        role, me: role === 'host' ? 0 : 1, hz: 15, max: 8, budget: 40, mode: { m: 'free', state: 'on' },
        players: new Map(), lobby: new Map(), kicked: new Set(), kickCount: 0,
        clock: { ok: true, loss: 0, jitter: 10, rtt: 80, offset: 1000, samples: [1, 2] },
        din: { got: 0, live: true }, hostPeer: { dropped: 0, lastHeard: 0 }, sendEvery: 1,
        hostNow: (n) => n, drop(id, why) { this.players.delete(id); calls.push(['drop', id, why]); }, kick(id) { calls.push(['kick', id]); },
    };
    S.players.set(0, { id: 0, nick: 'Sky' }); S.players.set(1, { id: 1, nick: 'Comet' });
    const remotes = new Map();
    const R = { id: role === 'host' ? 1 : 0, nick: role === 'host' ? 'Comet' : 'Sky', track: new Track(), s: { x: 10, y: 1, z: 10, mode: 1 }, has: true, car: {}, outfit: -1 };
    remotes.set(R.id, R);
    const state = { world: { hour: 12, wantHour: 12, wx: 'rain', wantWx: 'rain' }, ride: null, rejoins: 0, rejoining: false, migrated: false, roomOpen: true, room: true, outfits: 40, emotes: ['mp_0'], clips: new Set(['mp_0']) };
    const mp = {
        hidden: (r, on) => { r.hidden = on; calls.push(['hidden', on]); }, resetTrack: (r) => { r.track = new Track(); calls.push(['reset']); }, removeRemote: (id) => { remotes.delete(id); calls.push(['remove', id]); },
        unride: () => { state.ride = null; calls.push(['unride']); }, ride: () => state.ride, kick: (id) => calls.push(['kick', id]), newRoomCode: () => calls.push(['newcode']), hasRoom: () => state.room,
        roomOpen: () => state.roomOpen, restartRoom: () => { state.roomOpen = true; calls.push(['restart']); }, migrated: () => state.migrated, rejoins: () => state.rejoins, rejoining: () => state.rejoining,
        stopRejoin: () => { state.rejoining = false; calls.push(['stoprejoin']); }, worldState: () => state.world, fixWorld: () => { state.world.hour = state.world.wantHour; state.world.wx = state.world.wantWx; calls.push(['fixworld']); },
        inWorld: (x, z) => Math.abs(x) < 20000 && Math.abs(z) < 20000, get outfits() { return state.outfits; }, get emotes() { return state.emotes; }, clipOk: (c) => state.clips.has(c),
        resetOutfit: () => calls.push(['resetoutfit']), endMode: () => calls.push(['endmode']), modeLeft: () => state.modeLeft || false,
    };
    const ctx = { S, remotes, mp, now: 10000 };
    // (a healthy line: 15 updates a second keep coming)
    let extra = 0;
    Object.defineProperty(S.din, 'got', { get: () => (S.din.live ? Math.floor(ctx.now / 66.7) : 0) + extra, set: (v) => { extra = v - (S.din.live ? Math.floor(ctx.now / 66.7) : 0); } });
    return { ctx, S, R, state, calls };
}
// Runs one watchdog a few times (its own state kept), the clock moving on
function run(name, f, times = 1, step) {
    const d = dog(name), st = f.st || (f.st = {});
    let r;
    for (let i = 0; i < times; i++) { f.ctx.now += step || d.every; r = d.run(f.ctx, st) || r; }
    return r;
}

check(DOGS.length >= 10 && DOGS.length <= 20, 'between ten and twenty watchdogs', `${DOGS.length}`);
check(new Set(DOGS.map((d) => d.name)).size === DOGS.length && new Set(DOGS.map((d) => d.job)).size === DOGS.length, 'each has its own name and its own job');
// healthy: nobody says anything
{
    let noisy = [];
    for (const role of ['host', 'join']) {
        const f = fake(role);
        f.S.players.get(1).peer = { closed: false, lastHeard: 1e12, dropped: 0 };
        for (const d of DOGS) { if (d.roles && !d.roles.includes(role)) continue; const st = {}; for (let i = 0; i < 3; i++) { f.ctx.now += d.every; const r = d.run(f.ctx, st); if (r) noisy.push(`${d.name}: ${r.note}`); } }
    }
    check(noisy.length === 0, 'a healthy session: no watchdog says anything', noisy.slice(0, 3).join(' | '));
}

const T = []; // [name, ok, detail]
const t = (name, ok, detail) => { T.push([name, ok, detail]); check(ok, `${name}: fault caught${detail ? '' : ''}`, detail); };

// 1 update rate
{ const f = fake(); f.S.din.live = false; run('update rate', f); f.S.din.got += 2; const r = run('update rate', f); t('update rate', r && r.fixed && f.R.track.floor === 250, r && r.note); }
// 2 line
{ const f = fake(); f.S.clock.loss = 0.2; const r = run('line', f); f.S.clock.loss = 0; const r2 = run('line', f); t('line', r && f.S.sendEvery === 1 && r2 && /full rate/.test(r2.note) && /half/.test(r.note), `${r && r.note}; then: ${r2 && r2.note}`); }
// 3 clock drift
{ const f = fake(); run('clock drift', f); f.S.clock.offset += 400; const r = run('clock drift', f); t('clock drift', r && r.fixed && !f.S.clock.ok && f.S.clock.samples.length === 0, r && r.note); }
// 4 snaps
{ const f = fake(); run('snaps', f); f.R.track.stats.corrections += 10; const r = run('snaps', f); t('snaps', r && f.R.track.floor === 60, r && r.note); }
// 5 world sync
{ const f = fake(); f.state.world.hour = 15; f.state.world.wx = 'clear'; const r = run('world sync', f); t('world sync', r && r.fixed && f.state.world.hour === 12, r && r.note); }
// 6 position desync
{ const f = fake(); f.R.track.list.push({ t: 1, mode: 1, x: 500, z: 500, arr: 1e9 }); f.ctx.now = 1e9; const r = run('position desync', f, 2, 1); t('position desync', r && f.calls.some((c) => c[0] === 'reset'), r && r.note); }
// 7 slots
{ const f = fake('host'); f.S.lobby.set(7, { id: 7 }); f.S.max = 1; const r = run('slots', f); t('slots', r && !f.S.lobby.has(7) && f.calls.some((c) => c[0] === 'kick' && c[1] === 1), r && r.note); }
// 8 zombies
{ const f = fake(); f.S.players.delete(0); const r = run('zombies', f); t('zombies', r && !f.ctx.remotes.size, r && r.note); }
// 9 heartbeat
{ const f = fake('host'); f.S.players.get(1).peer = { closed: true, lastHeard: 0 }; const r = run('heartbeat', f); t('heartbeat', r && !f.S.players.has(1), r && r.note); }
// 10 reconnect loop
{ const f = fake(); f.state.rejoins = 4; f.state.rejoining = true; const r = run('reconnect loop', f); t('reconnect loop', r && !f.state.rejoining, r && r.note); }
// 11 new host
{ const f = fake('host'); f.state.migrated = true; f.state.roomOpen = false; const r = run('new host', f); t('new host', r && f.state.roomOpen, r && r.note); }
// 12 bandwidth
{ const f = fake('host'); const p = f.S.players.get(1); p.peer = {}; p.dout = { budget: 40 }; p.bytes = 0; run('bandwidth', f); p.bytes += 80000; const r = run('bandwidth', f); t('bandwidth', r && p.dout.budget < 40, r && r.note); }
// 13 bad messages
{ const f = fake('host'); const p = f.S.players.get(1); p.peer = { dropped: 0 }; run('bad messages', f); p.peer.dropped += 500; const r = run('bad messages', f); t('bad messages', r && f.calls.some((c) => c[0] === 'kick' && c[1] === 1), r && r.note); }
// 14 presets only
{ const f = fake(); f.S.players.get(1).nick = 'b<a>d name that is far too long'; const r = run('presets only', f); const q = QUICK[0]; QUICK[0] = 'free text'; const r2 = run('presets only', f); QUICK[0] = q; t('presets only', r && f.S.players.get(1).nick.length <= 16 && !/</.test(f.S.players.get(1).nick) && r2 && /preset/.test(r2.note), `${r && r.note}; ${r2 && r2.note}`); }
// 15 removed stay out
{ const f = fake('host'); f.S.players.get(1).tok = 'abc'; f.S.kicked.add('abc'); f.S.kickCount = 1; const r = run('removed stay out', f); t('removed stay out', r && f.calls.some((c) => c[0] === 'kick') && f.calls.some((c) => c[0] === 'newcode'), r && r.note); }
// 16 bounds
{ const f = fake(); f.R.track.list.push({ t: 1, mode: 1 }); f.R.s.x = 1e6; const r = run('bounds', f); f.R.s.x = 10; const r2 = run('bounds', f); t('bounds', r && f.calls.some((c) => c[0] === 'hidden' && c[1]) && r2 && /back/.test(r2.note), `${r && r.note}; ${r2 && r2.note}`); }
// 17 race state
{ const f = fake('host'); f.S.mode = { m: 'race', state: 'on', at: 0 }; f.ctx.now = 16 * 60000; const r = run('race state', f, 1, 1); t('race state', r && f.calls.some((c) => c[0] === 'endmode'), r && r.note); }
// 18 pack data
{ const f = fake(); f.R.outfit = 99; f.state.clips.clear(); const r = run('pack data', f); t('pack data', r && f.R.outfit === -1 && /missing/.test(r.note), r && r.note); }
// 19 seats
{ const f = fake(); f.state.ride = { id: f.R.id }; f.R.s.mode = 0; const r = run('seats', f, 2); t('seats', r && !f.state.ride, r && r.note); }
// 20 host load
{ const f = fake('host'); f.S.tickLate = 200; const r = run('host load', f); f.S.tickLate = 1; const r2 = run('host load', f); t('host load', r && r2 && f.S.trafficCap === 0, `${r && r.note}; ${r2 && r2.note}`); }
check(T.length === DOGS.length, 'every watchdog has its own test', `${T.length} of ${DOGS.length}`);

// the runner: staggered, within the budget, and its cost
{
    const f = fake('host');
    const p = f.S.players.get(1); p.peer = { closed: false, lastHeard: 1e15, dropped: 0 }; p.dout = { budget: 40 };
    const W = new Watch(f.ctx, { quiet: true });
    let now = 0, maxDue = 0;
    for (let i = 0; i < 15 * 120; i++) { now += 66.7; const before = W.dogs.reduce((a, w) => a + w.runs, 0); W.step(now); maxDue = Math.max(maxDue, W.dogs.reduce((a, w) => a + w.runs, 0) - before); }
    const avg = W.stats.ms / W.stats.ticks;
    check(maxDue <= 6, 'staggered: at most a few watchdogs in one tick', `at most ${maxDue} of ${DOGS.length}`);
    check(avg < 0.05 && W.stats.max < 2, 'cheap: the cost of a network tick', `${(avg * 1000).toFixed(1)} microseconds a tick on average, worst ${W.stats.max.toFixed(3)} ms (budget ${W.budget} ms)`);
    console.log(`[r31watch] cost: ${(avg * 1000).toFixed(1)} us per network tick on average over ${W.stats.ticks} ticks (2 minutes at 15 a second), worst ${(W.stats.max * 1000).toFixed(0)} us; nothing runs in the frame`);
    // a watchdog that throws is logged, not fatal
    const g = fake(); const W2 = new Watch(g.ctx, { quiet: true }); g.ctx.S.clock = null; W2.step(1e6); W2.step(2e6);
    check(W2.log.some((l) => /failed/.test(l.note)), 'a watchdog that fails is logged and the others go on');
}
console.log('[r31watch] | # | watchdog | job |');
DOGS.forEach((d, i) => console.log(`[r31watch] | ${i + 1} | ${d.name} | ${d.job} |`));
console.log(fails ? `[r31watch] FAILED (${fails})` : '[r31watch] passed');
process.exit(fails ? 1 : 0);
