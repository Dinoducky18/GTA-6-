// Heists started by arriving (round 23f): no meeting, no board, no set-ups. In a city (NH_CITY, default miami):
// a new game; for each heist asked for (default: one of each kind the city has), the player is put on the road a little way
// from the heist's marker and drives up to it; the heist must start by itself, its first step must be the crew's arrival
// (no scene, board, meeting, drive or set-up before it), the crew must turn up (their vehicles at the kerb, a line each),
// the robbery must begin at once, and the stand-in player must finish it (the money paid, the heist marked done). Also:
// a heist with a half-made plan in an old save is ready to go (no set-up asked for); the optional crew screen opens and closes.
//   NH_HTML=<file> NH_CITY=houston node web/test/heistgo.mjs [--ids a,b] [--all 1]
import path from 'node:path';
import fs from 'node:fs';
import { CITY, openCity, play } from './lib/city.mjs';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const city = process.env.NH_CITY || 'miami';
const log = (m) => console.log(`[heistgo] ${city} ${m}`);
const shots = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'shots', 'r23', 'heists');
fs.mkdirSync(shots, { recursive: true });
let code = 0;
const fail = (m) => { code = 1; log(`FAIL ${m}`); };
const deadline = setTimeout(() => { console.error('[heistgo] timed out'); process.exit(3); }, 38 * 60 * 1000);
const o = await openCity(city, { width: 960, height: 540 });
const page = o.page;
await play(page);
const ev = (fn, a) => page.evaluate(fn, a);
await ev(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, traffic: 0.3, people: 0.5, disasters: 'off' }); g.applySettings(); g.clock.getDelta = () => 1 / 30; });
const all = await ev(() => { const M = window.__NH.missions; return [...M.defs.values()].filter((d) => d.kind === 'heist' && d.track !== 'grand').map((d) => ({ id: d.id, track: d.track || 'story' })); });
let ids = arg('ids', '').split(',').filter(Boolean);
if (!ids.length) ids = arg('all', '') ? all.map((d) => d.id) : ['story', 'crew', 'four'].map((t) => (all.find((d) => d.track === t) || {}).id).filter(Boolean);
log(`heists in the city: ${all.length}; started by arriving here: ${ids.join(', ')}`);

// the list and the markers: no set-up offered, the heist markers at the targets
const lst = await ev(() => { const M = window.__NH.missions; M.state.done.prologue = { n: 1, best: 1 }; M.refreshMarkers(); const l = M.list(); return { setups: l.filter((d) => d.kind === 'setup').length, setupMarkers: M.markers.filter((m) => m.def.kind === 'setup' && m.shown).length, heists: l.filter((d) => d.kind === 'heist').length }; });
log(`list: ${lst.heists} heists, ${lst.setups} set-ups listed, ${lst.setupMarkers} set-up markers shown`);
if (lst.setups || lst.setupMarkers) fail('set-ups are still offered');

