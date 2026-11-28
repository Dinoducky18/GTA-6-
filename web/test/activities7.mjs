// More things to do and skills (web/src/game/sidelife.js, sidesites.js, sidescene.js,
// skills.js, vehicles/atv.js): plays each new activity once by script (the player put at
// the start marker, E, a few seconds of play with its objective met by moving the player
// or the vehicle, the end, the reward), checks that skills rise, are saved and load (and
// that a save from before has every character where they started), and takes pictures of
// the gym, surfing, the club's dance floor, a car meet at night and the off-road park.
//
//   node web/build.mjs --lite && node web/test/activities7.mjs [--kinds surf,food,...]
//   NH_SHOTS=dir      pictures (960 x 540); NH_NOSHOTS=1 none
//
// Exit code 0 when every check passes.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const shotsDir = process.env.NH_NOSHOTS ? '' : path.resolve(process.env.NH_SHOTS || path.join(os.tmpdir(), 'sbs-activities7'));
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });
const only = arg('kinds', '');
const log = (...a) => console.log('[activities7]', ...a);
const problems = [], results = [];
const check = (name, ok, note = '') => { results.push({ name, ok: !!ok, note }); log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };
const deadline = setTimeout(() => { console.error('[activities7] timed out'); process.exit(3); }, 50 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await page.addInitScript(() => { try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ weather: 'clear', disasters: 'off' })); } catch (e) { /* none */ } });
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}\n${e.stack || ''}`));
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal}`);
    await page.evaluate(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await page.evaluate(() => document.getElementById('btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 400000 });
    const ev = (fn, a) => page.evaluate(fn, a);
    const waitFrames = async (n) => { const f0 = await ev(() => window.__NH.stats.frames); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 400000 }); };
    const pic = async (name) => { if (!shotsDir) return; await ev(() => { window.__NH.noDraw = false; }); await waitFrames(4); await page.screenshot({ path: path.join(shotsDir, `${name}.png`) }); await ev(() => { window.__NH.noDraw = true; }); };
    await ev(() => {
        const g = window.__NH;
        g.input.wantLock = false; g.settings.autosave = 0;
        if (document.pointerLockElement) { g.input.releasing = true; document.exitPointerLock(); }
        g.money = 5000;
        window.__FOOT = async () => { if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(); await window.__F(30); if (g.people && g.people.seq && g.people.seq.player) g.people.seq.player.finish(true); await window.__F(3); } };
        window.__UNTIL = async (fn, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (fn()) return true; await window.__F(2); } return fn(); };
        window.__F = (n) => new Promise((r) => { const f0 = g.stats.frames, t0 = performance.now(); const t = () => (g.stats.frames >= f0 + n || performance.now() - t0 > 20000 ? r() : setTimeout(t, 10)); t(); });
    });
    const info = await ev(() => { const g = window.__NH, S = g.sidelife; const by = {}; for (const s of S.sites) by[s.kind] = (by[s.kind] || 0) + 1; return { n: S.sites.length, by, ms: S.planMs, programs: g.renderer.info.programs.length, kinds: S.kinds(), skills: !!g.skills }; });
    check('the new places are on the map', info.n > 40, `${info.n} places in ${info.ms.toFixed(0)} ms: ${JSON.stringify(info.by)}`);
    check('skills are in the game', info.skills);
    // ---- skills: a save from before has everyone where they started
    const sk = await ev(() => {
        const g = window.__NH, S = g.skills, R = g.roster;
        S.load(null);
        const base = R.chars.map((c) => ({ d: S.value('driving', c.i), def: c.def.skills.driving, s: S.value('shooting', c.i), sdef: c.def.skills.shooting }));
        const drv0 = R.skill('driving');
        return { same: base.every((b) => Math.abs(b.d - b.def) < 1e-9 && Math.abs(b.s - b.sdef) < 1e-9), drv0, pause: (() => { g.drawPauseMap(); return !!document.getElementById('pauseskills') && document.querySelectorAll('#pauseskills .skillrow').length; })() };
    });
    check('a save without skills: every character as they started', sk.same, `driving read by the game ${sk.drv0}`);
    check('the pause menu shows the skills', sk.pause === 7, `${sk.pause} rows`);
    const sk0 = await ev(() => window.__NH.skills.rows().map((r) => r.v));

    // ---- each activity
    const kinds = only ? only.split(',') : info.kinds;
    for (const kind of kinds) {
        const t0 = Date.now();
        await ev(() => { const g = window.__NH; g.noDraw = true; if (g.police) g.police.wanted = 0; g.hour = 13; });
        const r = await ev((k) => window.__NH.sidelife.selfTest(k, window.__F), kind).catch((e) => ({ ok: false, note: String(e).slice(0, 300) }));
        check(`${kind}`, r.ok, `${r.note} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }

    // ---- skills rose with all that, are saved, and load back
    const after = await ev((before) => {
        const g = window.__NH, S = g.skills, rows = S.rows(), up = rows.filter((r, i) => r.v > before[i] + 1e-6).map((r) => `${r.name} ${Math.round(before[rows.indexOf(r)] * 100)} -> ${Math.round(r.v * 100)}`);
        // some of each by use (as the game would add): a sprint, a gym set, a shot, a landing
        S.add('stamina', 0.2); S.add('shooting', 0.2); S.add('lung', 0.2);
        const data = JSON.parse(JSON.stringify(S.serialize()));
        const v1 = S.rows().map((r) => r.v);
        S.load(null); const reset = S.rows().every((r) => r.v === r.base);
        S.load(data); const v2 = S.rows().map((r) => r.v);
        // the reload is quicker with practice, the breath under water longer
        return { up, back: v1.every((v, i) => Math.abs(v - v2[i]) < 1e-3), reset, data, reload: S.reloadMul(), breath: S.breathSecs(), shoot: g.roster.skill('shooting') };
    }, sk0);
    check('skills rose with the activities', after.up.length > 0, after.up.join(', '));
    check('skills are saved and load back', after.back && after.reset, JSON.stringify(after.data.xp[0]));
    check('a skill has an effect', after.reload < 1 && after.breath > 12, `reload x${after.reload.toFixed(3)}, ${after.breath.toFixed(1)} s of breath, shooting ${after.shoot.toFixed(3)}`);
    // through the game's own save
    const saved = await ev(async () => { const g = window.__NH; g.save('auto', true); const raw = JSON.parse(localStorage.getItem('sbs.save.v1') || '{}'); const s = raw.slots ? raw.slots.auto : raw.auto || raw; return { has: !!(s && s.skills), side: !!(s && s.sidelife), keys: s ? Object.keys(s).length : 0 }; }).catch((e) => ({ err: String(e) }));
    check('the save holds skills and side life', saved.has && saved.side, JSON.stringify(saved));

    // ---- pictures
    if (shotsDir) {
        await ev(() => { window.__NH.ui.showHud(false); });
        // surfing: riding a wave
        const surf = await ev(async () => {
            const g = window.__NH, S = g.sidelife, s = S.sites.find((q) => q.kind === 'surf');
            if (!s) return null;
            g.hour = 11; await window.__FOOT();
            g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); await window.__F(4);
            S.surf(s); const c = g.activities.current; c.phase = 'ride'; c.carve = 4; c.wave.d = 34; c.wave.sp = 0; await window.__F(2);
            c.waves = 0;
            for (let k = 0; k < 3; k++) await window.__F(1);
            const b = c.board, ax = -s.wz, az = s.wx;
            const cx = b.x + s.wx * 4 + ax * 16, cz = b.z + s.wz * 4 + az * 16;
            g.debugCam = { x: cx, y: b.y + 4.5, z: cz, yaw: Math.atan2(b.x - cx, b.z - cz), pitch: -0.2 };
            return s.name;
        });
        if (surf) { await waitFrames(6); await pic('surfing'); }
        await ev(() => { const g = window.__NH; g.debugCam = null; if (g.activities.current) g.activities.endActivity(); });
        // the off-road park from above a dirt bike
        const park = await ev(async () => {
            const g = window.__NH, S = g.sidelife, s = S.sites.find((q) => q.kind === 'mxpark'), W = g.world;
            if (!s) return null;
            g.hour = 15; await window.__FOOT(); g.player.place(s.x, W.groundAt(s.x, s.z, 1e9), s.z, 0);
            await window.__F(30);
            const j = s.jumps[1];
            g.debugCam = { x: s.cx + Math.sin(s.yaw) * 120, y: W.groundAt(s.cx, s.cz) + 45, z: s.cz + Math.cos(s.yaw) * 120, yaw: s.yaw + Math.PI, pitch: -0.36 };
            g.player.place(j.x - j.fx * 8, W.groundAt(j.x, j.z, 1e9), j.z - j.fz * 8, j.yaw);
            S.nearT = 0; await window.__F(6);
            return s.name;
        });
        if (park) { await waitFrames(8); await pic('offroad_park'); }
        // the raceway
        const ray = await ev(async () => {
            const g = window.__NH, S = g.sidelife, s = S.sites.find((q) => q.kind === 'speedway'), W = g.world;
            if (!s) return null;
            await window.__FOOT(); g.player.place(s.x, W.groundAt(s.x, s.z, 1e9), s.z, 0); await window.__F(30);
            // (from the infield, low, towards the main grandstand across the oval's straight)
            { const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), a = -s.wid / 2 + 30, x = s.cx + fz * a + fx * 60, z = s.cz - fx * a + fz * 60; g.debugCam = { x, y: W.groundAt(x, z) + 9, z, yaw: Math.atan2(-fz, fx) , pitch: -0.08 }; }
            S.nearT = 0; await window.__F(6); return s.name;
        });
        if (ray) { await waitFrames(8); await pic('raceway'); }
        // a car meet at night
        const meet = await ev(async () => {
            const g = window.__NH, S = g.sidelife, W = g.world, M = g.activities.map;
            const O = M.testFrom || g.playerPos();
            const list = M.sites.filter((q) => q.kind === 'meet').sort((a, b) => ((a.x - O.x) ** 2 + (a.z - O.z) ** 2) - ((b.x - O.x) ** 2 + (b.z - O.z) ** 2));
            const s = list[0]; if (!s) return null;
            g.hour = 22.5; await window.__FOOT(); g.player.place(s.x, W.groundAt(s.x, s.z, 1e9), s.z, 0);
            M.nearT = 0; await window.__F(8);
            for (let k = 0; k < 30 && S.meet.cars.length < 4; k++) await window.__F(4);
            const fx = Math.sin(s.yaw || 0), fz = Math.cos(s.yaw || 0);
            const cx = s.x + fx * -12, cz = s.z + fz * -12;
            g.debugCam = { x: cx + fx * 13 + fz * 3, y: W.groundAt(cx, cz) + 3.4, z: cz + fz * 13 - fx * 3, yaw: Math.atan2(-fx, -fz), pitch: -0.18 };
            await window.__F(10);
            return `${s.name}: ${S.meet.cars.length} cars`;
        });
        if (meet) { log('car meet:', meet); await waitFrames(8); await pic('car_meet_night'); }
        await ev(() => { const g = window.__NH; g.debugCam = null; g.hour = 13; });
        // the gym and the club's dance floor (venues.js's rooms): a game started, the game's own camera
        for (const [kind, use, hour] of [['gym', 'weights', 14], ['club', 'dance', 21]]) {
            const got = await ev(async ([k, use, hour]) => {
                const g = window.__NH, V = g.venues, I = g.interiors, M = g.activities.map;
                const O = M.testFrom || g.playerPos();
                const list = V.sites.filter((s) => s.kind === k).sort((a, b) => ((a.x - O.x) ** 2 + (a.z - O.z) ** 2) - ((b.x - O.x) ** 2 + (b.z - O.z) ** 2));
                for (const s of list.slice(0, 5)) {
                    g.hour = hour; g.money = 5000;
                    await window.__FOOT();
                    g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); V.timer = 0;
                    if (!(await window.__UNTIL(() => !!s.venue, 45000))) continue;
                    g.player.place(s.x, g.world.groundAt(s.x, s.z, 1e9), s.z, 0); V.timer = 0;
                    const id = s.venue.id;
                    await window.__UNTIL(() => { const o = I.open.get(id); return !!(o && o.floors.has(0) && !o.job && V.rooms.has(id)); }, 90000);
                    const R = V.rooms.get(id); if (!R) continue;
                    const o = R.o, d = s.venue.door, y = o.B.storeys[0].floor;
                    g.player.place(d.x - d.nx * 2.2, y + 0.02, d.z - d.nz * 2.2, 0);
                    await window.__F(14);
                    const it = R.F.items.find((q) => q.use === use); if (!it) continue;
                    if (k === 'club') s.paid = g.playTime + 1e6;
                    I.handlers[use].use(it, o);
                    await window.__F(40);
                    return s.name;
                }
                return null;
            }, [kind, use, hour]);
            if (got) { await waitFrames(6); await pic(kind === 'gym' ? 'gym' : 'club_dance'); }
            check(`picture: ${kind}`, !!got, got || 'no room within reach');
            await ev(() => { const g = window.__NH, V = g.venues; if (V.cur) V.quit('test'); });
            await waitFrames(4);
        }
        check('pictures', !!(surf && park && meet), `${shotsDir}`);
    }
    const prog = await ev((p0) => ({ p: window.__NH.renderer.info.programs.length, p0 }), info.programs);
    log(`shader programs: ${prog.p0} at the start, ${prog.p} at the end`);
} catch (e) {
    problems.push(String(e && e.stack || e));
} finally {
    clearTimeout(deadline);
    await browser.close();
}
const failed = results.filter((r) => !r.ok);
for (const p of problems) log('problem:', p.slice(0, 600));
log(`${results.length - failed.length} of ${results.length} checks passed${problems.length ? `, ${problems.length} problems` : ''}`);
if (failed.length || problems.some((p) => p.startsWith('page error'))) code = 1;
process.exit(code);
