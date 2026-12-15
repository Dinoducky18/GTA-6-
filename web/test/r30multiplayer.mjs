// Round 30 (multiplayer): two copies of the game in two separate headless browsers on this machine, connected over
// WebRTC with the invite and answer codes copied between them exactly as two players would (no server). Proves:
//   1  a game that does not use multiplayer makes no network request and creates no WebRTC connection
//   2  Host -> Invite -> Join -> answer -> Connect works through the Multiplayer screen's own buttons and boxes
//   3  each player sees the other DRIVE (the friend's car copy follows the real car) and WALK (the figure follows)
//   4  riding along: the joiner rides in the host's car and is carried with it; the host sees a passenger
//   5  quick messages and emotes arrive; the host's clock and weather reach the joiner
//   6  the host removes the joiner: both sides end cleanly; the joiner's clock and weather come back
//   7  a code from another version is refused with a clear message
// and takes pictures of the two players together in web/test/shots/r30multiplayer/.
//
//   NH_HTML=<host file> [NH_HTML_B=<joiner file>] timeout 1500 node web/test/r30multiplayer.mjs
//   (default: the lite build for both; the report runs Light as host and Mini as joiner)
//
// Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const htmlA = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
const htmlB = path.resolve(process.env.NH_HTML_B || htmlA);
for (const h of [htmlA, htmlB]) if (!fs.existsSync(h)) { console.error(`${h} is missing`); process.exit(2); }
const SHOTS = path.join(here, 'shots', 'r30multiplayer');
fs.mkdirSync(SHOTS, { recursive: true });
const W = Number(process.env.NH_W || 960), H = Number(process.env.NH_H || 540);
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];

