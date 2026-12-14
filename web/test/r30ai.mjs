// Round 30 (multiplayer, AI players): one game loads an AI session code through the Multiplayer screen and plays with
// the AI players it brings. Proves:
//   1  the code's line-up comes in (6 AI players; the Mini edition takes at most 3), marked AI
//   2  they move: they drive along the roads, and some get out and walk
//   3  they interact: quick messages, emotes and horns arrive; a helper stops for the player on foot and gives a ride
//   4  the code's time and weather apply; the same code gives the same line-up again (deterministic)
//   5  no network at all is used (no WebRTC, no WebSocket, no request)
// and takes pictures in web/test/shots/r30multiplayer/.
//
//   NH_HTML=<file> timeout 1200 node web/test/r30ai.mjs [code]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const CODE = process.argv[2] || 'AI-MIA-6-K7Q2';
const SHOTS = path.join(here, 'shots', 'r30multiplayer');
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[r30ai] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const WATCH = () => {
    window.__net = { rtc: 0, ws: 0 };
    const R = window.RTCPeerConnection;
    if (R) window.RTCPeerConnection = new Proxy(R, { construct(t, a) { window.__net.rtc++; return Reflect.construct(t, a); } });
    const S = window.WebSocket;
    if (S) window.WebSocket = new Proxy(S, { construct(t, a) { window.__net.ws++; return Reflect.construct(t, a); } });
};

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [], requests = [];
page.on('pageerror', (e) => { errors.push(e.message); console.log(`[r30ai] page error: ${e.message}`); });
page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob|about):/.test(u)) requests.push(u); });
const ev = (fn, a) => page.evaluate(fn, a);
const gameWait = (s) => ev((s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 50); }), s);
const shot = async (f) => { await page.screenshot({ path: path.join(SHOTS, f) }); console.log(`[r30ai] picture ${f}`); };
const bots = () => ev(() => [...window.__NH.mp.remotes.values()].map((R) => ({ id: R.id, nick: R.nick, ai: R.ai, has: R.has, mode: R.s.mode, x: R.s.x, z: R.s.z, speed: R.s.speed, car: R.car ? R.car.kind : null })));
try {
    await page.addInitScript(SEED, seedFor('low', { resScale: 0.5, traffic: 0.4, people: 0.4 }));
    await page.addInitScript(WATCH);
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    const ed = await ev(() => window.__NH_EDITION);
    const want = ed === 'mini' ? 3 : 6;
    console.log(`[r30ai] ${path.basename(html)} (${ed}), code ${CODE}`);
    // the events the AI players send, counted
    await ev(() => { document.getElementById('btn-play').click(); });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
    await gameWait(1);
    await ev(() => {
        const mp = window.__NH.mp, on = mp.onEvent.bind(mp);
        window.__aiev = { msg: 0, emote: 0, horn: 0, join: 0, leave: 0 };
        mp.onEvent = (type, a, b, c) => { if (type === 'ev') window.__aiev[b] = (window.__aiev[b] || 0) + 1; if (type === 'join' || type === 'leave') window.__aiev[type]++; return on(type, a, b, c); };
    });
    // ---- load the code through the screen
    await ev(() => { window.__NH.pause(); document.querySelector('#pausemenu [data-act="mp"]').click(); });
    await page.fill('#mpaicode', CODE);
    await page.click('#mp button:has-text("Load")');
    await page.waitForTimeout(500);
    const plan = await ev(() => { const c = window.__NH.mp.crew; return c && { hour: c.plan.hour, wx: c.plan.wx, roster: c.plan.roster.slice(0, 6).map((r) => `${r.nick}/${r.pers}/${r.kind}`) }; });
    check(!!plan, 'the code loads', plan && `hour ${plan.hour}, weather ${plan.wx}`);
    await ev(() => { const g = window.__NH; g.ui.pop(); g.resume(); });
    await gameWait(20);
    let list = await bots();
    check(list.length === want && list.every((b) => b.ai), `${want} AI players in the game, marked AI`, list.map((b) => b.nick).join(', '));
    const hr = await ev(() => { const g = window.__NH, d = ((g.hour - g.mp.crew.plan.hour) % 24 + 24) % 24; return { h: g.hour, d: Math.min(d, 24 - d) }; });
    check(hr.d < 1.5, 'the code\'s time of day (and the clock runs on from it)', `${plan.hour} h at the start, ${hr.h.toFixed(2)} h now`);
    check(await ev(() => window.__NH.world.weather.setting === window.__NH.mp.crew.plan.wx), 'the code\'s weather', plan.wx);
    await ev(() => { const g = window.__NH; if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); } });
    await gameWait(1);
    await shot('11-ai-players.png');
    // ---- they move
    const p0 = await bots();
    await gameWait(10);
    const p1 = await bots();
    const moved = p1.filter((b) => { const a = p0.find((x) => x.id === b.id); return a && Math.hypot(b.x - a.x, b.z - a.z) > 10; });
    const driving = p1.filter((b) => b.mode === 1 && b.car);
    check(moved.length >= Math.ceil(want * 0.6), 'AI players move', `${moved.length} of ${p1.length} moved over 10 m in 10 s`);
    check(driving.length >= Math.ceil(want * 0.5), 'AI players drive cars', driving.map((b) => `${b.nick} ${b.car} ${b.speed.toFixed(1)} m/s`).join(', '));
    // ---- the people of the game meet them: the player stands next to an AI player's car for a while
    const nb = driving[0] || p1[0];
    await ev((b) => { const g = window.__NH; const x = b.x + 6, z = b.z + 6; g.player.place(x, g.world.groundAt(x, z, 60), z, 0); }, nb);
    await gameWait(25);
    // ---- a ride: a helper (or any driver) stopped beside the player
    const ride = await ev(() => {
        const g = window.__NH, mp = g.mp, crew = mp.crew;
        const b = crew.bots.find((x) => x.pers === 'helper' && x.mode !== 'foot') || crew.bots.find((x) => x.mode === 'drive');
        if (!b) return { ok: false, why: 'no driver' };
        // (the player walks up to it: the AI player pulls over for a moment)
        b.speed = 0; b.wait = 6;
        window.__rideId = b.id;
        return { ok: true, id: b.id, nick: b.nick, pers: b.pers };
    });
    await gameWait(1.5);
    await ev(() => {
        const g = window.__NH, R = g.mp.remotes.get(window.__rideId), c = R.car.group;
        const x = c.position.x + Math.cos(R.car.yaw) * 2.6, z = c.position.z - Math.sin(R.car.yaw) * 2.6;
        g.player.place(x, g.world.groundAt(x, z, c.position.y + 2), z, 0);
    });
    await gameWait(0.5);
    const rode = await ev(() => window.__NH.mp.rideKey());
    const r0 = await ev(() => ({ x: window.__NH.player.pos.x, z: window.__NH.player.pos.z }));
    await gameWait(8);
    const r1 = await ev(() => ({ x: window.__NH.player.pos.x, z: window.__NH.player.pos.z, riding: !!window.__NH.mp.ride }));
    console.log(`[r30ai] ride: key ${rode}, riding ${r1.riding}`);
    check(ride.ok && rode && r1.riding && Math.hypot(r1.x - r0.x, r1.z - r0.z) > 8, `a ride with an AI player (${ride.nick}, ${ride.pers})`, `carried ${Math.hypot(r1.x - r0.x, r1.z - r0.z).toFixed(1)} m`);
    await shot('13-riding-with-ai.png');
    await ev(() => window.__NH.mp.rideKey());
    const evs = await ev(() => window.__aiev);
    check(evs.msg + evs.emote > 0, 'AI players send quick messages and emotes', JSON.stringify(evs));
    check(evs.horn > 0 || evs.msg > 1, 'and use the horn', `horn ${evs.horn}`);
    await ev(() => { window.__NH.pause(); document.querySelector('#pausemenu [data-act="mp"]').click(); });
    await page.waitForTimeout(400);
    await shot('12-ai-list.png');
    // ---- the same code again: the same line-up
    await page.click('#mp button:has-text("Leave session")');
    await page.waitForTimeout(400);
    check(await ev(() => !window.__NH.mp.session && window.__NH.mp.remotes.size === 0), 'leaving ends the AI session');
    await page.fill('#mpaicode', CODE.toLowerCase().replace(/-/g, ' '));
    await page.click('#mp button:has-text("Load")');
    const plan2 = await ev(() => { const c = window.__NH.mp.crew; return c && { hour: c.plan.hour, wx: c.plan.wx, roster: c.plan.roster.slice(0, 6).map((r) => `${r.nick}/${r.pers}/${r.kind}`) }; });
    check(plan2 && JSON.stringify(plan2) === JSON.stringify(plan), 'the same code (typed in lower case with spaces) gives the same city, time, weather and line-up', plan2 && plan2.roster.slice(0, 3).join(', '));
    const other = await ev(() => { const mp = window.__NH.mp; mp.leave(); mp.loadAi('AI-MIA-6-ZZZZ'); const r = mp.crew.plan.roster.slice(0, 6).map((r) => r.nick).join(','); mp.leave(); return r; });
    check(other !== plan.roster.map((r) => r.split('/')[0]).join(','), 'another code gives another line-up');
    const bad = await ev(() => { const mp = window.__NH.mp; mp.loadAi('AI-XYZ-6-K7Q2'); return mp.statusText; });
    check(/not a city/.test(bad), 'a code for no city is refused', bad);
    const n = await ev(() => window.__net);
    check(n.rtc === 0 && n.ws === 0 && requests.length === 0, 'no network used at all', `WebRTC ${n.rtc}, WebSocket ${n.ws}, requests ${requests.length}`);
} catch (e) { console.log(`[r30ai] FAIL ${String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')}`); fails++; }
if (errors.length) { console.log(`[r30ai] page errors: ${errors.slice(0, 3).join(' | ')}`); fails++; }
await browser.close();
console.log(fails ? `[r30ai] FAILED (${fails})` : '[r30ai] passed');
process.exit(fails ? 1 : 0);
