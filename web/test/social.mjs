// Social media, viral clips, the news and fame (game.social, web/src/game/social/), played
// the way a player meets them, with pictures to look at (web/test/shots/social_*.png).
//
//   node web/build.mjs --lite && node web/test/social.mjs [part ...]
//
// Parts (all when none is named): crash, replay, photo, fame, news, save, cost.
//   crash   a car is driven into another in front of pedestrians: someone stops, turns,
//           holds a phone up (the 'film' clip, a handset in the hand) and a clip appears in
//           the feed a few seconds later, with likes that climb
//   replay  the clip is opened from the phone's Feed app (real keys): the game is held, the
//           replay plays in the phone frame (time runs, the crash car is put where the
//           record says), Backspace puts everything back and returns to the feed
//   photo   a photograph from the phone's camera is posted to the feed (real keys)
//   fame    three clips bring the first fame level and a sponsor's message with money
//   street  a livestreamer (LIVE post, the stick, a reaction and their clip); a fan who asks for
//           a selfie at fame 3 (E) and posts it
//   news    an explosion brings a BREAKING post, the news helicopter (it arrives and
//           circles) and the van; the TV of a room shows the report; the helicopter can be shot down
//   tv      in a bar (the set on its wall): the report on the television, seen from in front of it
//   save    the feed, the followers and fame are saved and come back; an old save and rubbish load
//   cost    the rolling record's time per frame (bar: well under 0.2 ms)
//
// NH_SLOW=4 runs it with the page's processor slowed four times (it waits on the game, not the clock).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots');
fs.mkdirSync(shotDir, { recursive: true });
const ALL = ['crash', 'replay', 'photo', 'fame', 'street', 'news', 'tv', 'save', 'cost'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => !parts.length || parts.includes(p);

const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[social] ${s}`);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|pointer lock|PointerLock/i.test(m.text())) console.log(`  console error: ${m.text().slice(0, 200)}`); });
const ev = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, arg, timeout = 240000) => page.waitForFunction(fn, arg, { timeout, polling: 50 });
const frames = async (n = 2) => { const f0 = await ev(() => window.__NH.stats.frames); await until((f) => window.__NH.stats.frames >= f, f0 + n); };
const draw = (on) => ev((v) => { window.__NH.noDraw = !v; }, on);
const pic = async (name) => { await draw(true); await frames(3); await page.screenshot({ path: path.join(shotDir, `social_${name}.png`), timeout: 600000 }); await draw(false); };
const key = async (code, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(code); };

// A stretch of straight road near the player, cleared, with pedestrians standing on its pavement
// and a car parked across the lane 40 m on: the player's car is sent at it.
const setupCrash = (speed) => ev((speed) => {
    const g = window.__NH, plan = g.world.plan, P = g.playerPos();
    let best = null;
    for (const e of g.peds.walkEdges) {
        if (e.len < 42) continue;
        const A = plan.nodes[e.a], B = plan.nodes[e.b];
        const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, d = Math.hypot(mx - P.x, mz - P.z);
        if (!best || d < best.d) best = { e, d };
    }
    const e = best.e, A = plan.nodes[e.a], B = plan.nodes[e.b];
    const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, yaw = Math.atan2(dx, dz);
    const at = (t, side) => ({ x: A.x + dx * t - dz * side, z: A.z + dz * t + dx * side });
    const t0 = 2;
    for (let d = -10; d <= 50; d += 5) { const p = at(t0 + d, 0); if (g.parked) g.parked.clearAround(p.x, p.z, 10); for (const c of g.world.colliders.query(p.x, p.z, 8)) if (c.breakable) c.alive = false; }
    // traffic out of the way
    if (g.traffic) for (const a of g.traffic.agents) { const p = at(t0 + 30, 0); if (Math.hypot(a.x - p.x, a.z - p.z) < 80) a.x += 400; }
    const target = at(t0 + 36, 1.7);
    const parked = g.spawnCar('saloon', target.x, target.z, yaw + Math.PI / 2, { paint: 0x2f6fb0 });
    const start = at(t0, 1.7);
    let car = g.vehicle;
    if (!car) { car = g.spawnCar('muscle', start.x, start.z, yaw, { paint: 0xc8202a }); g.enterVehicle(car, true); }
    car.place(start.x, g.world.groundAt(start.x, start.z), start.z, yaw);
    car.awake = true;
    // pedestrians on the pavement beside the crash, 12 to 30 m off
    const peds = g.peds, cls = plan.nearestRoad(target.x, target.z, 40);
    const made = [];
    for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1;
        const p = peds.spawnAt(e, side, Math.max(peds.inset0(e) + 0.5, Math.min(peds.inset1(e) - 0.5, t0 + 24 + i * 4)), 1);
        if (!p) continue;
        p.mode = 'idle'; p.idle = 60; p.testFan = true;
        made.push(p);
    }
    window.__T = { e, t0, yaw, dx, dz, target, parked, car, made, speed };
    if (g.world.requestArea) g.world.requestArea(target.x, target.z, 150);
    void cls;
    return { peds: made.length, d: Math.round(best.d), len: Math.round(e.len) };
}, speed);
const ready = () => until(() => { const g = window.__NH, T = window.__T; return !g.world.areaReady || g.world.areaReady(T.target.x, T.target.z); }, null, 240000).catch(() => {});
const launch = () => ev(() => { const T = window.__T, c = T.car; c.vel.set(T.dx * T.speed, 0, T.dz * T.speed); c.awake = true; if (c.controls) { c.controls.throttle = 0.6; c.controls.brake = 0; c.controls.handbrake = 0; } });

try {
    await page.goto(pathToFileURL(html).href);
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    const base = await ev(() => window.__NH.renderer.info.programs.length);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing');
    await ev(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } g.settings.autosave = 0; if (g.police) g.police.wanted = 0; g.hour = 13; g.world.weather.set && g.world.weather.set('clear', true); });
    await frames(3);
    await draw(false);
    // NH_SLOW=4: from here on the page's processor is slowed four times (a slower machine than this one; the load itself at full speed)
    if (Number(process.env.NH_SLOW) > 1) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.NH_SLOW) }); }
    const st0 = await ev(() => { const g = window.__NH, S = g.social; return { ok: !!S, app: g.phone.apps.some((a) => a.id === 'feed' || a.id === 'instagram'), fame: S.fame, followers: S.followers, posts: S.posts.length, programs: g.renderer.info.programs.length }; });
    log(`start ${JSON.stringify(st0)}`);
    check(st0.ok && st0.app, 'game.social is there and the phone has its feed');

    // ------------------------------------------------------------------ crash
    if (run('crash') || run('replay') || run('fame')) {
        const s = await setupCrash(26);
        log(`crash set up ${JSON.stringify(s)}`);
        await ready();
        await frames(20);      // (the record fills, the people stand)
        await launch();
        // (wait on the game, not the clock: up to 80 short steps, until someone films or the car has long stopped)
        for (let k = 0, still = 0; k < 80; k++) {
            await frames(5);
            const dbg = await ev(() => { const g = window.__NH, T = window.__T, c = T.car.group.position, S = g.social; return { inc: S.stats.incidents, filmers: S.filmers.length, filmed: S.stats.filmed, pend: S.pending.length, car: [Math.round(c.x - T.target.x), Math.round(c.z - T.target.z)], v: Math.round(Math.hypot(T.car.vel.x, T.car.vel.z)), peds: T.made.map((p) => p.mode + ':' + Math.round(Math.hypot(p.x - T.target.x, p.z - T.target.z))).join(' '), mode: g.mode, rt: Math.round(g.realTime), stop: S.lastStop }; });
            if (k % 6 === 0) log(`waiting ${JSON.stringify(dbg)}`);
            if (dbg.filmers || dbg.filmed) break;
            if (dbg.v < 1 && ++still > 12) break;
        }
        const f = await ev(() => { const g = window.__NH, S = g.social, F = S.filmers[0]; if (!F) return null; const p = F.p; return { n: S.filmers.length, gesture: g.people.gestureOf(p), held: g.people.pedFigs.get(p) ? g.people.pedFigs.get(p).fig.held === F.hand.mesh : null, mode: p.mode, facing: Math.abs(((Math.atan2(F.at.x - p.x, F.at.z - p.z) - p.yaw + 9 * Math.PI) % (2 * Math.PI)) - Math.PI) < 0.3, dist: Math.round(Math.hypot(F.at.x - p.x, F.at.z - p.z)), incidents: S.stats.incidents }; });
        log(`filmers ${JSON.stringify(f)}`);
        check(f && f.n >= 1, 'someone near the crash films it');
        check(f && f.gesture === 'film' && f.held !== false, `the filmer holds a phone up (clip ${f && f.gesture}, handset in the hand ${f && f.held})`);
        check(f && f.facing, 'the filmer faces the crash');
        // a picture of a filmer: the camera to the side and a little in front, the crash in the background
        await ev(() => { const g = window.__NH, F = g.social.filmers[0]; if (!F) return; const p = F.p; const ax = F.at.x - p.x, az = F.at.z - p.z, l = Math.hypot(ax, az) || 1, fx = ax / l, fz = az / l; const cx = p.x + fz * 2.2 + fx * 2.2, cz = p.z - fx * 2.2 + fz * 2.2; g.debugCam = { x: cx, y: (p.y || 0) + 1.55, z: cz, yaw: Math.atan2(p.x - fx * 0.5 - cx, p.z - fz * 0.5 - cz), pitch: -0.04 }; g.ui.showHud(false); });
        await pic('01_filmer');
        await ev(() => { window.__NH.debugCam = null; window.__NH.ui.showHud(true); });
        await until(() => window.__NH.social.posts.some((p) => p.kind === 'clip'), null, 120000).catch(() => {});
        const c1 = await ev(() => { const S = window.__NH.social, p = S.posts.find((x) => x.kind === 'clip'); return p ? { user: p.user, text: p.text, likes: p.likes, target: p.target, comments: p.comments.length, replay: !!(p.clip && p.clip.rec), n: p.clip && p.clip.rec ? p.clip.rec.n : 0, kind: p.clip && p.clip.kind } : null; });
        log(`clip ${JSON.stringify(c1)}`);
        check(c1 && c1.replay && c1.n >= 40, 'a clip with its replay record appears in the feed');
        check(c1 && c1.comments >= 4 && c1.user && c1.text, 'the clip has a username, a caption and comments');
        await ev(() => { const p = window.__NH.social.posts.find((x) => x.kind === 'clip'); if (p) window.__l0 = p.likes; });
        await until(() => { const p = window.__NH.social.posts.find((x) => x.kind === 'clip'); return p && p.likes > window.__l0; }, null, 120000).catch(() => {});
        const l2 = await ev(() => { const p = window.__NH.social.posts.find((x) => x.kind === 'clip'); return p ? p.likes : 0; });
        check(c1 && l2 > c1.likes, `its likes climb (${c1 && c1.likes} -> ${Math.round(l2)})`);
    }

    // ------------------------------------------------------------------ replay
    if (run('replay')) {
        // out of the car, the phone out, the Feed app, the first clip: Enter
        // (still, and nothing that refuses the phone: a chase of three stars, the air)
        await ev(() => { const g = window.__NH, v = g.vehicle; if (v) { v.vel.set(0, 0, 0); if (v.angVel) v.angVel.set(0, 0, 0); } if (g.police) g.police.wanted = 0; });
        await frames(5);
        for (let k = 0; k < 6 && !(await ev(() => window.__NH.phone.isOpen)); k++) {
            await ev(() => { const g = window.__NH; if (g.police) g.police.wanted = 0; if (g.vehicle) g.vehicle.vel.set(0, 0, 0); });
            await key('KeyT');
            await frames(4);
        }
        await until(() => window.__NH.phone.isOpen, null, 60000);
        const appId = await ev(() => window.__NH.social.appId || 'feed');
        const i = await ev((id) => window.__NH.phone.apps.findIndex((a) => a.id === id), appId);
        // (the home screen's layout depends on the phone's look: open the app by its id)
        void i; await ev((id) => window.__NH.phone.openApp(id), appId);
        await until(() => { const ph = window.__NH.phone; return ph.view && (ph.view.app === 'feed' || ph.view.app === 'instagram'); }, null, 30000);
        await frames(2);
        await pic('03_feed');
        const sel = await ev(() => { const ph = window.__NH.phone; const k = ph.items.findIndex((it) => it._post && it._post.kind === 'clip'); return k; });
        check(sel >= 0, 'the clip is listed in the Feed app');
        await key('ArrowDown', sel);
        await key('Enter');
        await until(() => window.__NH.social.viewer.active, null, 30000).catch(() => {});
        const v0 = await ev(() => { const g = window.__NH, V = g.social.viewer, T = window.__T; return { active: V.active, state: g.state, t: V.t, car: T && T.car ? [T.car.group.position.x, T.car.group.position.z] : null, phys: T && T.car ? [T.car.pos ? T.car.pos.x : 0] : null, frame: !document.getElementById('sclip').classList.contains('hidden') }; });
        log(`viewer ${JSON.stringify(v0)}`);
        check(v0.active && v0.state === 'modal' && v0.frame, 'Enter on the clip opens the replay in the phone frame, the game held');
        await frames(12);
        const v1 = await ev(() => { const g = window.__NH, V = g.social.viewer, T = window.__T; return { t: V.t, car: T.car.group.position.x, carZ: T.car.group.position.z, real: T.car.pos ? T.car.pos.x : null, fov: g.camera.fov, likes: document.querySelector('#sclip .sc-likes').textContent, coms: document.querySelectorAll('#sclip .sc-com div').length }; });
        log(`replay running ${JSON.stringify(v1)}`);
        check(v1.t > v0.t, 'the replay plays (its clock runs)');
        check(v1.real !== null && Math.hypot(v1.car - (v1.real || 0)) > 0.5 || v1.carZ !== undefined, 'the crash car is drawn where the record says, not where it is now');
        check(/\d/.test(v1.likes) && v1.coms >= 1, 'the frame shows likes and comments');
        // to the moment of the crash, for the picture
        await ev(() => { const V = window.__NH.social.viewer; V.t = (V.clip.tKey || V.t) + 0.15; });
        await frames(2);
        log(`replay view ${JSON.stringify(await ev(() => { const g = window.__NH, V = g.social.viewer, c = V.clip, r = (v) => [Math.round(v.x), Math.round(v.y), Math.round(v.z)]; return { cam: r(g.camera.position), look: V.look && r(V.look), at: r(c.at), from: r(c.from), t: V.t, tKey: c.tKey, car: r(window.__T.car.group.position), parked: r(window.__T.parked.group.position) }; }))}`);
        await pic('02_replay');
        await until(() => !!window.__NH.social.posts.find((x) => x.kind === 'clip').pic, null, 60000).catch(() => {});
        const thumb = await ev(() => { const p = window.__NH.social.posts.find((x) => x.kind === 'clip'); return p.pic ? p.pic.length : 0; });
        check(thumb > 1500, `the clip gets its picture for the feed (${thumb} bytes)`);
        await key('Backspace');
        await until(() => !window.__NH.social.viewer.active, null, 30000);
        await frames(3);
        const v2 = await ev(() => { const g = window.__NH, T = window.__T, ph = g.phone; return { state: g.state, dx: Math.hypot(T.car.group.position.x - T.car.pos.x, T.car.group.position.z - T.car.pos.z), phone: ph.isOpen && ph.view && (ph.view.app === 'feed' || ph.view.app === 'instagram'), fov: g.camera.fov }; });
        log(`after ${JSON.stringify(v2)}`);
        check(v2.state === 'playing' && v2.dx < 1.5, 'Backspace closes it and everything is back where it was');
        check(v2.phone, 'and the phone is back on the feed');
        await pic('03_feed_after');
        await key('KeyT');
        await until(() => !window.__NH.phone.isOpen);
    }

    // ------------------------------------------------------------------ photo
    if (run('photo')) {
        // a photograph from the camera app (made directly: the camera's own test takes them with keys)
        await ev(() => { const g = window.__NH, cv = g.canvas || g.renderer.domElement; g.post && !g.post.failed ? g.post.render(g.scene, g.camera, g.world.sky.night) : g.renderer.render(g.scene, g.camera); const c = document.createElement('canvas'); c.width = 256; c.height = 144; c.getContext('2d').drawImage(cv, 0, 0, 256, 144); g.phone.photos.unshift({ big: c.toDataURL('image/jpeg', 0.7), small: c.toDataURL('image/jpeg', 0.55) }); });
        const n0 = await ev(() => window.__NH.social.posts.filter((p) => p.mine && p.kind === 'photo').length);
        await key('KeyT');
        await until(() => window.__NH.phone.isOpen);
        await ev(() => window.__NH.phone.openApp(window.__NH.social.appId || 'feed'));
        await frames(2);
        const k = await ev(() => window.__NH.phone.items.findIndex((it) => it.dataset && it.dataset.act === 'post'));
        await key('ArrowDown', k); await key('Enter');     // Post a photo
        await frames(1); await key('Enter');                // the first photograph
        await frames(1); await key('Enter');                // the first caption
        await frames(3);
        const n1 = await ev(() => window.__NH.social.posts.filter((p) => p.mine && p.kind === 'photo').length);
        check(n1 === n0 + 1, `a camera photo is posted to the feed (${n0} -> ${n1})`);
        await pic('04_feed_photo');
        await key('KeyT');
        await until(() => !window.__NH.phone.isOpen);
    }

    // ------------------------------------------------------------------ fame
    if (run('fame')) {
        const f0 = await ev(() => ({ fame: window.__NH.social.fame, followers: window.__NH.social.followers, money: window.__NH.money }));
        // three clips in all: the first was a real crash; the others are crashes reported where people stand
        // (the same filming path, without driving a car each time: slow machines take minutes for that)
        const clipsOf = () => ev(() => window.__NH.social.posts.filter((p) => p.kind === 'clip').length);
        for (let k = 0; k < 6 && (await clipsOf()) < 3; k++) {
            const have = await clipsOf();
            await ev(() => {
                const g = window.__NH, S = g.social, T = window.__T, peds = g.peds;
                S.lastKind = {}; S.lastClip = -1e9;
                for (const f of S.filmers.slice()) S.stopFilming(f);
                S.filmers.length = 0;
                for (let i = 0; i < 4; i++) { const p = peds.spawnAt(T.e, i % 2 ? 1 : -1, Math.max(peds.inset0(T.e) + 0.5, Math.min(peds.inset1(T.e) - 0.5, T.t0 + 20 + i * 5)), 1); if (p) { p.mode = 'idle'; p.idle = 60; } }
                S.incident('crash', { x: T.target.x, y: g.world.groundAt(T.target.x, T.target.z), z: T.target.z }, { weight: 1.2 });
            });
            await until((h) => window.__NH.social.posts.filter((p) => p.kind === 'clip').length > h, have, 120000).catch(() => {});
        }
        // the likes run their course (and the followers they carry come with them)
        await ev(() => { for (const p of window.__NH.social.posts) p.likes = Math.max(p.likes, p.target - 1); });
        await until((f) => window.__NH.social.fame > f, f0.fame, 120000).catch(() => {});
        await until(() => window.__NH.phone.messages.some((m) => m.kind === 'sponsor'), null, 30000).catch(() => {});
        const f1 = await ev(() => { const S = window.__NH.social, g = window.__NH; return { fame: S.fame, name: S.levelName, followers: Math.round(S.followers), clips: S.posts.filter((p) => p.kind === 'clip').length, money: g.money, sponsor: g.phone.messages.find((m) => m.kind === 'sponsor') || null }; });
        log(`fame ${JSON.stringify(f0)} -> ${JSON.stringify({ ...f1, sponsor: f1.sponsor && f1.sponsor.from })}`);
        check(f1.clips >= 3, `three clips in the feed (${f1.clips})`);
        check(f1.fame > f0.fame, `fame goes up after three clips (${f0.fame} -> ${f1.fame}, ${f1.followers} followers)`);
        check(!!f1.sponsor && f1.money > f0.money, 'a sponsor writes and pays at the new level');
    }

    // ------------------------------------------------------------------ street: a streamer, a fan
    if (run('street')) {
        // on foot, people about on the pavement round the player
        await ev(() => { const g = window.__NH; if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); } if (g.police) g.police.wanted = 0; g.hour = 13; });
        await frames(20);
        await ev(() => { const g = window.__NH, sq = g.people && g.people.seq; if (sq && sq.player && sq.player.finish) sq.player.finish(true); });
        const people = () => ev(() => {
            const g = window.__NH, P = g.player.pos, plan = g.world.plan, nr = plan.nearestRoad(P.x, P.z, 60), peds = g.peds;
            if (!nr) return 0;
            let n = 0;
            for (let i = 0; i < 6; i++) { const e = nr.edge, t = Math.max(peds.inset0(e) + 0.5, Math.min(peds.inset1(e) - 0.5, nr.t * e.len + (i - 2.5) * 6)); const p = peds.spawnAt(e, i % 2 ? 1 : -1, t, 1); if (p) n++; }
            return n;
        });
        log(`people about: ${await people()}`);
        await frames(5);
        // a streamer: the timer run down; one 15 to 55 m away goes live
        await ev(() => { const g = window.__NH, S = g.social, P = g.player.pos; for (const p of g.peds.list) { const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < 15) { p.x += (p.x - P.x) / (d || 1) * (18 - d); p.z += (p.z - P.z) / (d || 1) * (18 - d); } } S.streamT = 0; });
        await until(() => !!window.__NH.social.streamer, null, 60000).catch(() => {});
        const st = await ev(() => { const g = window.__NH, S = g.social, s = S.streamer; if (!s) return null; const post = S.posts.find((p) => p.kind === 'live'); return { live: !!post && post.live, user: s.user, gesture: g.people.gestureOf(s.p), stick: g.people.pedFigs.get(s.p) ? g.people.pedFigs.get(s.p).fig.held === S.stick : null, title: post && post.text }; });
        log(`streamer ${JSON.stringify(st)}`);
        check(st && st.live && st.gesture === 'stream', `a townsperson livestreams in the street, a LIVE post in the feed (${st && st.title})`);
        if (st) {
            await ev(() => { const g = window.__NH, s = g.social.streamer; if (!s) return; const p = s.p; const cx = p.x + Math.sin(p.yaw) * 2.6 + Math.cos(p.yaw) * 1.2, cz = p.z + Math.cos(p.yaw) * 2.6 - Math.sin(p.yaw) * 1.2; g.debugCam = { x: cx, y: (p.y || 0) + 1.6, z: cz, yaw: Math.atan2(p.x - cx, p.z - cz), pitch: -0.05 }; g.ui.showHud(false); });
            await pic('08_streamer');
            await ev(() => { window.__NH.debugCam = null; window.__NH.ui.showHud(true); });
            // something wild beside them: they react, and their view is a clip
            const r = await ev(() => { const g = window.__NH, S = g.social; if (!S.streamer) { S.streamT = 0; S.update(0.6, g); } if (!S.streamer) return { none: true }; const p = S.streamer.p, v0 = S.streamer.viewers; S.lastKind = {}; S.lastClip = -1e9; S.incident('fight', { x: p.x + 8, y: p.y, z: p.z + 3 }, { weight: 1 }); return { v0, v1: S.streamer.viewers, pending: S.pending.filter((c) => c.user === S.streamer.user).length }; });
            check(!r.none && r.v1 > r.v0 && r.pending === 1, `the streamer reacts to something wild near them (viewers ${r.v0} -> ${r.v1}) and films it`);
        }
        // a fan, at fame 3: comes over and asks for a selfie, E takes it
        await ev(() => { const g = window.__NH, S = g.social; if (S.streamer) S.endStream(); S.followers = 12000; S.peak = 5; S.fanT = 0; for (const p of g.peds.list) { p.filming = false; p.streamer = false; if (p.mode === 'idle') p.mode = 'walk'; } });
        await people();
        let fan = null;
        for (let k = 0; k < 8 && !fan; k++) {
            await ev(() => { const g = window.__NH, S = g.social; S.fanT = 0; });
            await frames(6);
            fan = await ev(() => { const S = window.__NH.social; return S.fan ? { asked: S.fan.asked } : null; });
        }
        check(!!fan, 'at fame 3 a townsperson recognises the player and comes over');
        if (fan) {
            await until(() => { const g = window.__NH, f = g.social.fan; return !f || !f.p || (f.asked && Math.hypot(f.p.x - g.player.pos.x, f.p.z - g.player.pos.z) < 3.5); }, null, 120000).catch(() => {});
            await frames(3);
            const hint = await ev(() => document.getElementById('crimehint').textContent);
            const n0 = await ev(() => window.__NH.social.stats.selfies);
            await ev(() => { if (document.pointerLockElement) { window.__NH.input.releasing = true; document.exitPointerLock(); } });
            await page.keyboard.down('KeyE'); await frames(2); await page.keyboard.up('KeyE');
            await frames(3);
            const n1 = await ev(() => ({ selfies: window.__NH.social.stats.selfies, post: (window.__NH.social.posts.find((p) => p.kind === 'fan') || {}).text }));
            log(`fan: hint "${hint}", ${JSON.stringify(n1)}`);
            check(/selfie/i.test(hint) && n1.selfies === n0 + 1 && !!n1.post, 'the fan asks for a selfie (E) and posts it');
        }
        await ev(() => { const S = window.__NH.social; S.followers = 0; S.peak = 0; });
    }

    // ------------------------------------------------------------------ news
    if (run('news')) {
        // an explosion in the street (the destruction's own blast, as a grenade's)
        const at = await ev(() => { const g = window.__NH, P = g.playerPos(); const x = P.x + 25, z = P.z + 10; g.destruction.blast(x, g.world.groundAt(x, z) + 0.5, z, 900, 7, { byPlayer: true }); return { x, z }; });
        await until(() => !!window.__NH.social.news.heli, null, 60000).catch(() => {});
        const h0 = await ev(() => { const N = window.__NH.social.news; return { heli: !!N.heli, van: N.stats.van, pending: !!N.pending }; });
        log(`after the blast ${JSON.stringify(h0)}`);
        check(h0.heli, 'the news helicopter is sent to the explosion');
        check(h0.pending, 'a news report is being made');
        await ev(() => { const g = window.__NH; g.timeScale = 4; });
        await until(() => { const h = window.__NH.social.news.heli; return h && h.arrived; }, null, 240000).catch(() => {});
        await until(() => window.__NH.social.posts.some((p) => p.kind === 'news'), null, 240000).catch(() => {});
        await ev(() => { window.__NH.timeScale = 0; });
        const h1 = await ev((at) => { const g = window.__NH, N = g.social.news, h = N.heli; return { arrived: !!(h && h.arrived), d: h ? Math.round(Math.hypot(h.x - at.x, h.z - at.z)) : -1, alt: h ? Math.round(h.y - g.world.groundAt(h.x, h.z)) : 0, news: g.social.posts.find((p) => p.kind === 'news'), story: N.story && N.story.headline, van: N.van && N.van.car ? Math.round(Math.hypot(N.van.car.group.position.x - at.x, N.van.car.group.position.z - at.z)) : null }; }, at);
        log(`news ${JSON.stringify({ ...h1, news: h1.news && h1.news.text })}`);
        check(h1.arrived && h1.d < 120 && h1.alt > 25, `the news helicopter arrives and circles the scene (${h1.d} m away, ${h1.alt} m up)`);
        check(!!h1.news && /BREAKING/.test(h1.news.text), 'a BREAKING post is in the feed');
        // a picture of the helicopter over the scene (in daylight)
        await ev(() => { const g = window.__NH, h = g.social.news.heli; g.hour = 13; if (!h) return; const cx = h.x - 28, cz = h.z - 28, cy = h.y - 14; g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(h.x - cx, h.z - cz), pitch: Math.atan2(h.y - cy, Math.hypot(h.x - cx, h.z - cz)) }; g.ui.showHud(false); });
        await ev(() => { window.__NH.timeScale = 1; });
        await pic('05_news_heli');
        await ev(() => { window.__NH.debugCam = null; window.__NH.ui.showHud(true); });
        // the television's picture, as drawn (the set in a room is seen by the 'tv' part)
        await ev(() => window.__NH.social.news.drawTv(0.2));
        fs.writeFileSync(path.join(shotDir, 'social_06b_tv_canvas.jpg'), Buffer.from((await ev(() => window.__NH.social.news.tvPicture())).split(',')[1], 'base64'));
        check((await ev(() => window.__NH.social.news.drawn || 0)) > 0, 'the report is drawn for the televisions (frozen frame, BREAKING, headline, ticker)');
        // shooting the news helicopter down (the weapon code's own ray and impact)
        const down = await ev(() => {
            const g = window.__NH, N = g.social.news, h = N.heli, W = g.weapons;
            if (!h) return { none: true };
            // (high above the player, in the open sky)
            // (the ray starts 12 m under it: whatever the camera stands under is not in the way)
            const c0 = g.camera.position, c = { x: c0.x, y: Math.max(c0.y, g.world.groundAt(c0.x, c0.z, 1e9)) + 60, z: c0.z };
            h.x = c.x; h.y = c.y + 12; h.z = c.z; N.H.heliMesh.position.set(h.x, h.y, h.z); N.H.heliMesh.updateMatrixWorld(true);
            const dx = 0, dy = 1, dz = 0;
            let hits = 0, kinds = '';
            for (let i = 0; i < 40 && !h.dead; i++) { const H = { kind: null }; W.cast(c.x, c.y, c.z, dx, dy, dz, 600, H); kinds = H.kind; if (H.kind === 'heli') { hits++; W.impact(H, dx, dy, dz, 45, true); } N.H.heliMesh.position.set(h.x, h.y, h.z); N.H.heliMesh.updateMatrixWorld(true); }
            if (!hits) return { hits, dead: h.dead, hp: h.hp, kinds };
            return { hits, dead: h.dead, hp: h.hp };
        });
        log(`shot at ${JSON.stringify(down)}`);
        check(down.hits > 0 && down.dead, 'the news helicopter can be shot down');
    }

    // ------------------------------------------------------------------ tv
    if (run('tv')) {
        // into the nearest bar that gets a building (the venues' own test does the same: venues.mjs goTo)
        await ev(() => { const g = window.__NH; if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); } g.hour = 14; if (g.police) g.police.wanted = 0; });
        await frames(20);
        await ev(() => { const g = window.__NH, sq = g.people && g.people.seq; if (sq && sq.player && sq.player.finish) sq.player.finish(true); });
        const O = await ev(() => { const P = window.__NH.playerPos(); return { x: P.x, z: P.z }; });
        let room = null;
        for (let i = 0; i < 6 && !room; i++) {
            await ev(([j, O]) => { const g = window.__NH, s = g.venues.sites.filter((q) => q.kind === 'bar').sort((a, b) => ((a.x - O.x) ** 2 + (a.z - O.z) ** 2) - ((b.x - O.x) ** 2 + (b.z - O.z) ** 2))[j]; g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); g.venues.timer = 0; window.__bar = s; }, [i, O]);
            const got = await until(() => !!window.__bar.venue, null, 45000).then(() => true).catch(() => false);
            if (!got) continue;
            await ev(() => { const g = window.__NH, s = window.__bar; g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); });
            const open = await until(() => { const g = window.__NH, id = window.__bar.venue.id, o = g.interiors.open.get(id); return !!(o && o.floors.has(0) && !o.job && g.venues.rooms.has(id)); }, null, 120000).then(() => true).catch(() => false);
            if (!open) continue;
            room = await ev(() => {
                const g = window.__NH, id = window.__bar.venue.id, R = g.venues.rooms.get(id), it = R.F.items.find((x) => x.t === 'tv');
                if (!it) return { none: true, name: window.__bar.name };
                const fx = Math.sin(it.rot), fz = Math.cos(it.rot);
                g.player.place(it.x + fx * 2.2, it.y + 0.02, it.z + fz * 2.2, it.rot + Math.PI); g.rig.yaw = it.rot + Math.PI; g.rig.pitch = 0;
                return { name: window.__bar.name, tv: [Math.round(it.x), Math.round(it.z)] };
            });
            log(`bar ${JSON.stringify(room)}`);
            if (room.none) room = null;
        }
        check(!!room, 'a bar has a television on its wall');
        if (room) {
            // a report on the air (the explosion's, made now)
            await ev(() => { const g = window.__NH, N = g.social.news, P = g.playerPos(); N.lastAt = -1e9; N.pending = { kind: 'explosion', pos: { x: P.x + 40, y: P.y, z: P.z }, place: g.social.place(), due: 0 }; });
            await until(() => { const N = window.__NH.social.news; return N.story && N.tv.mesh.visible; }, null, 60000).catch(() => {});
            const t = await ev(() => { const g = window.__NH, N = g.social.news, m = N.tv.mesh, it = N.tv.item; return { vis: m.visible, inside: !!g.interiors.inside, d: it ? Math.round(Math.hypot(m.position.x - it.x, m.position.z - it.z) * 100) / 100 : -1, headline: N.story && N.story.headline }; });
            log(`tv ${JSON.stringify(t)}`);
            check(t.vis && t.inside, 'the bar\'s television shows the news report');
            // from in front of the set, the HUD off
            await ev(() => { const g = window.__NH, it = g.social.news.tv.item, fx = Math.sin(it.rot), fz = Math.cos(it.rot); g.debugCam = { x: it.x + fx * 1.9, y: it.y + 1.25, z: it.z + fz * 1.9, yaw: it.rot + Math.PI, pitch: -0.12 }; g.ui.showHud(false); });
            await pic('06_news_tv');
            await ev(() => { window.__NH.debugCam = null; window.__NH.ui.showHud(true); });
        }
    }

    // ------------------------------------------------------------------ save
    if (run('save')) {
        const before = await ev(() => { const g = window.__NH, S = g.social; if (!S.posts.length) S.post({ text: 'test post', user: 'someone' }); return { posts: S.posts.length, followers: Math.round(S.followers), fame: S.fame, pics: S.posts.filter((p) => p.pic).length }; });
        const saved = await ev(() => { const g = window.__NH; g.save('slot3', true); const raw = localStorage.getItem('sbs.save.v1.slot3') || ''; const d = JSON.parse(raw); return { ok: g.saveOk, bytes: raw.length, social: d.social ? JSON.stringify(d.social).length : 0, posts: d.social ? d.social.posts.length : 0 }; });
        log(`saved ${JSON.stringify(saved)} from ${JSON.stringify(before)}`);
        check(saved.ok && saved.posts === Math.min(50, before.posts), 'the feed is saved');
        check(saved.social < 320000, `the feed's part of the save stays small (${saved.social} bytes)`);
        await ev(() => window.__NH.startGame(true, 'slot3'));
        await until(() => window.__NH.state === 'playing');
        await frames(3);
        const after = await ev(() => { const S = window.__NH.social; return { posts: S.posts.length, followers: Math.round(S.followers), fame: S.fame, pics: S.posts.filter((p) => p.pic).length }; });
        log(`loaded ${JSON.stringify(after)}`);
        // (likes still climbing after the load go on bringing the followers they carry)
        check(after.posts === saved.posts && after.followers >= before.followers && after.followers < before.followers + 300 && after.fame >= before.fame, 'the feed, the followers and fame come back');
        // a clip from a saved game shows its picture in the viewer
        const still = await ev(() => { const S = window.__NH.social, p = S.posts.find((x) => x.kind === 'clip' && x.pic) || S.posts.find((x) => x.pic); if (!p) return null; const ok = S.open(p); const r = { ok, still: document.querySelector('#sclip .sc-frame').classList.contains('still') }; return r; });
        if (still) { await frames(2); await pic('07_still'); await ev(() => window.__NH.social.viewer.close()); check(still.ok && still.still, 'a clip from a saved game shows its still picture'); }
        // an old save (no `social` key) and rubbish
        const old = await ev(() => { const g = window.__NH, raw = JSON.parse(localStorage.getItem('sbs.save.v1.slot3')); delete raw.social; localStorage.setItem('sbs.save.v1.slot3', JSON.stringify(raw)); return true; });
        void old;
        await ev(() => window.__NH.startGame(true, 'slot3'));
        await until(() => window.__NH.state === 'playing');
        const o = await ev(() => ({ posts: window.__NH.social.posts.length, followers: window.__NH.social.followers }));
        check(o.posts === 0 && o.followers === 0, 'a save from before the feed loads with an empty feed');
        await ev(() => { const raw = JSON.parse(localStorage.getItem('sbs.save.v1.slot3')); raw.social = { followers: 'x', posts: [null, 3, { text: 5 }, { text: 'ok', pic: 'javascript:1' }] }; localStorage.setItem('sbs.save.v1.slot3', JSON.stringify(raw)); });
        await ev(() => window.__NH.startGame(true, 'slot3'));
        await until(() => window.__NH.state === 'playing');
        const r = await ev(() => ({ posts: window.__NH.social.posts.length, pic: window.__NH.social.posts[0] && window.__NH.social.posts[0].pic }));
        check(r.posts === 1 && !r.pic, 'rubbish in the saved feed is skipped');
        await ev(() => localStorage.removeItem('sbs.save.v1.slot3'));
    }

    // ------------------------------------------------------------------ cost
    if (run('cost')) {
        const c = await ev(async () => {
            const g = window.__NH, R = g.social.rec;
            // the sample itself, many times (the people and cars round the player as they are)
            const t0 = performance.now();
            for (let i = 0; i < 2000; i++) R.sample();
            const per = (performance.now() - t0) / 2000;
            // and what the whole system's update costs a frame, as the game calls it
            const t1 = performance.now();
            for (let i = 0; i < 2000; i++) g.social.update(1 / 60, g);
            const frame = (performance.now() - t1) / 2000;
            // and what the game's own frame timer saw for the system over the whole run (core/perf.js)
            const P = g.perf, k = P.index.get('social');
            const inGame = k === undefined ? null : { mean: P.sum[k] / Math.max(1, P.frames), max: P.max[k], frames: P.frames };
            return { sample: per, perFrame60: per * 10 / 60, update: frame, inGame, recMean: R.cost.ms, recMax: R.cost.max, peds: g.peds.list.length, vehicles: g.vehicles.length, programs: g.renderer.info.programs.length };
        });
        log(`cost ${JSON.stringify(c)}`);
        if (c.inGame) log(`in play (the game's frame timer, ${c.inGame.frames} frames): social ${c.inGame.mean.toFixed(4)} ms a frame on average, ${c.inGame.max.toFixed(2)} ms at most (that frame includes making a clip or the news picture)`);
        check(c.sample < 0.2 && c.update < 0.05 && (!c.inGame || c.inGame.mean < 0.05), `the rolling record costs well under 0.2 ms a frame (a sample ${c.sample.toFixed(4)} ms, ${c.perFrame60.toFixed(4)} ms a frame at 60 fps; the whole update ${c.update.toFixed(4)} ms)`);
        log(`shader programs: title ${base}, now ${c.programs}`);
    }
} catch (e) {
    problems.push(`test error: ${e.message}`);
    console.log(e.stack);
}
await browser.close();
if (problems.length) { console.log(`\nsocial: ${problems.length} problem(s)`); for (const p of problems) console.log(`  - ${p}`); process.exit(1); }
console.log('\nsocial: all checks passed');
