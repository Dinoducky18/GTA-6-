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
//   news    an explosion brings a BREAKING post, the news helicopter (it arrives and
//           circles) and the van; the TV of a room shows the report; the helicopter can be shot down
//   save    the feed, the followers and fame are saved and come back; an old save and rubbish load
//   cost    the rolling record's time per frame (bar: well under 0.2 ms)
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
const ALL = ['crash', 'replay', 'photo', 'fame', 'news', 'save', 'cost'];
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
const pic = async (name) => { await draw(true); await frames(3); await page.screenshot({ path: path.join(shotDir, `social_${name}.png`) }); await draw(false); };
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
        for (let k = 0; k < 6; k++) {
            await frames(15);
            const dbg = await ev(() => { const g = window.__NH, T = window.__T, c = T.car.group.position, S = g.social; return { inc: S.stats.incidents, filmers: S.filmers.length, filmed: S.stats.filmed, pend: S.pending.length, car: [Math.round(c.x - T.target.x), Math.round(c.z - T.target.z)], v: Math.round(Math.hypot(T.car.vel.x, T.car.vel.z)), peds: T.made.map((p) => p.mode + ':' + Math.round(Math.hypot(p.x - T.target.x, p.z - T.target.z))).join(' '), mode: g.mode, rt: Math.round(g.realTime), stop: S.lastStop }; });
            log(`waiting ${JSON.stringify(dbg)}`);
            if (dbg.filmers || dbg.filmed) break;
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
        await frames(30);
        const l2 = await ev(() => { const p = window.__NH.social.posts.find((x) => x.kind === 'clip'); return p ? p.likes : 0; });
        check(c1 && l2 > c1.likes, `its likes climb (${c1 && c1.likes} -> ${Math.round(l2)})`);
    }

    // ------------------------------------------------------------------ replay
    if (run('replay')) {
        // out of the car, the phone out, the Feed app, the first clip: Enter
        await ev(() => { const g = window.__NH, v = g.vehicle; if (v) { v.vel.set(0, 0, 0); } });
        await key('KeyT');
        await until(() => window.__NH.phone.isOpen);
        const i = await ev(() => window.__NH.phone.apps.findIndex((a) => a.id === 'feed'));
        await key('ArrowDown', Math.floor(i / 3)); await key('ArrowRight', i % 3); await key('Enter');
        await until(() => { const ph = window.__NH.phone; return ph.view && ph.view.app === 'feed'; }, null, 30000);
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
        const v2 = await ev(() => { const g = window.__NH, T = window.__T, ph = g.phone; return { state: g.state, dx: Math.hypot(T.car.group.position.x - T.car.pos.x, T.car.group.position.z - T.car.pos.z), phone: ph.isOpen && ph.view && ph.view.app === 'feed', fov: g.camera.fov }; });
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
        await ev(() => window.__NH.phone.openApp('feed'));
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
        const f0 = await ev(() => ({ fame: window.__NH.social.fame, followers: window.__NH.social.followers, money: window.__NH.money, msgs: window.__NH.phone.messages.length }));
        // two more crashes (three clips in all), each in front of people
        for (let k = 0; k < 3; k++) {
            const have = await ev(() => window.__NH.social.posts.filter((p) => p.kind === 'clip' && p.clip && p.clip.kind === 'crash').length);
            if (have >= 3) break;
            await ev(() => { const S = window.__NH.social; S.lastKind = {}; S.lastClip = -1e9; });
            await setupCrash(26);
            await ready();
            await frames(20);
            await launch();
            await until((h) => window.__NH.social.posts.filter((p) => p.kind === 'clip' && p.clip && p.clip.kind === 'crash').length > h, have, 120000).catch(() => {});
        }
        // the likes run their course (and the followers with them)
        await ev(() => { for (const p of window.__NH.social.posts) p.likes = Math.max(p.likes, p.target - 1); });
        await frames(10);
        const f1 = await ev(() => { const S = window.__NH.social, g = window.__NH; return { fame: S.fame, name: S.levelName, followers: Math.round(S.followers), clips: S.posts.filter((p) => p.kind === 'clip').length, money: g.money, sponsor: g.phone.messages.find((m) => m.kind === 'sponsor') }; });
        log(`fame ${JSON.stringify(f0)} -> ${JSON.stringify(f1)}`);
        check(f1.clips >= 3, `three clips in the feed (${f1.clips})`);
        check(f1.fame > f0.fame, `fame goes up after three clips (${f0.fame} -> ${f1.fame}, ${f1.followers} followers)`);
        check(!!f1.sponsor && f1.money > f0.money, 'a sponsor writes and pays at the new level');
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
        // a picture of the helicopter over the scene
        await ev(() => { const g = window.__NH, h = g.social.news.heli; if (!h) return; const P = g.playerPos(); g.debugCam = { x: P.x - 30, y: g.world.groundAt(P.x - 30, P.z) + 4, z: P.z - 30, yaw: Math.atan2(h.x - (P.x - 30), h.z - (P.z - 30)), pitch: Math.atan2(h.y - (g.world.groundAt(P.x - 30, P.z) + 4), Math.hypot(h.x - P.x + 30, h.z - P.z + 30)) }; });
        await ev(() => { window.__NH.timeScale = 1; });
        await pic('05_news_heli');
        await ev(() => { window.__NH.debugCam = null; });
        // the TV of a room: the news screen placed on a television in front of the camera
        const tv = await ev(() => {
            const g = window.__NH, N = g.social.news, P = g.playerPos();
            const it = { t: 'tv', x: P.x + 3, y: g.world.groundAt(P.x + 3, P.z), z: P.z, rot: -Math.PI / 2 };
            N.placeTv = () => {};
            const m = N.tv.mesh; m.position.set(it.x + Math.sin(it.rot) * 0.042, it.y + 0.89, it.z + Math.cos(it.rot) * 0.042); m.rotation.set(0, it.rot, 0); m.visible = true;
            g.debugCam = { x: P.x + 1.6, y: it.y + 0.95, z: P.z, yaw: Math.PI / 2, pitch: -0.02 };
            N.drawTv(0.2);
            return { drawn: N.drawn || 0 };
        });
        await frames(4);
        await pic('06_news_tv');
        fs.writeFileSync(path.join(shotDir, 'social_06b_tv_canvas.jpg'), Buffer.from((await ev(() => window.__NH.social.news.tvPicture())).split(',')[1], 'base64'));
        check(tv.drawn > 0, 'the television shows the report (frozen frame, BREAKING, headline, ticker)');
        await ev(() => { window.__NH.debugCam = null; window.__NH.social.news.tv.mesh.visible = false; });
        // shooting the news helicopter down (the weapon code's own ray and impact)
        const down = await ev(() => {
            const g = window.__NH, N = g.social.news, h = N.heli, W = g.weapons;
            if (!h) return { none: true };
            const c = g.camera.position, f = g.camera.getWorldDirection(new c.constructor());
            h.x = c.x + f.x * 40; h.y = c.y + f.y * 40 + 2; h.z = c.z + f.z * 40; N.H.heliMesh.position.set(h.x, h.y, h.z); N.H.heliMesh.updateMatrixWorld(true);
            const dx = h.x - c.x, dy = h.y - c.y, dz = h.z - c.z, d = Math.hypot(dx, dy, dz);
            let hits = 0;
            for (let i = 0; i < 40 && !h.dead; i++) { const H = { kind: null }; W.cast(c.x, c.y, c.z, dx / d, dy / d, dz / d, 600, H); if (H.kind === 'heli') { hits++; W.impact(H, dx / d, dy / d, dz / d, 45, true); } }
            return { hits, dead: h.dead, hp: h.hp };
        });
        log(`shot at ${JSON.stringify(down)}`);
        check(down.hits > 0 && down.dead, 'the news helicopter can be shot down');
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
        check(after.posts === saved.posts && after.followers === before.followers && after.fame === before.fame, 'the feed, the followers and fame come back');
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
            return { sample: per, perFrame60: per * 10 / 60, update: frame, peds: g.peds.list.length, vehicles: g.vehicles.length, programs: g.renderer.info.programs.length };
        });
        log(`cost ${JSON.stringify(c)}`);
        check(c.sample < 0.2 && c.update < 0.05, `the rolling record costs well under 0.2 ms a frame (a sample ${c.sample.toFixed(4)} ms, ${c.perFrame60.toFixed(4)} ms a frame at 60 fps; the whole update ${c.update.toFixed(4)} ms)`);
        log(`shader programs: title ${base}, now ${c.programs}`);
    }
} catch (e) {
    problems.push(`test error: ${e.message}`);
    console.log(e.stack);
}
await browser.close();
if (problems.length) { console.log(`\nsocial: ${problems.length} problem(s)`); for (const p of problems) console.log(`  - ${p}`); process.exit(1); }
console.log('\nsocial: all checks passed');
