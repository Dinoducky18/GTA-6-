// The grand heists (round 23f), each played from start to end by script in its own city:
//   NH_HTML=<file> NH_CITY=newyork node web/test/grand.mjs          (the city's grand heist; NH_CITY=all: all five, one after another)
// For each: its marker is shown (and the four others are listed as in their own cities); arriving there starts it the new
// way; all twenty-four gather (the city's four and twenty from the other cities, each with their own look and name), in
// four teams; the frame time is measured with the twenty-four on screen (and before, without them, at the same place);
// the parts are played by the stand-in player with pictures (the gathering, the big moment, the split, the rendezvous);
// one failure (at the doors) and a retry from its checkpoint; the take shared between twenty-four; the save.
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openCity, play } from './lib/city.mjs';
import { usd } from '../src/game/prices.js';          // (round 31: the amounts below in 2026 dollars)

const here = path.dirname(fileURLToPath(import.meta.url));
const CITY_OF = { gh_declaration: 'newyork', gh_kohinoor: 'miami', gh_monalisa: 'losangeles', gh_printworks: 'atlanta', gh_goldvault: 'lasvegas' };
const city = process.env.NH_CITY || 'miami';
if (city === 'all') {
    let code = 0;
    for (const c of ['newyork', 'miami', 'losangeles', 'atlanta', 'lasvegas']) { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, NH_CITY: c }, stdio: 'inherit' }); if (r.status) code = 1; }
    process.exit(code);
}
const id = Object.keys(CITY_OF).find((k) => CITY_OF[k] === city);
const log = (m) => console.log(`[grand] ${city} ${m}`);
const shots = path.join(here, 'shots', 'r23', 'heists');
fs.mkdirSync(shots, { recursive: true });
let code = 0;
const fail = (m) => { code = 1; log(`FAIL ${m}`); };
if (!id) { log('no grand heist in this city'); process.exit(0); }
const deadline = setTimeout(() => { console.error('[grand] timed out'); process.exit(3); }, 30 * 60 * 1000);
const o = await openCity(city, { width: 960, height: 540 });
const page = o.page;
await play(page);
const ev = (fn, a) => page.evaluate(fn, a);
await ev(() => { const g = window.__NH; g.hour = 13.5; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, traffic: 0.3, people: 0.5, disasters: 'off', autoRes: false }); g.applySettings(); g.clock.getDelta = () => 1 / 30; });
const shot = async (name, cam) => {
    await ev((cam) => { const g = window.__NH; g.noDraw = false; if (cam) g.debugCam = cam; for (let i = 0; i < 6; i++) g.frame(); g.ui.message('', 0.01); }, cam || null);
    await page.screenshot({ path: path.join(shots, `${name}.png`) });
    await ev(() => { const g = window.__NH; g.debugCam = null; g.noDraw = true; });
    log(`picture: shots/r23/heists/${name}.png`);
};
// the frame time: n frames drawn, the mean and the worst in ms
const frameTime = (n) => ev((n) => { const g = window.__NH; g.noDraw = false; const ts = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); g.frame(); ts.push(performance.now() - t0); } g.noDraw = true; ts.sort((a, b) => a - b); return { mean: +(ts.reduce((a, b) => a + b, 0) / n).toFixed(1), p90: +ts[Math.floor(n * 0.9)].toFixed(1), worst: +ts[n - 1].toFixed(1) }; }, n);
// a camera looking at a point from a few metres up and back
// (a: the way from the point to the camera; a point with a yaw, such as the hall's door, is seen from in front of it)
const camOn = (pt, back = 14, up = 6, a = 0.6) => { const b = (pt.yaw !== undefined ? pt.yaw : 0) + a; return { x: pt.x + Math.sin(b) * back, y: pt.y + up, z: pt.z + Math.cos(b) * back, yaw: b + Math.PI, pitch: -Math.atan2(up - 1.2, back) }; };

