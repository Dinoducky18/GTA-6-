// Round 31 (multiplayer): three copies of the game in three headless browsers on this machine (Light hosting, Mini and
// lite joining), finding each other by a ROOM CODE through a small tracker in this test (web/test/lib/faketracker.mjs:
// no public tracker, no STUN), over a line with a simulated delay, jitter and loss (every data channel's send() is held
// back in the page: NETSIM below). Proves, through the game's own screens and code:
//   1  no network use before Host or Join
//   2  three players by one room code; the session clock (each joiner's idea of the host's clock, checked against the
//      real one); the connection bars on screen
//   3  smoothness: the host drives; one joiner draws the host's car with round 31's smoothing, the other with round 30's
//      (window.__NH_MP_SMOOTH = 'r30'): how far each drawn car is from the road the real car took, and how often it
//      jumps back (snaps), on the same line at the same time
//   4  shared traffic: near the host, the joiners show the host's traffic cars, where the host has them
//   5  the lobby: ready and car choice reach the host; the host starts a race: everyone on a grid, the same GO moment;
//      a joiner off their grid place is put back by the host (a correction, eased in); a checkpoint really passed is
//      accepted by the host's lag-compensated check, a false claim from far away is refused
//   6  a dropped connection: the line of one joiner is cut until the host drops them; they come back by themselves with
//      the room code, in their own place (same number)
//   7  the host leaves: the first joiner becomes the host on the same room code, the other comes back to them
//   8  join in progress: the old host joins the new host's session while a co-op taxi job is running, and is in it
// and no page error, no web request, no WebSocket but the test's tracker.
//
//   timeout 2400 node web/test/r31multiplayer.mjs
//   (NH_HTML_A, NH_HTML_B, NH_HTML_C: the three builds; default Light, Mini, lite from web/dist; NH_LAT=one-way ms)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';
import { fakeTracker } from './lib/faketracker.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = (f) => path.join(here, '..', 'dist', f);
const FILES = [process.env.NH_HTML_A || dist('SBS-SandboxSimulator-Light.html'), process.env.NH_HTML_B || dist('SBS-SandboxSimulator-Mini.html'), process.env.NH_HTML_C || dist('SBS-SandboxSimulator-lite.html')].map((f) => path.resolve(f));
for (const f of FILES) if (!fs.existsSync(f)) { console.error(`${f} is missing`); process.exit(2); }
const SHOTS = path.join(here, 'shots', 'r31multiplayer');
fs.mkdirSync(SHOTS, { recursive: true });
const LAT = Number(process.env.NH_LAT || 75), JIT = Number(process.env.NH_JIT || 25), LOSS = Number(process.env.NH_LOSS || 0.03);
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[r31mp] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the line: each data channel's send() held back LAT +- JIT ms, LOSS of the fast channel's messages lost; the reliable
// channel keeps its order (as SCTP would); cut: nothing goes out at all
const NETSIM = ([lat, jit, loss]) => {
    window.__netsim = { on: false, lat, jit, loss, cut: false, sent: 0, lost: 0 };
    window.__net = { rtc: 0, ws: [] };
    const R = window.RTCPeerConnection;
    if (R) window.RTCPeerConnection = new Proxy(R, { construct(t, a) { window.__net.rtc++; return Reflect.construct(t, a); } });
    const S = window.WebSocket;
    if (S) window.WebSocket = new Proxy(S, { construct(t, a) { window.__net.ws.push(String(a[0])); return Reflect.construct(t, a); } });
    const D = window.RTCDataChannel;
    if (!D) return;
    const send = D.prototype.send;
    D.prototype.send = function (d) {
        const N = window.__netsim;
        if (!N.on) return send.call(this, d);
        if (N.cut) { N.lost++; return; }
        const fast = this.label === 'u';
        if (fast && Math.random() < N.loss) { N.lost++; return; }
        let delay = N.lat + (Math.random() * 2 - 1) * N.jit;
        if (!fast) { const now = performance.now(); this.__t = Math.max(this.__t || 0, now + delay); delay = this.__t - now; }
        N.sent++;
        setTimeout(() => { try { if (this.readyState === 'open') send.call(this, d); } catch (e) { /* closed */ } }, delay);
    };
};
// the auto-pilot (as r30multiplayer.mjs): follow the road at about 40 km/h
const PILOT = () => {
    const g = window.__NH;
    if (window.__pilot) return;
    window.__pilot = 'off';
    const poll = g.input.poll.bind(g.input);
    g.input.poll = () => {
        poll();
        const s = g.input.state, mode = window.__pilot, v = g.vehicle;
        if (mode !== 'drive' || !v || g.state !== 'playing' || !v.pos) return;
        const f = v.forward(new v.pos.constructor());
        const near = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 200);
        let steer = 0;
        if (near) {
            const e = near.edge, P = g.world.plan.nodes[e.a], Q = g.world.plan.nodes[e.b];
            let dx = Q.x - P.x, dz = Q.z - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
            if (dx * f.x + dz * f.z < 0) { dx = -dx; dz = -dz; }
            const t = ((v.pos.x - P.x) * (Q.x - P.x) + (v.pos.z - P.z) * (Q.z - P.z)) / (l * l);
            const px = P.x + (Q.x - P.x) * t + dx * 25, pz = P.z + (Q.z - P.z) * t + dz * 25;
            steer = Math.max(-1, Math.min(1, -(f.x * (pz - v.pos.z) - f.z * (px - v.pos.x)) * 0.08));
        }
        s.throttle = v.speed < 11 ? 1 : 0.25; s.brake = 0; s.steer = steer; s.handbrake = 0;
    };
};
// records, every frame of the game: this page's own car (rec 'self') or the host's car as drawn here (rec 'host')
const RECORD = () => {
    const g = window.__NH, mp = g.mp;
    if (window.__rec) return;
    window.__rec = { self: [], host: [], on: false };
    const up = mp.update.bind(mp);
    mp.update = (dt) => {
        up(dt);
        const R = window.__rec;
        if (!R.on) return;
        const t = Date.now();
        const v = g.mode === 'drive' ? g.vehicle : null;
        if (v) R.self.push([t, v.group.position.x, v.group.position.z]);
        const H = mp.remotes.get(0);
        if (H && H.has && H.car && H.s.mode === 1) R.host.push([t, H.car.group.position.x, H.car.group.position.z]);
    };
};