let fails = 0;
const check = (ok, what, extra = '') => { console.log(`[r30mp] ${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// what the page does with the network, counted from the start (before the game's code runs)
const WATCH = () => {
    window.__net = { rtc: 0, ws: 0 };
    const R = window.RTCPeerConnection;
    if (R) window.RTCPeerConnection = new Proxy(R, { construct(t, a) { window.__net.rtc++; return Reflect.construct(t, a); } });
    const S = window.WebSocket;
    if (S) window.WebSocket = new Proxy(S, { construct(t, a) { window.__net.ws++; return Reflect.construct(t, a); } });
};

async function open(browser, html, name) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    const P = { page, name, errors: [], requests: [] };
    page.on('pageerror', (e) => { P.errors.push(e.message); console.log(`[r30mp] ${name} page error: ${e.message}`); });
    page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob|about|chrome-extension):/.test(u)) P.requests.push(u); });
    await page.addInitScript(SEED, seedFor('low', { resScale: 0.5, traffic: 0.4, people: 0.4 }));
    await page.addInitScript(WATCH);
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000, polling: 500 });
    P.ed = await page.evaluate(() => window.__NH_EDITION);
    return P;
}
const ev = (P, fn, a) => P.page.evaluate(fn, a);
const gameWait = (P, s) => ev(P, (s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const iv = setInterval(() => { if (g.realTime - t0 >= s) { clearInterval(iv); res(); } }, 50); }), s);
async function until(P, fn, arg, ms = 60000, what = '') {
    try { await P.page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }); return true; } catch (e) { console.log(`[r30mp] waited ${ms / 1000} s for ${what || 'a condition'} on ${P.name}`); return false; }
}
// the auto-pilot (as firstdrive.mjs): follow the road at about 40 km/h; or walk forward; or stand
const PILOT = () => {
    const g = window.__NH;
    if (window.__pilot) return;
    window.__pilot = 'off';
    const poll = g.input.poll.bind(g.input);
    g.input.poll = () => {
        poll();
        const s = g.input.state, mode = window.__pilot;
        if (mode === 'walk') { s.moveX = 0; s.moveY = 1; s.run = 0; return; }
        const v = g.vehicle;
        if (mode !== 'drive' || !v || g.state !== 'playing' || !v.pos) { if (mode === 'stop' && v) { s.throttle = 0; s.brake = 1; } return; }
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
const pilot = (P, mode) => ev(P, (m) => { window.__pilot = m; }, mode);
async function shot(P, file) { await P.page.screenshot({ path: path.join(SHOTS, file) }); console.log(`[r30mp] picture ${file}`); }
// a friend as this game sees them: { mode, x, z, carX, carZ, speed, fig } or null
const friend = (P) => ev(P, () => {
    const mp = window.__NH.mp, R = mp && [...mp.remotes.values()][0];
    if (!R || !R.has) return null;
    return { nick: R.nick, mode: R.s.mode, x: R.s.x, z: R.s.z, speed: R.s.speed, driver: R.s.driver, carX: R.car ? R.car.group.position.x : null, carZ: R.car ? R.car.group.position.z : null, kind: R.car ? R.car.kind : null, fig: !!(R.actor && R.actor.fig.visible), stale: R.s.stale, say: R.sayT > 0 ? R.say : '' };
});
const self = (P) => ev(P, () => { const g = window.__NH, v = g.mode === 'drive' ? g.vehicle : null; const p = v ? v.group.position : g.player.pos; return { mode: g.mode, x: p.x, z: p.z, kind: v ? v.kind : null, hour: g.hour, wx: g.world.weather.kind, held: g.world.weather.sim.fix }; });

const bA = await playwright.chromium.launch({ args: ARGS });
const bB = await playwright.chromium.launch({ args: ARGS });
let A, B;
try {
    [A, B] = await Promise.all([open(bA, htmlA, 'host'), open(bB, htmlB, 'joiner')]);
    console.log(`[r30mp] host: ${path.basename(htmlA)} (${A.ed}), joiner: ${path.basename(htmlB)} (${B.ed})`);
    for (const P of [A, B]) { await ev(P, PILOT); await ev(P, () => document.getElementById('btn-play').click()); }
    await until(A, () => window.__NH.state === 'playing', null, 300000, 'play');
    await until(B, () => window.__NH.state === 'playing', null, 300000, 'play');
    await Promise.all([gameWait(A, 2), gameWait(B, 2)]);

    // ---- 1: nothing on the network before multiplayer is used
    for (const P of [A, B]) {
        const n = await ev(P, () => window.__net);
        check(n.rtc === 0 && n.ws === 0 && P.requests.length === 0, `${P.name}: no network use without multiplayer`, `WebRTC ${n.rtc}, WebSocket ${n.ws}, requests ${P.requests.length}${P.requests.length ? ': ' + P.requests.slice(0, 3).join(' ') : ''}`);
    }

    // ---- 2: the screens, as a player uses them
    await ev(A, () => { window.__NH.pause(); document.querySelector('#pausemenu [data-act="mp"]').click(); });
    await A.page.fill('#mpnick', 'Sky');
    await A.page.click('#mp button:has-text("Host a session")');
    await A.page.click('#mp button:has-text("Invite a player")');
    await until(A, () => { const t = document.querySelector('#mp textarea[readonly]'); return t && t.value.startsWith('SBS'); }, null, 30000, 'the invite code');
    const invite = await A.page.$eval('#mp textarea[readonly]', (t) => t.value);
    check(/^SBS\d+-[Ii]z?-/.test(invite), 'host: an invite code', `${invite.length} characters: ${invite.slice(0, 24)}...`);
    await shot(A, '01-host-invite.png');

    await ev(B, () => { window.__NH.pause(); document.querySelector('#pausemenu [data-act="mp"]').click(); });
    await B.page.fill('#mpnick', 'Comet');
    // (7) first, a code from another version
    await B.page.click('#mp button:has-text("Join a session")');
    await B.page.fill('#mpinvite', invite.replace(/^SBS(\d+)/, (m, v) => `SBS${Number(v) + 1}`));
    await B.page.click('#mp button:has-text("Make my answer code")');
    await sleep(300);
    const verr = await B.page.$eval('#mp .mpstatus', (e) => e.textContent);
    check(/version/.test(verr) && (await ev(B, () => window.__net.rtc)) === 0, 'joiner: a code from another version is refused before any connection', verr.slice(0, 110));
    await B.page.click('#mp button:has-text("Join a session")');
    await B.page.fill('#mpinvite', invite);
    await B.page.click('#mp button:has-text("Make my answer code")');
    await until(B, () => { const t = document.querySelector('#mp textarea[readonly]'); return t && t.value.startsWith('SBS'); }, null, 30000, 'the answer code');
    const answer = await B.page.$eval('#mp textarea[readonly]', (t) => t.value);
    check(/^SBS\d+-[Aa]z?-/.test(answer), 'joiner: an answer code', `${answer.length} characters`);
    await shot(B, '02-joiner-answer.png');

    await A.page.fill('#mpanswer', answer);
    await A.page.click('#mp button:has-text("Connect")');
    const joined = await until(B, () => window.__NH.mp.session && window.__NH.mp.session.me > 0, null, 40000, 'the welcome')
        && await until(A, () => window.__NH.mp.session && window.__NH.mp.session.count === 2, null, 20000, 'the second player');
    check(joined, 'connected: host and joiner in one session');
    if (!joined) throw new Error('not connected');
    await sleep(600);
    await shot(A, '03-host-list.png');
    const names = await ev(B, () => [...window.__NH.mp.session.players.values()].map((p) => `${p.nick}/${p.ed}`).join(', '));
    check(/Sky/.test(names) && /Comet/.test(names), 'the joiner\'s list has both nicknames and editions', names);
    for (const P of [A, B]) await ev(P, () => { const g = window.__NH; g.ui.pop(); g.resume(); });

    // put the joiner's car beside the host's, facing the same way
    const a0 = await self(A);
    await ev(B, (a) => {
        const g = window.__NH, v = g.vehicle, A = a;
        const yaw = window.__hostYaw = A.yaw;
        const x = A.x + Math.cos(yaw) * 4.2, z = A.z - Math.sin(yaw) * 4.2;
        v.place(x, g.world.groundAt(x, z), z, yaw);
    }, { ...a0, yaw: await ev(A, () => window.__NH.vehicle.yaw) });
    await Promise.all([gameWait(A, 2), gameWait(B, 2)]);

    // ---- 3a: each sees the other's car
    const fa = await friend(A), fb = await friend(B), sa = await self(A), sb = await self(B);
    check(fa && fa.mode === 1 && fa.carX !== null && Math.hypot(fa.carX - sb.x, fa.carZ - sb.z) < 3, 'host sees the joiner\'s car where it is', fa && `${fa.kind}, ${Math.hypot(fa.carX - sb.x, fa.carZ - sb.z).toFixed(2)} m off`);
    check(fb && fb.mode === 1 && fb.carX !== null && Math.hypot(fb.carX - sa.x, fb.carZ - sa.z) < 3, 'joiner sees the host\'s car where it is', fb && `${fb.kind}, ${Math.hypot(fb.carX - sa.x, fb.carZ - sa.z).toFixed(2)} m off`);
    check(fa && fa.nick === 'Comet' && fb && fb.nick === 'Sky', 'nicknames on both sides');
    await shot(A, '04-host-sees-joiner-car.png');
    await shot(B, '05-joiner-sees-host-car.png');

    // ---- 3b: the host drives; the joiner sees the car move, smoothly, close behind
    await pilot(A, 'drive');
    const track = [];
    for (let i = 0; i < 10; i++) {
        await gameWait(B, 0.6);
        const [s, f] = await Promise.all([self(A), friend(B)]);
        track.push({ real: s, seen: f });
    }
    await pilot(A, 'stop');
    const moved = Math.hypot(track[9].seen.carX - track[0].seen.carX, track[9].seen.carZ - track[0].seen.carZ);
    const lag = track.map((t) => Math.hypot(t.seen.carX - t.real.x, t.seen.carZ - t.real.z));
    const maxLag = Math.max(...lag.slice(2));
    check(moved > 15, 'joiner sees the host drive', `${moved.toFixed(1)} m in 6 s of game time`);
    check(maxLag < 12, 'and close behind (interpolation delay and the time between the two pages\' reads)', `worst ${maxLag.toFixed(1)} m`);
    await shot(B, '06-joiner-watches-host-drive.png');
    await gameWait(A, 2);

    // ---- 3c: the joiner gets out and walks; the host sees the figure walk
    await ev(B, () => { const g = window.__NH; g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); });
    await gameWait(B, 1);
    await pilot(B, 'walk');
    const w0 = await friend(A);
    await gameWait(B, 3);
    const w1 = await friend(A);
    const sb2 = await self(B);
    await pilot(B, 'off');
    check(w1 && w1.mode === 0 && w1.fig, 'host sees the joiner on foot', w1 && `figure shown ${w1.fig}`);
    check(w0 && w1 && Math.hypot(w1.x - w0.x, w1.z - w0.z) > 2 && Math.hypot(w1.x - sb2.x, w1.z - sb2.z) < 4, 'host sees the joiner walk', w1 && `${Math.hypot(w1.x - w0.x, w1.z - w0.z).toFixed(1)} m walked, ${Math.hypot(w1.x - sb2.x, w1.z - sb2.z).toFixed(2)} m from the real place`);
    // the two players on foot side by side, for the picture
    await ev(A, () => { const g = window.__NH; g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); });
    await gameWait(A, 1);
    const pa = await self(A);
    await ev(B, (p) => { const g = window.__NH; const x = p.x + 2.2, z = p.z + 1.2; g.player.place(x, g.world.groundAt(x, z, 50), z, 0); }, pa);
    await gameWait(A, 2);
    const seenFoot = await friend(A), realB = await self(B);
    console.log(`[r30mp] on foot: host at ${pa.x.toFixed(1)}, ${pa.z.toFixed(1)}; joiner really at ${realB.x.toFixed(1)}, ${realB.z.toFixed(1)}; host sees the joiner at ${seenFoot && seenFoot.x.toFixed(1)}, ${seenFoot && seenFoot.z.toFixed(1)}`);
    check(seenFoot && Math.hypot(seenFoot.x - realB.x, seenFoot.z - realB.z) < 1.5, 'host sees the joiner where they stand, beside the host', seenFoot && `${Math.hypot(seenFoot.x - realB.x, seenFoot.z - realB.z).toFixed(2)} m off`);
    // (a fixed camera for the picture: 6 m off to the side of the two, looking at them)
    await ev(A, (b) => {
        const g = window.__NH, a = g.player.pos, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const cx = mx - dz * 5.5, cz = mz + dx * 5.5, cy = a.y + 1.9;
        g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(mx - cx, mz - cz), pitch: -0.12 };
    }, realB);
    await gameWait(A, 1.5);
    await shot(A, '07-two-players-on-foot.png');
    await ev(A, () => { window.__NH.debugCam = null; });

    // ---- 5: quick messages, emotes
    await ev(B, () => { const mp = window.__NH.mp; mp.toggleQuick(); });
    await shot(B, '08-quick-panel.png');
    await ev(B, () => window.__NH.mp.say(2));
    await until(A, () => { const R = [...window.__NH.mp.remotes.values()][0]; return R && R.say === 'Nice driving!' && R.sayT > 0; }, null, 10000, 'the quick message');
    check((await friend(A)).say === 'Nice driving!', 'host gets the joiner\'s quick message');
    await shot(A, '09-quick-message.png');
    await ev(B, () => window.__NH.mp.emote(0));
    check(await until(A, () => { const R = [...window.__NH.mp.remotes.values()][0]; return R && R.emote && R.emote[0] === 'Wave'; }, null, 10000, 'the emote'), 'host sees the joiner wave');

    // ---- 5b: the host's clock and weather
    await ev(A, () => { const g = window.__NH; g.hour = 20.5; g.world.weather.setting = 'rain'; g.world.weather.set('rain'); });
    const clockOk = await until(B, () => Math.abs(window.__NH.hour - 20.5) < 0.3, null, 30000, 'the host\'s clock');
    check(clockOk, 'joiner\'s clock follows the host\'s', `${(await self(B)).hour.toFixed(2)} h`);
    const wxOk = await until(B, () => window.__NH.world.weather.sim.fix === 'rain', null, 30000, 'the host\'s weather');
    const sb3 = await self(B), sa3 = await self(A);
    check(wxOk, 'joiner holds the host\'s weather', `host ${sa3.wx}, joiner holds ${sb3.held}`);

    // ---- 4: riding along: the joiner gets in the host's car, the host drives
    // (straight into the car: the animated getting-in takes seconds of slow software frames, and is not what is tested)
    // (integration round 30: the pilot let go first. Its 'stop' from 3b still held the brake, and a held brake at a standstill
    // is reverse: the car backed away from the joiner, or into a wall, before the ride began. Flaky on sbs-r30-multiplayer too.)
    await pilot(A, 'off');
    // (round 31: the flaky step. The host's car was left wherever 3c stopped it, sometimes nose to a kerb or a wall,
    // and then moved only 2-3 m in 7 s. It now starts in the lane of the nearest street, facing along it, as a car on a
    // road does. The check itself is unchanged.)
    await ev(A, () => {
        const g = window.__NH; if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); if (g.mode !== 'drive' && g.ownCar) g.enterVehicle(g.ownCar, true);
        const v = g.vehicle; v.controls.handbrake = 0; v.controls.brake = 0; v.controls.throttle = 0; v.vel.set(0, 0, 0); if (v.angVel) v.angVel.set(0, 0, 0); if (v.gear !== undefined && v.gear < 1) v.gear = 1;
        const nr = g.world.plan.nearestRoad(v.pos.x, v.pos.z, 300);
        if (nr) { const s = g.laneSpot(nr.edge, 0.5); v.place(s.x, g.world.groundAt(s.x, s.z, s.y + 1), s.z, s.yaw); v.vel.set(0, 0, 0); }
        // (and the road ahead clear for this step: a traffic car stopped in front (a queue at a light) held the host's car to
        // 0.1 m/s in some runs, the same spot where other runs drove 30 m. The traffic comes back after the step.)
        const tr = g.traffic;
        if (tr) { for (const a of tr.agents) if (Math.hypot(a.x - v.pos.x, a.z - v.pos.z) < 150) a.leave = true; window.__trafficTarget = tr.target; tr.target = () => 0; }
    });
    await gameWait(A, 1);
    const ca = await self(A);
    await ev(B, (c) => { const g = window.__NH; const x = c.x + 2.6, z = c.z + 0.5; g.player.place(x, g.world.groundAt(x, z, 50), z, 0); }, ca);
    await gameWait(B, 1.5);
    const rode = await ev(B, () => window.__NH.mp.rideKey());
    check(rode && await ev(B, () => !!window.__NH.mp.ride), 'joiner rides along in the host\'s car (F next to it)');
    await pilot(A, 'drive');
    for (let k = 0; k < 7; k++) { await gameWait(A, 1); const d = await ev(A, () => { const g = window.__NH, v = g.vehicle; if (!v) return 'no car'; const st = g.state; if (st !== 'playing') { try { while (g.ui.stack && g.ui.stack.length) g.ui.pop(); } catch (e) { /* none */ } if (g.resume) g.resume(); } let near = 1e9; for (const a of g.traffic.agents) near = Math.min(near, Math.hypot(a.x - v.pos.x, a.z - v.pos.z)); return `${v.pos.x.toFixed(1)},${v.pos.z.toFixed(1)} v=${(v.speed || 0).toFixed(1)} gear=${v.gear}, state ${st}, mode ${g.mode}, throttle ${(v.controls.throttle || 0).toFixed(1)}, nearest traffic car ${near < 1e8 ? near.toFixed(0) + ' m' : 'none'}`; }); console.log(`[r30mp] (ride) host car ${d}`); }
    await ev(A, () => { const tr = window.__NH.traffic; if (tr && window.__trafficTarget) tr.target = window.__trafficTarget; });
    const [ra, rb, fr] = await Promise.all([self(A), self(B), friend(A)]);
    await pilot(A, 'stop');
    check(Math.hypot(ra.x - rb.x, ra.z - rb.z) < 12 && Math.hypot(ra.x - ca.x, ra.z - ca.z) > 3, 'the passenger is carried with the car', `car moved ${Math.hypot(ra.x - ca.x, ra.z - ca.z).toFixed(1)} m, passenger ${Math.hypot(ra.x - rb.x, ra.z - rb.z).toFixed(1)} m from it`);
    check(fr && fr.mode === 2 && fr.driver === 0, 'host sees the joiner as its passenger');
    await shot(B, '10-joiner-riding.png');
    await gameWait(A, 1.5);
    await ev(B, () => window.__NH.mp.rideKey());
    check(await ev(B, () => !window.__NH.mp.ride && window.__NH.player.visible), 'joiner gets out (F again)');

    // ---- 6: the host removes the joiner
    await ev(A, () => window.__NH.mp.session.kick(1));
    const ended = await until(B, () => !window.__NH.mp.session, null, 15000, 'the end');
    const st = await ev(B, () => ({ status: window.__NH.mp.statusText, remotes: window.__NH.mp.remotes.size, fix: window.__NH.world.weather.sim.fix }));
    check(ended && /removed/.test(st.status) && st.remotes === 0, 'joiner: removed by the host, friends gone', st.status);
    const own = await ev(B, () => ({ setting: window.__NH.world.weather.setting, mine: window.__NH.settings.weather }));
    check(own.setting === own.mine, 'joiner: own weather setting back', `${own.setting}`);
    check(await ev(A, () => window.__NH.mp.remotes.size === 0 && window.__NH.mp.session.count === 1), 'host: the joiner is gone from the host\'s game');
    await ev(A, () => window.__NH.mp.leave());
    check(await ev(A, () => !window.__NH.mp.session), 'host: left the session');
    for (const P of [A, B]) check(P.requests.length === 0, `${P.name}: no web requests at all (WebRTC only)`, P.requests.slice(0, 2).join(' '));
} catch (e) {
    console.log(`[r30mp] FAIL ${String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')}`);
    fails++;
}
for (const P of [A, B]) if (P && P.errors.length) { console.log(`[r30mp] ${P.name} page errors: ${P.errors.slice(0, 3).join(' | ')}`); fails++; }
await bA.close(); await bB.close();
console.log(fails ? `[r30mp] FAILED (${fails})` : '[r30mp] passed');
process.exit(fails ? 1 : 0);