let n = 0;
for (const id of ids) {
    const r0 = await ev(async (id) => {
        const g = window.__NH, M = g.missions, def = M.defs.get(id);
        if (M.current) M.abort();
        if (M.screens.endShown) M.screens.endAct('ok');
        g.crimes && g.crimes.clearWanted('', { quiet: true });
        g.weapons.down = false; g.weapons.health = 100;
        for (const x of def.needs || []) M.state.done[x] = { n: 1, best: 1 };
        // (the story before it: a heist of the story waits for its act)
        for (let k = 0; k < 6 && M.locked(def); k++) for (const d of M.defs.values()) if (d.kind === 'story' && d.id !== id && M.actOf(d.id) < M.actOf(id)) M.state.done[d.id] = { n: 1, best: 1 }; else if (d.id !== id && def.needs && def.needs.includes(d.id)) M.state.done[d.id] = { n: 1, best: 1 };
        delete M.state.done[id];
        M.refreshMarkers();
        const mk = M.markers.find((x) => x.def.id === id);
        if (!mk || !mk.shown) return { err: `no marker shown (${M.locked(def) || 'not locked'})` };
        const why0 = M.why(def);
        // a road 120 m off, then drive up to the marker (the car moved along, as a player would arrive)
        const nr = g.world.plan.nearestRoad(mk.x + 120, mk.z, 300) || g.world.plan.nearestRoad(mk.x, mk.z, 300);
        if (g.mode === 'drive') M.out();
        g.player.place(nr.x, g.world.groundAt(nr.x, nr.z, 1e9), nr.z, 0);
        const frames = (k) => { for (let i = 0; i < k; i++) g.frame(); };
        g.noDraw = true;
        frames(30);
        const started0 = !!M.current;
        g.heistGo.t0 = -99; g.heistGo.away[id] = true;
        // walk up to it
        for (let s = 0; s <= 10 && !M.current; s++) { const x = nr.x + (mk.x - nr.x) * s / 10, z = nr.z + (mk.z - nr.z) * s / 10; g.player.place(x, g.world.groundAt(x, z, 1e9), z, 0); frames(6); }
        frames(10);
        const m = M.current;
        if (!m) return { err: `did not start on arrival (why: ${M.why(def) || why0 || 'none'})` };
        if (!m.go) return { err: 'started, but not the new way' };
        const first = m.o ? m.o.def.type : null;
        const before = M.stepsOf(m).slice(0, M.stepsOf(m).findIndex((s) => s.type === 'crewin')).map((s) => s.type);
        // the crew arrives by itself (no auto): up to 25 s of game time; stopped for a picture once someone is here
        const t0 = m.t;
        for (let k = 0; k < 25 * 30 && M.current === m && m.o && m.o.def.type === 'crewin' && !(m.o.arrivals || []).some((a) => a.done); k++) g.frame();
        window.__hg = { m, t0, first, before, why0 };
        return { phase: 1 };
    }, id).catch((e) => ({ err: String(e.message || e).split('\n')[0] }));
    if (r0.err) { fail(`${id}: ${r0.err}`); continue; }
    await ev(() => { const g = window.__NH, m = window.__hg.m, o = m.o; g.noDraw = false; const P = g.playerPos(); const a = o && o.arrivals && o.arrivals.find((x) => x.car); const c = a && a.car ? a.car.group.position : P; const dx = c.x - P.x, dz = c.z - P.z, l = Math.hypot(dx, dz) || 1; g.debugCam = { x: P.x - dx / l * 9 + 3, y: P.y + 4.5, z: P.z - dz / l * 9, yaw: Math.atan2(dx, dz), pitch: -0.22 }; for (let i = 0; i < 20; i++) g.frame(); });
    await page.screenshot({ path: path.join(shots, `arrive_${city}_${id}.png`) });
    const r = await ev(async (id) => {
        const g = window.__NH, M = g.missions, { m, t0, first, before } = window.__hg;
        g.debugCam = null; g.noDraw = true;
        let arrivedAt = null;
        for (let k = 0; k < 25 * 30 && M.current === m && m.o && m.o.def.type === 'crewin'; k++) g.frame();
        if (M.current === m && m.o && m.o.def.type !== 'crewin') arrivedAt = Math.round((m.t - t0) * 10) / 10;
        const o1 = m.o;
        // then the rest by the stand-in player
        const seen = [];
        let last = null;
        for (let r = 0; r < 420 && M.current && !M.current.failed; r++) {
            const s = M.current.o;
            if (s && s !== last) { last = s; seen.push(s.def.type); }
            M.auto();
            for (let k = 0; k < 12; k++) { g.frame(); if (!M.current) break; }
        }
        const c = M.current, res = M.lastResult;
        const out = { first, before, arrivedAt, afterArrival: o1 ? o1.def.type : null, seen, done: !c, stuck: c && c.o ? `${c.o.def.type}: ${c.o.def.text} [${c.note}]` : null, pass: !!(res && res.pass && res.id === id), money: res ? res.money : 0, lines: res && res.lines ? res.lines.slice(0, 3) : [], isDone: M.isDone(id) };
        if (M.screens.endShown) M.screens.endAct('ok');
        if (c) M.abort();
        g.noDraw = false;
        return out;
    }, id).catch((e) => ({ err: String(e.message || e).split('\n')[0] }));
    if (r.err) { fail(`${id}: ${r.err}`); continue; }
    log(`${id}: first step ${r.first}; crew here after ${r.arrivedAt ?? 'never'} s; then ${r.seen.join(' ')}; ${r.pass ? `passed, ${r.lines[0] || ''}` : `NOT finished at ${r.stuck}`}`);
    if (r.first !== 'crewin') fail(`${id}: the first step is ${r.first}, not the crew's arrival`);
    if (r.arrivedAt === null || r.arrivedAt > 22) fail(`${id}: the crew did not arrive within 22 s (${r.arrivedAt})`);
    if (r.seen.some((t) => ['brief4', 'meet', 'crewup', 'ride'].includes(t))) fail(`${id}: a planning or drive-there step came after the arrival: ${r.seen.join(' ')}`);
    if (!r.pass || !r.isDone) fail(`${id}: not finished: ${r.stuck}`);
    else n++;
}
// an old save with a half-made plan: ready to go (no set-up asked), the picker opens and closes
const old = await ev(() => {
    const g = window.__NH, M = g.missions;
    const h = [...M.defs.values()].find((d) => d.kind === 'heist' && d.setups && d.setups.length && d.track !== 'grand');
    if (!h) return { none: true };
    for (const s of h.setups) delete M.state.done[s.id];
    M.state.heists[h.id] = { approach: 'loud', setups: [h.setups[0].id], roles: { inside: 1, wheel: 0 }, crew: {} };
    g.save('slot6', true);
    g.startGame(false); g.startGame(true, 'slot6');
    const M2 = g.missions, d = M2.defs.get(h.id);
    for (const x of d.needs || []) M2.state.done[x] = { n: 1, best: 1 };
    for (let k = 0; k < 6 && M2.locked(d); k++) for (const x of M2.defs.values()) if (x.kind === 'story' && M2.actOf(x.id) < M2.actOf(h.id)) M2.state.done[x.id] = { n: 1, best: 1 };
    const why = M2.why(d), p = M2.plan(h.id), approach = p.approach;
    const opened = g.heistGo.picker.open(h.id);
    const shown = !document.getElementById('crewpick').classList.contains('hidden');
    g.heistGo.picker.act('approach', 'quiet');
    g.heistGo.picker.close();
    return { id: h.id, why, approach, kept: p.setups.length, opened, shown, state: g.state, after: M2.plan(h.id).approach };
});
log(`old save: ${JSON.stringify(old)}`);
if (!old.none && (old.why || old.approach !== 'loud')) fail(`an old half-planned heist asks for set-ups: ${old.why}`);
if (!old.none && (!old.opened || !old.shown || old.state !== 'playing' || old.after !== 'quiet')) fail(`the crew screen did not open, change and close: ${JSON.stringify(old)}`);
await o.browser.close();
clearTimeout(deadline);
for (const e of o.errors.slice(0, 10)) fail(`page: ${e}`);
log(`${n} of ${ids.length} heists started by arriving and finished${code ? ', with failures' : ''}`);
process.exit(code);