const tracker = await fakeTracker();
const browsers = [];
async function open(html, name, smooth) {
    const b = await playwright.chromium.launch({ args: ARGS }); browsers.push(b);
    const page = await b.newPage({ viewport: { width: 960, height: 540 } });
    const P = { page, name, errors: [], requests: [] };
    page.on('pageerror', (e) => { P.errors.push(e.message); console.log(`[r31mp] ${name} page error: ${e.message}`); });
    page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob|about|chrome-extension):/.test(u)) P.requests.push(u); });
    await page.addInitScript(SEED, seedFor('low', { resScale: 0.5, traffic: 0.4, people: 0.3, mpTrackers: [tracker.url], mpStun: false }));
    await page.addInitScript(NETSIM, [LAT, JIT, LOSS]);
    if (smooth) await page.addInitScript((s) => { window.__NH_MP_SMOOTH = s; }, smooth);
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    P.ed = await page.evaluate(() => window.__NH_EDITION);
    return P;
}
const ev = (P, fn, a) => P.page.evaluate(fn, a);
const gameWait = (P, s) => ev(P, (s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 50); }), s);
async function until(P, fn, arg, ms = 60000, what = '') {
    try { await P.page.waitForFunction(fn, arg, { timeout: ms, polling: 250 }); return true; } catch (e) { console.log(`[r31mp] waited ${ms / 1000} s for ${what || 'a condition'} on ${P.name}`); return false; }
}
async function shot(P, file) { await P.page.screenshot({ path: path.join(SHOTS, file) }); console.log(`[r31mp] picture ${file}`); }
const openMp = (P) => ev(P, () => { const g = window.__NH; if (g.state === 'playing') g.pause(); if (!document.querySelector('#mp:not(.hidden)')) document.querySelector('#pausemenu [data-act="mp"]').click(); });
const closeMp = (P) => ev(P, () => { const g = window.__NH; if (document.querySelector('#mp:not(.hidden)')) g.ui.pop(); if (g.state !== 'playing') g.resume(); });
async function joinRoom(P, nick, room) {
    await openMp(P);
    await P.page.fill('#mpnick', nick);
    await P.page.click('#mp button:has-text("Join a session")');
    await P.page.fill('#mproom', room);
    await P.page.click('#mp button:has-text("Join room")');
}
const info = (P) => ev(P, () => { const mp = window.__NH.mp, S = mp.session; return S ? { role: S.role, me: S.me, count: S.count, nicks: [...S.players.values()].map((p) => `${p.id}:${p.nick}`).join(' '), status: mp.statusText } : { role: null, status: mp.statusText }; });