try {
    const s0 = await ev((id) => {
        const g = window.__NH, M = g.missions, G = g.grand;
        if (!G) return { err: 'no game.grand' };
        M.state.done.prologue = { n: 1, best: 1 };
        M.refreshMarkers();
        const list = G.list();
        const mk = M.markers.find((m) => m.def.id === id);
        const apps = g.phone && g.phone.apps ? g.phone.apps.map((a) => a.id) : [];
        G.msgT = 0; G.update(0.01);
        const msg = g.phone.messages.find((m) => /Grand heist/.test(m.text || ''));
        const shapes = G.crowd ? null : null; void shapes;
        return { cur: M.current ? M.current.def.id : null, list, shown: !!(mk && mk.shown), at: mk ? { x: mk.x, z: mk.z, y: mk.y } : null, apps, msg: msg ? msg.text.slice(0, 120) : null, wp: !!(msg && msg.wp), people: (window.__NH_grandPeople || null) };
    }, id);
    if (s0.err) throw new Error(s0.err);
    log(`list: ${s0.list.map((x) => `${x.name} (${x.cityName}${x.here ? ', here' : ''}${x.locked ? `: ${x.why}` : ''})`).join('; ')}`);
    if (s0.cur) log(`a mission was already under way: ${s0.cur}`);
    log(`phone: apps include grand: ${s0.apps.includes('grand')}; message: ${s0.msg}`);
    if (!s0.shown) fail('the marker of this city\'s grand heist is not shown');
    if (!s0.apps.includes('grand')) fail('no Grand Heists app on the phone');
    if (!s0.msg || !s0.wp) fail('no invitation with a waypoint');
    if (s0.list.filter((x) => !x.here).some((x) => !x.locked || !/fly there/.test(x.why || ''))) fail('the other cities\' grand heists are not marked as theirs');
    // before: the frame time at the place with nobody there (no other heist starts while the player waits near it)
    await ev((at) => { const g = window.__NH; for (const d of g.missions.defs.values()) if (d.kind === 'heist') g.heistGo.away[d.id] = false; if (g.mode === 'drive') g.missions.out(); const nr = g.world.plan.nearestRoad(at.x + 60, at.z, 200); g.player.place(nr.x, g.world.groundAt(nr.x, nr.z, 1e9), nr.z, 0); g.noDraw = true; for (let i = 0; i < 60; i++) g.frame(); }, s0.at);
    const before = await frameTime(60);
    // arrive: walk up to the marker
    const s1 = await ev(([id, at]) => {
        const g = window.__NH, M = g.missions;
        g.heistGo.t0 = -99;
        for (const d of M.defs.values()) if (d.kind === 'heist') g.heistGo.away[d.id] = false;      // (another heist's marker on the way: not this one)
        g.heistGo.away[id] = true;
        const P = g.playerPos();
        for (let s = 0; s <= 12 && !M.current; s++) { const x = P.x + (at.x - P.x) * s / 12, z = P.z + (at.z - P.z) * s / 12; g.player.place(x, g.world.groundAt(x, z, 1e9), z, 0); for (const d of M.defs.values()) if (d.kind === 'heist' && d.id !== id) g.heistGo.away[d.id] = false; for (let k = 0; k < 6; k++) g.frame(); }
        for (let k = 0; k < 10; k++) g.frame();
        const m = M.current;
        if (!m) return { err: `did not start on arrival: ${M.why(M.defs.get(id))}` };
        if (m.def.id !== id) return { err: `another mission started instead: ${m.def.id}` };
        return { go: !!m.go, first: m.o && m.o.def.type, roles: m.roles, steps: M.stepsOf(m).map((s) => s.type) };
    }, [id, s0.at]);
    if (s1.err) throw new Error(s1.err);
    log(`started: new way ${s1.go}, first step ${s1.first}; leads ${JSON.stringify(s1.roles)}; parts: ${s1.steps.join(' ')}`);
    if (!s1.go || s1.first !== 'gather') fail('not started the new way with the gathering first');
    // the gathering, by itself (no auto) up to 25 s of game time
    const s2 = await ev(() => {
        const g = window.__NH, M = g.missions, G = g.grand, m = M.current;
        for (let k = 0; k < 25 * 30 && M.current === m && m.o.def.type === 'gather'; k++) g.frame();
        const crowd = G.crowd.list;
        const R = g.roster;
        const homeHere = [0, 1, 2, 3].filter((i) => i !== g.who).map((i) => { const c = R.chars[i]; return c.away ? Math.round(Math.hypot(c.away.x - m.points.hallDoor.x, c.away.z - m.points.hallDoor.z)) : null; });
        const names = new Set(crowd.map((mb) => mb.person.name));
        const looks = new Set(crowd.map((mb) => mb.person.look && mb.person.look.id).filter(Boolean));
        const near = crowd.filter((mb) => !mb.hidden && Math.hypot(mb.x - m.points.hallDoor.x, mb.z - m.points.hallDoor.z) < 40).length;
        const teams = Object.fromEntries(Object.entries(G.teams).map(([k, v]) => [k, v.length]));
        return { step: m.o.def.type, t: Math.round(m.t), crowd: crowd.length, names: names.size, looks: looks.size, near, homeHere, teams, hall: !!G.hallOf(m) && G.hallOf(m).group.visible, spot: m.points.hallSpot, cities: [...new Set(crowd.map((mb) => mb.person.city))] };
    });
    log(`gathered after ${s2.t} s: ${s2.crowd} from other cities (${s2.cities.join(', ')}), ${s2.names} names, ${s2.looks} own looks, ${s2.near} by the hall; this city's three others at ${s2.homeHere.join(', ')} m from the door; teams ${JSON.stringify(s2.teams)}; hall ${s2.hall ? 'up' : 'missing'}${s2.spot && s2.spot.fallback ? ' (no clear spot: at the target)' : ''}`);
    if (s2.crowd !== 20 || s2.names !== 20) fail(`not twenty from the other cities: ${s2.crowd} (${s2.names} names)`);
    if (s2.near < 16) fail(`only ${s2.near} of the twenty gathered by the hall`);
    if (s2.homeHere.some((d) => d === null || d > 60)) fail(`this city's others are not there: ${s2.homeHere}`);
    if (!s2.hall) fail('the hall is not up');
    // the frame time with all twenty-four on screen (the camera on the crowd)
    const door = await ev(() => window.__NH.missions.current.points.hallDoor);
    await ev((c) => { window.__NH.debugCam = c; }, camOn(door, 21, 7.5, 0.3));
    const during = await frameTime(60);
    const cs = await ev(() => ({ ...window.__NH.grand.crowd.stats }));
    await ev(() => { window.__NH.debugCam = null; });
    log(`frame time, lite build, software GPU, Low: before ${JSON.stringify(before)} ms; with the twenty-four on screen ${JSON.stringify(during)} ms; crowd ${JSON.stringify(cs)}`);
    if (during.mean > before.mean * 1.6 + 6) fail(`the crowd costs too much: ${before.mean} -> ${during.mean} ms`);
    await shot(`grand_${id}_gather`, camOn(door, 21, 7.5, 0.3));
    // the parts by script, with one failure at the doors and a retry
    const run = (o) => ev((o) => {
        const g = window.__NH, M = g.missions, seen = [];
        let last = null;
        for (let r = 0; r < 500 && M.current && !M.current.failed; r++) {
            const s = M.current.o;
            if (s && s !== last) { last = s; seen.push(s.def.type); if (o.stopAt && s.def.type === o.stopAt) return { stopped: s.def.type, seen }; }
            M.auto();
            for (let k = 0; k < 12; k++) { g.frame(); if (!M.current) break; }
        }
        const c = M.current;
        return { seen, done: !c, failed: !!(c && c.failed), at: c && c.o ? `${c.o.def.type}: ${c.note}` : null, res: M.lastResult };
    }, o);
    let r = await run({ stopAt: 'gprize' });
    log(`to the big moment: ${r.seen.join(' ')}`);
    if (r.stopped !== 'gprize') throw new Error(`did not reach the big moment: ${r.at}`);
    // the big moment: E at the case, the camera round it
    const mo = await ev(() => { const g = window.__NH, M = g.missions, m = M.current; for (let k = 0; k < 4 && !m.o.doing; k++) { M.auto(); for (let j = 0; j < 4; j++) g.frame(); } for (let j = 0; j < 20; j++) g.frame(); const c = g.crimes.action; return { doing: !!m.o.doing, bar: c ? c.label : null, prize: m.points.hallPrize }; });
    log(`the big moment: lifting ${mo.doing}, bar "${mo.bar}"`);
    if (!mo.doing) fail('the lift at the case did not start');
    await shot(`grand_${id}_moment`, null);
    r = await run({ stopAt: 'ghold' });
    log(`then: ${r.seen.join(' ')}`);
    if (r.stopped !== 'ghold') throw new Error(`did not reach the doors: ${r.at}`);
    // one failure, then the retry from the checkpoint
    const fr = await ev(() => { const g = window.__NH, M = g.missions, m = M.current; const i = m.i; M.fail('Test: the doors fell'); const failed = !!m.failed, shown = M.screens.endShown; M.screens.endAct('retry'); return { i, failed, shown, back: M.current === m && !m.failed && m.i === i && m.o.def.type === 'ghold', crowd: g.grand.crowd.list.length }; });
    log(`failure and retry: ${JSON.stringify(fr)}`);
    if (!fr.failed || !fr.back) fail(`the failure and the retry from the checkpoint did not work: ${JSON.stringify(fr)}`);
    r = await run({ stopAt: 'lose' });
    log(`then: ${r.seen.join(' ')}${r.stopped ? '' : ` (stopped: ${r.at}; ${r.res ? r.res.why : ''})`}`);
    const sp = await ev(() => { const g = window.__NH, G = g.grand; for (let k = 0; k < 90; k++) g.frame(); return { wanted: g.police.wanted, inCar: g.mode === 'drive', decoys: (G.arrivals || []).filter((a) => a.car && g.vehicles.includes(a.car) && a.car.ai && a.car.ai.mode === 'route').length, air: G.air.phase, car: g.vehicle ? g.vehicle.group.position : null }; });
    log(`the split: ${JSON.stringify({ ...sp, car: undefined })}`);
    if (!sp.inCar || sp.wanted < 3) fail(`not in the getaway car with the police after it: ${JSON.stringify(sp)}`);
    if (sp.decoys < 3) fail(`the teams did not split up (${sp.decoys} decoy cars driving)`);
    if (sp.car) await shot(`grand_${id}_split`, { x: sp.car.x + 10, y: sp.car.y + 7, z: sp.car.z + 10, yaw: Math.atan2(-10, -10), pitch: -0.45 });
    r = await run({ stopAt: 'gfinale' });
    const moneyBefore = await ev(() => ({ me: window.__NH.money, others: window.__NH.roster.chars.map((c) => c.money) }));
    const fin = await ev(() => { const g = window.__NH, M = g.missions, m = M.current; for (let k = 0; k < 8 && !(m.o.scene > 0); k++) { M.auto(); for (let j = 0; j < 20 && !(m.o.scene > 0); j++) g.frame(); } for (let j = 0; j < 30; j++) g.frame(); const o = m.o; return { p: o.p, scene: o.scene || 0, near: g.grand.crowd.list.filter((mb) => !mb.hidden && Math.hypot(mb.x - o.p.x, mb.z - o.p.z) < 30).length }; });
    log(`the rendezvous: ${fin.near} of the twenty there, scene ${fin.scene > 0}`);
    if (fin.near < 18) fail(`only ${fin.near} of the twenty at the rendezvous`);
    await shot(`grand_${id}_finale`, null);
    r = await run({});
    log(`the end: ${r.done ? 'passed' : `NOT finished at ${r.at}`}; ${r.res && r.res.lines ? r.res.lines.join(' | ') : ''}`);
    if (!r.done || !r.res || !r.res.pass) fail(`not passed: ${r.at}`);
    const after = await ev((id) => { const g = window.__NH, M = g.missions; const w = M.state.grandWallets || {}; return { done: M.isDone(id), me: g.money, others: g.roster.chars.map((c) => c.money), wallets: Object.keys(w).length, hall: Object.values(g.grand.halls).some((h) => h.group.visible), crowd: g.grand.crowd.list.length }; }, id);
    log(`after: ${JSON.stringify({ ...after })}; money before ${JSON.stringify(moneyBefore)}`);
    if (!after.done) fail('not marked done');
    if (after.wallets !== 20) fail(`the twenty from other cities did not get their shares (${after.wallets})`);
    if (after.me - moneyBefore.me < usd('reward', 1000000)) fail(`the player's share is too small: ${after.me - moneyBefore.me}`);
    if (after.hall || after.crowd) fail('the hall or the crowd was left behind');
    // the save: done, the wallets, kept over a save and a load
    const sv = await ev((id) => { const g = window.__NH; g.save('slot7', true); const ok = g.saveOk; g.startGame(false); g.startGame(true, 'slot7'); const M = g.missions; return { ok, done: M.isDone(id), wallets: Object.keys(M.state.grandWallets || {}).length }; }, id);
    log(`save and load: ${JSON.stringify(sv)}`);
    if (!sv.ok || !sv.done || sv.wallets !== 20) fail(`not kept over a save: ${JSON.stringify(sv)}`);
} catch (e) { fail(`the test itself: ${String(e.message || e).split('\n')[0]}`); }
await o.browser.close();
clearTimeout(deadline);
for (const e of o.errors.slice(0, 10)) fail(`page: ${e}`);
log(code ? 'FAILED' : 'passed');
process.exit(code);