let A, B, C;
try {
    [A, B, C] = await Promise.all([open(FILES[0], 'host', null), open(FILES[1], 'joiner B', null), open(FILES[2], 'joiner C', 'r30')]);
    console.log(`[r31mp] host ${A.ed}, joiner B ${B.ed} (round 31 smoothing), joiner C ${C.ed} (round 30 smoothing, for comparison); line ${LAT} +- ${JIT} ms each way, ${Math.round(LOSS * 100)} % of the fast channel lost`);
    for (const P of [A, B, C]) { await ev(P, PILOT); await ev(P, () => document.getElementById('btn-play').click()); }
    for (const P of [A, B, C]) await until(P, () => window.__NH.state === 'playing', null, 300000, 'play');
    for (const P of [A, B, C]) await ev(P, RECORD);
    // the multiplayer pack's real circuits and liveries, given to each game as its pack loader gives them (the packs
    // container is not on this branch: assets/packs.js is its stand-in)
    const packData = (f) => JSON.parse(fs.readFileSync(path.join(here, '..', 'tools', 'packs', 'mpdata', f), 'utf8'));
    const liveries = packData('liveries.json').liveries, racesMini = packData('races/miami_mini.json').races, racesMiami = packData('races/miami.json').races;
    for (const P of [A, B, C]) await ev(P, ([L, RM, R, mini]) => { const mp = window.__NH.mp; mp.pack.liveries = L; mp.pack.racesMini = RM; mp.pack.races = mini ? [] : R; }, [liveries, racesMini, racesMiami, P.ed === 'mini']);
    await Promise.all([gameWait(A, 2), gameWait(B, 2), gameWait(C, 2)]);

    // ---- 1
    for (const P of [A, B, C]) { const n = await ev(P, () => window.__net); check(n.rtc === 0 && n.ws.length === 0 && P.requests.length === 0, `${P.name}: no network use before Host or Join`); }
    for (const P of [A, B, C]) await ev(P, () => { window.__netsim.on = true; });

    // ---- 2: one room code, three players
    await openMp(A);
    await A.page.fill('#mpnick', 'Sky');
    await A.page.click('#mp button:has-text("Host a session")');
    const room = await ev(A, () => window.__NH.mp.roomCode);
    check(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(room || ''), 'host: a room code', room);
    await A.page.waitForTimeout(1500);
    let t0 = Date.now();
    await joinRoom(B, 'Comet', room);
    const inB = await until(B, () => window.__NH.mp.session && window.__NH.mp.session.me > 0, null, 90000, 'B in');
    check(inB, 'B (Mini) in by the room code', `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    t0 = Date.now();
    await joinRoom(C, 'Nova', room);
    const inC = await until(C, () => window.__NH.mp.session && window.__NH.mp.session.me > 0, null, 90000, 'C in');
    check(inC, 'C in by the room code', `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (!inB || !inC) throw new Error('not connected');
    check(await until(A, () => window.__NH.mp.session.count === 3, null, 20000, 'three'), 'host: three players');
    const idB = (await info(B)).me, idC = (await info(C)).me;
    for (const P of [A, B, C]) await closeMp(P);
    // all three near each other, in their cars, on a street (side by side, a lane apart)
    const a0 = await ev(A, () => { const g = window.__NH, v = g.vehicle, nr = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 300); const s = g.laneSpot(nr.edge, 0.5); v.place(s.x, g.world.groundAt(s.x, s.z, s.y + 1), s.z, s.yaw); v.vel.set(0, 0, 0); return { x: s.x, z: s.z, yaw: s.yaw }; });
    for (const [P, k] of [[B, -1], [C, -2]]) await ev(P, ([a, k]) => { const g = window.__NH, v = g.vehicle; const x = a.x - Math.sin(a.yaw) * 12 * -k, z = a.z - Math.cos(a.yaw) * 12 * -k; v.place(x, g.world.groundAt(x, z), z, a.yaw); v.vel.set(0, 0, 0); }, [a0, k]);
    await Promise.all([gameWait(A, 3), gameWait(B, 3), gameWait(C, 3)]);
    // the clock: each joiner's host clock against the host's real one (the three pages share this machine's Date)
    const hostOff = await ev(A, () => Date.now() - performance.now());
    for (const P of [B, C]) {
        const r = await ev(P, () => { const S = window.__NH.mp.session; return { ok: S.clock.ok, host: S.hostNow(performance.now()), date: Date.now(), rtt: S.clock.rtt }; });
        const err = Math.abs(r.host + hostOff - r.date);
        // (within 40 ms, or a tenth of the round trip: these pages answer only between their slow frames, so the round
        // trip here is often 400-800 ms; half a round trip is what an unsynchronised clock would be off by)
        check(r.ok && err < Math.max(40, r.rtt * 0.1), `${P.name}: the session clock`, `${err.toFixed(1)} ms off the host's, round trip ${r.rtt.toFixed(0)} ms (unsynchronised: about ${(r.rtt / 2).toFixed(0)} ms)`);
    }
    const bars = await ev(B, () => { const e = document.getElementById('mpnet'); return e && e.style.display !== 'none' ? { text: e.textContent, on: e.querySelectorAll('i.on').length, q: window.__NH.mp.netQ } : null; });
    check(!!bars && bars.on >= 1, 'B: the connection bars on screen', bars && `${bars.text}, ${bars.on} bars: ${bars.q && bars.q.text}`);
    await shot(B, '01-joiner-connection-bars.png');

    // ---- 3: smoothness, the host driving. Twice: first B draws with round 31's smoothing and C with round 30's, then the
    // other way round, so each page (Mini and lite) is measured both ways on the same line
    const measure = (recA, rec) => {
        // the host's real path, densified, with its length along the road (arc, metres)
        const path = [];
        for (let i = 1; i < recA.length; i++) { const [, x0, z0] = recA[i - 1], [, x1, z1] = recA[i]; for (let k = 0; k < 8; k++) path.push([x0 + (x1 - x0) * k / 8, z0 + (z1 - z0) * k / 8]); }
        const arc = [0];
        for (let i = 1; i < path.length; i++) arc.push(arc[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
        let off = 0, n = 0, back = 0, worst = 0, prevS = null;
        const offs = [];
        for (const [, x, z] of rec) {
            let best = 1e9, bi = 0;
            for (let i = 0; i < path.length; i++) { const d = Math.hypot(path[i][0] - x, path[i][1] - z); if (d < best) { best = d; bi = i; } }
            if (!path.length) break;
            offs.push(best); off += best; n++;
            // a snap back: the drawn car went back along the road by more than 0.25 m from one frame to the next
            const s = arc[bi];
            if (prevS !== null && s < prevS - 0.25) back++;
            prevS = s;
            worst = Math.max(worst, best);
        }
        offs.sort((a, b) => a - b);
        return { n, off: n ? off / n : 0, p95: n ? offs[Math.floor(n * 0.95)] : 0, back, worst };
    };
    const rows = [];
    for (const [phase, newOn] of [[1, B], [2, C]]) {
        if (phase === 2) {
            // swap: B now draws the host with round 30's smoothing, C with round 31's (the host's figure made again)
            for (const [P, sm] of [[B, 'r30'], [C, '']]) await ev(P, (sm) => { window.__NH_MP_SMOOTH = sm; const mp = window.__NH.mp, p = mp.session.players.get(0); mp.removeRemote(0); mp.remote(p); }, sm);
            await ev(A, () => { const g = window.__NH, v = g.vehicle, nr = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 300); const s = g.laneSpot(nr.edge, 0.5); v.place(s.x, g.world.groundAt(s.x, s.z, s.y + 1), s.z, s.yaw); v.vel.set(0, 0, 0); v.controls.brake = 0; });
            await Promise.all([gameWait(A, 2), gameWait(B, 2), gameWait(C, 2)]);
        }
        for (const P of [A, B, C]) await ev(P, () => { window.__rec.self.length = 0; window.__rec.host.length = 0; window.__rec.on = true; });
        await ev(A, () => { window.__pilot = 'drive'; });
        await gameWait(A, 10);
        await ev(A, () => { window.__pilot = 'off'; const v = window.__NH.vehicle; v.controls.brake = 1; });
        await sleep(1500);
        const recA = await ev(A, () => window.__rec.self), recB = await ev(B, () => window.__rec.host), recC = await ev(C, () => window.__rec.host);
        for (const P of [A, B, C]) await ev(P, () => { window.__rec.on = false; });
        const moved = recA.length > 1 ? Math.hypot(recA[recA.length - 1][1] - recA[0][1], recA[recA.length - 1][2] - recA[0][2]) : 0;
        console.log(`[r31mp] (phase ${phase}) the host drove ${moved.toFixed(1)} m (${recA.length} host frames)`);
        rows.push({ who: `B (${B.ed})`, smooth: newOn === B ? 31 : 30, ...measure(recA, recB), moved });
        rows.push({ who: `C (${C.ed})`, smooth: newOn === C ? 31 : 30, ...measure(recA, recC), moved });
        if (phase === 1) check(moved > 10 && rows[0].n > 10, 'the joiners watch the host drive', `${moved.toFixed(1)} m`);
    }
    console.log('[r31mp]   | page | smoothing | frames | off the real road, mean | 95 % | worst | snapped back (frames) |');
    for (const r of rows) console.log(`[r31mp]   | ${r.who} | round ${r.smooth} | ${r.n} | ${r.off.toFixed(2)} m | ${r.p95.toFixed(2)} m | ${r.worst.toFixed(2)} m | ${r.back} |`);
    const r31 = rows.filter((r) => r.smooth === 31), r30 = rows.filter((r) => r.smooth === 30);
    const sum = (L, k) => L.reduce((a, r) => a + r[k], 0);
    check(Math.max(...r31.map((r) => r.p95)) < 2.5, 'round 31: the drawn car keeps to the road the real car took', `95 % within ${Math.max(...r31.map((r) => r.p95)).toFixed(2)} m`);
    console.log(`[r31mp] snapped back: round 30 ${sum(r30, 'back')} times in ${sum(r30, 'n')} frames, round 31 ${sum(r31, 'back')} times in ${sum(r31, 'n')} frames`);
    await ev(C, () => { window.__NH_MP_SMOOTH = ''; });
    await shot(B, '02-joiner-watches-host-drive.png');

    // ---- 4: shared traffic
    const tA = await ev(A, () => window.__NH.traffic.agents.filter((a) => !a.mirror).length);
    const tB = await ev(B, () => { const mp = window.__NH.mp; return { mirrors: mp.shared.count, made: mp.shared.stats.made, agents: window.__NH.traffic.agents.length, own: window.__NH.traffic.agents.filter((a) => !a.mirror).length }; });
    const tC = await ev(C, () => { const mp = window.__NH.mp; return { mirrors: mp.shared.count, made: mp.shared.stats.made }; });
    check(tB.made > 0 && tC.made > 0, 'joiners near the host show the host\'s traffic', `host has ${tA} cars; B shows ${tB.mirrors} of them (${tB.own} of its own left), C ${tC.mirrors}`);
    // one shared car: where B draws it against where the host has it (allowing for the delay: within 8 m)
    const pairs = await ev(B, () => [...window.__NH.mp.shared.mirrors.entries()].filter(([, M]) => M.agent).slice(0, 6).map(([id, M]) => [id, M.agent.x, M.agent.z]));
    const real = await ev(A, () => Object.fromEntries(window.__NH.traffic.agents.map((a) => [256 + (a.id % 65000), [a.x, a.z, a.v]])));
    const errs = pairs.filter(([id]) => real[id]).map(([id, x, z]) => Math.hypot(real[id][0] - x, real[id][1] - z));
    check(errs.length > 0 && Math.max(...errs) < 10, 'a shared car is drawn where the host has it', errs.map((e) => e.toFixed(1)).join(', ') + ' m');
    await shot(B, '03-joiner-shared-traffic.png');

    // ---- 5: the lobby and a race
    await openMp(B);
    await B.page.selectOption('#mpcar', { index: 1 }).catch(() => {});
    await B.page.click('#mp button:has-text("I am ready")');
    await closeMp(B);
    await openMp(C);
    await C.page.click('#mp button:has-text("I am ready")');
    await closeMp(C);
    check(await until(A, () => { const S = window.__NH.mp.session; return [...S.players.values()].filter((p) => p.id !== 0).every((p) => S.lobby.get(p.id) && S.lobby.get(p.id).ready); }, null, 20000, 'ready'), 'the host sees both joiners ready');
    const carB = await ev(A, (id) => window.__NH.mp.session.lobby.get(id).car, idB);
    await openMp(A);
    await A.page.click('#mp button:has-text("I am ready")');
    await shot(A, '04-host-lobby.png');
    const opts = await A.page.$$eval('#mprace option', (o) => o.map((x) => x.value));
    check(opts.includes('300') && opts.includes('100'), 'the lobby offers the pack\'s circuits beside the game\'s races', `${opts.length} races`);
    await A.page.selectOption('#mprace', '300');
    await A.page.click('#mp button:has-text("Start race")');
    for (const P of [A, B, C]) await ev(P, () => { const g = window.__NH; if (document.querySelector('#mp:not(.hidden)')) g.ui.pop(); if (g.state !== 'playing') g.resume(); });
    const started = await Promise.all([A, B, C].map((P) => until(P, () => { const R = window.__NH.mp.modes.race; return R && !R.watching; }, null, 20000, 'the race')));
    const rinfo = await Promise.all([A, B, C].map((P) => ev(P, () => { const R = window.__NH.mp.modes.race, v = window.__NH.vehicle; return R && R.race ? `${R.race.name}, ${R.race.checkpoints.length} gates, paint ${v && v.opts ? (v.opts.paint >>> 0).toString(16) : '?'}` : 'none'; })));
    check(started.every(Boolean), 'everyone is on the grid for a pack circuit, in team colours', `${rinfo.join(' | ')}; B chose ${carB}`);
    // C drives off its grid place before the host looks: the host puts it back
    await ev(C, () => { const v = window.__NH.vehicle; v.place(v.pos.x + 9, v.pos.y, v.pos.z + 3, v.yaw); });
    const fixed = await until(C, () => (window.__NH.mp.modes.fixesGot || 0) > 0 && !window.__NH.mp.modes.fixing, null, 20000, 'the correction');
    const slotC = await ev(C, () => { const M = window.__NH.mp.modes, s = M.race.slot, p = window.__NH.vehicle.group.position; return Math.hypot(p.x - s[1], p.z - s[2]); });
    check(fixed && slotC < 3, 'C, off its grid place, is put back by the host (eased in)', `${slotC.toFixed(2)} m from its place`);
    // the same GO moment on every screen: each page notes when its race clock passes 0
    const go = await Promise.all([A, B, C].map((P) => ev(P, () => new Promise((res) => { const iv = setInterval(() => { const c = window.__NH.activities.current; if (c && c.kind === 'race' && c.time >= 0) { clearInterval(iv); res({ date: Date.now(), at: window.__NH.mp.modes.race.at, host: window.__NH.mp.session.hostNow(performance.now()) }); } }, 10); setTimeout(() => { clearInterval(iv); res(null); }, 30000); }))));
    const ats = go.map((g) => g && g.at), dates = go.map((g) => g && g.date);
    check(go.every(Boolean) && new Set(ats).size === 1, 'one GO moment for all (the host\'s clock)', go.every(Boolean) ? `seen on the three screens within ${(Math.max(...dates) - Math.min(...dates))} ms of each other (frames here take 100-300 ms)` : 'not seen');
    await shot(B, '05-joiner-race-go.png');
    // a checkpoint really passed by B: through the gate at speed
    await ev(B, () => { const g = window.__NH, c = g.activities.current, cp = c.race.checkpoints[0], v = g.vehicle, p = v.group.position; const dx = cp.x - p.x, dz = cp.z - p.z, l = Math.hypot(dx, dz) || 1; const x = cp.x - dx / l * 14, z = cp.z - dz / l * 14, yaw = Math.atan2(dx, dz); v.place(x, g.world.groundAt(x, z), z, yaw); v.vel.set(dx / l * 14, 0, dz / l * 14); });
    const passed = await until(B, () => window.__NH.mp.modes.race && window.__NH.mp.modes.race.cpSent >= 0, null, 20000, 'B through the gate');
    const okB = await until(A, () => (window.__NH.mp.modes.accepted || 0) >= 1, null, 15000, 'the host accepts');
    // a false claim from C, far from the gate
    await ev(C, () => { const S = window.__NH.mp.session; S.claim({ t: 'cp', i: 0, at: Math.round(S.hostNow(performance.now())) }); });
    const refused = await until(A, () => (window.__NH.mp.modes.refused || 0) >= 1, null, 15000, 'the host refuses');
    const lc = await ev(A, () => ({ acc: window.__NH.mp.modes.accepted, ref: window.__NH.mp.modes.refused, why: window.__NH.mp.modes.lastRefusal, res: window.__NH.mp.modes.results }));
    check(passed && okB, 'B passes checkpoint 1: the host accepts it (checked where B was at that moment)', `accepted ${lc.acc}`);
    check(refused, 'a claim from C far from the gate is refused', lc.why ? `${lc.why.why}, ${lc.why.d.toFixed(0)} m from the gate` : '');
    const standB = await until(B, () => { const r = window.__NH.mp.modes.results; return r && r.some((x) => x[2] >= 1); }, null, 15000, 'standings');
    check(standB, 'B sees the standings');
    await shot(B, '06-joiner-standings.png');
    await ev(A, () => window.__NH.mp.modes.start('free'));
    await until(B, () => !window.__NH.mp.modes.race, null, 15000, 'free roam');

    // ---- 6: B's line is cut until the host drops B; B comes back by itself
    t0 = Date.now();
    await ev(B, () => { window.__netsim.cut = true; });
    const dropped = await until(A, (id) => !window.__NH.mp.session.players.has(id), idB, 40000, 'the host drops B');
    await ev(B, () => { window.__netsim.cut = false; });
    check(dropped, 'the host drops B when B\'s line is cut', `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const back = await until(B, () => { const S = window.__NH.mp.session; return S && S.me > 0 && S.role === 'join' && !window.__NH.mp.rejoin; }, null, 90000, 'B back');
    const bi = await info(B);
    check(back && bi.me === idB, 'B comes back by itself, in its own place', `${((Date.now() - t0) / 1000).toFixed(1)} s after the cut, number ${bi.me} (was ${idB}): ${bi.status}`);
    await until(A, () => window.__NH.mp.session.count === 3, null, 20000, 'three again');
    await shot(A, '07-host-after-b-back.png');

    // ---- 7: the host leaves; B (the first to join) becomes the host, C comes back to B
    t0 = Date.now();
    await ev(A, () => window.__NH.mp.leave());
    const bHost = await until(B, () => { const S = window.__NH.mp.session; return S && S.role === 'host'; }, null, 30000, 'B the host');
    const cBack = await until(C, () => { const S = window.__NH.mp.session; return S && S.me > 0 && [...S.players.values()].some((p) => p.id === 0 && p.nick === 'Comet'); }, null, 120000, 'C with B');
    const bi2 = await info(B), ci2 = await info(C);
    check(bHost && cBack, 'the host left: B is the new host on the same room code, C is back with B', `${((Date.now() - t0) / 1000).toFixed(1)} s; B: ${bi2.nicks}; C: ${ci2.nicks}`);
    check(await ev(B, (r) => window.__NH.mp.roomCode === r, room), 'the same room code');
    await shot(C, '08-joiner-after-new-host.png');

    // ---- 8: join in progress: a co-op job runs; the old host joins the new host's session and is in the job
    await ev(B, () => window.__NH.mp.modes.start('coop'));
    await until(C, () => !!window.__NH.mp.modes.coop, null, 15000, 'the job on C');
    await joinRoom(A, 'Sky', room);
    const inA = await until(A, () => window.__NH.mp.session && window.__NH.mp.session.me > 0, null, 90000, 'A in');
    await closeMp(A);
    const jobA = await until(A, () => { const c = window.__NH.activities.current; return !!window.__NH.mp.modes.coop && !!c && (c.job === 'taxi' || c.kind === 'taxi'); }, null, 30000, 'the job on A');
    const acts = await Promise.all([A, B, C].map((P) => ev(P, () => { const c = window.__NH.activities.current; return c ? (c.job || c.kind) : 'none'; })));
    check(inA && jobA, 'join in progress: the old host joins and is in the running co-op taxi job', `activities: ${acts.join(', ')}`);
    check(acts.every((a) => a === 'taxi'), 'all three are on the co-op taxi shift');
    await shot(A, '09-join-in-progress-coop.png');

    // what multiplayer costs each frame, in a session (the game's own per-part timings, core/perf.js)
    for (const P of [A, B, C]) {
        const pf = await ev(P, () => { const s = window.__NH.perf.summary(); const part = (n) => { const x = s.parts.find((p) => p.name === n); return x ? x.avg : 0; }; const script = s.parts.reduce((a, p) => a + p.avg, 0); return { frames: s.frames, p50: s.p50, mp: part('multiplayer'), traffic: part('Traffic') + part('traffic visuals'), script }; });
        console.log(`[r31mp] ${P.name} (${P.ed}) cost in a session: multiplayer ${pf.mp.toFixed(2)} ms a frame of ${pf.script.toFixed(1)} ms of script (${(pf.mp / Math.max(0.01, pf.script) * 100).toFixed(1)} %), traffic ${pf.traffic.toFixed(2)} ms; frame median ${pf.p50.toFixed(0)} ms over ${pf.frames} frames`);
    }
    // the watchdogs: their cost on the network tick, and what they noticed
    for (const P of [A, B, C]) {
        const w = await ev(P, () => { const W = window.__NH.mp.watch; return W ? { ticks: W.stats.ticks, avg: W.stats.ms / Math.max(1, W.stats.ticks), max: W.stats.max, deferred: W.stats.deferred, log: W.log.map((l) => `${l.name}: ${l.note}`) } : null; });
        if (w) console.log(`[r31mp] ${P.name} watchdogs: ${(w.avg * 1000).toFixed(1)} us a network tick on average over ${w.ticks} ticks (worst ${(w.max * 1000).toFixed(0)} us, ${w.deferred} deferred); notes: ${w.log.slice(-6).join(' | ') || 'none'}`);
    }
    // the line, as measured by the game
    for (const P of [B, C]) {
        const q = await ev(P, () => { const S = window.__NH.mp.session; return S ? { rtt: S.clock.rtt, loss: S.clock.loss, q: window.__NH.mp.netQ } : null; });
        if (q) console.log(`[r31mp] ${P.name}: round trip ${q.rtt.toFixed(0)} ms, ping loss ${(q.loss * 100).toFixed(0)} %, bars ${q.q && q.q.bars} (${q.q && q.q.name})`);
    }
    const sizes = await ev(B, () => { const S = window.__NH.mp.session; return S ? S.netStats : null; });
    if (sizes) console.log(`[r31mp] B as host: ${sizes.dMsgs} updates, ${(sizes.dBytes / Math.max(1, sizes.dMsgs)).toFixed(0)} bytes each on average`);
    for (const P of [A, B, C]) {
        const ws = await ev(P, () => window.__net.ws);
        check(ws.every((u) => u === tracker.url) && P.requests.length === 0, `${P.name}: no web request, no WebSocket but the test's tracker`, [...new Set(ws)].join(' '));
    }
} catch (e) { console.log(`[r31mp] FAIL ${String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')}`); fails++; }
for (const P of [A, B, C]) if (P && P.errors.length) { console.log(`[r31mp] ${P.name} page errors: ${P.errors.slice(0, 3).join(' | ')}`); fails++; }
for (const b of browsers) await b.close();
tracker.close();
console.log(fails ? `[r31mp] FAILED (${fails})` : '[r31mp] passed');
process.exit(fails ? 1 : 0);
