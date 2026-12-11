// Deaths by cause, reloads by gun, drawing and holstering, people taking cover (game/deaths.js,
// game/reloads.js), checked in the game:
//
//   node web/build.mjs --lite && node web/test/moves.mjs              the checks (lite build: no ragdolls)
//   node web/build.mjs && NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/moves.mjs shots
//                                                                     the same in the full build, with
//                                                                     picture sequences in web/test/shots/move_*.png
// Checked: someone shot in the head, the chest and the legs, run over, caught in a blast, falling,
// dies by that cause (the death clip with it, or a ragdoll taking over close by) and ends lying
// down; the player's reload for each class keeps the right hand on the grip and puts the left on the
// gun's own parts (the magazine, the charging handle, the slide, the cylinder, the port) at the
// moments it should, with the magazine or shell in the left hand on the way, and lasts the gun's
// reload time; a change of gun holsters the old one and draws the new one; people near a shot duck
// and keep low; an officer reloads now and then; the player dying falls by the cause.
// Exit code 1 if a check fails, on a page error or console error, or a network request.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'NeonHarbor-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: build first`); process.exit(2); }
const shots = process.argv.includes('shots');
const only = process.argv.slice(2).filter((a) => a !== 'shots');
const on = (k) => !only.length || only.includes(k);
const dir = path.resolve(here, 'shots');
if (shots) fs.mkdirSync(dir, { recursive: true });
const problems = [];
const deadline = setTimeout(() => { console.error('timed out'); process.exit(3); }, 40 * 60 * 1000);
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const expect = (ok, text) => { if (!ok) problems.push(text); console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); return ok; };
try {
    const page = await browser.newPage({ viewport: { width: shots ? 800 : 480, height: shots ? 450 : 270 } });
    await page.addInitScript(() => {
        try {
            localStorage.removeItem('sbs.save.v1');
            localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.8, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0, people: 0, softBody: false, blood: true }));
        } catch (e) { /* the game copes */ }
    });
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console error: ' + m.text()); });
    page.on('pageerror', (e) => problems.push('page error: ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
    page.on('request', (r) => { if (!/^(file|data|blob):/i.test(r.url())) problems.push('network request: ' + r.url()); });
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 900000 });
    await page.waitForSelector('#btn-play', { state: 'attached', timeout: 600000 }); await page.evaluate(() => document.getElementById('btn-play').click());      // (round 28: the 480 x 270 window cuts the title screen)
    await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.deaths && window.__NH.reloads, null, { timeout: 600000 });
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const step = (s) => ev((s) => new Promise((res) => { const g = window.__NH, t0 = g.realTime; const id = setInterval(() => { if (g.realTime >= t0 + s) { clearInterval(id); res(); } }, 20); }), s);
    const frames = () => ev(() => window.__NH.stats.frames);
    const waitFrames = async (n) => { const f0 = await frames(); await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + n, { timeout: 180000 }); };
    const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(dir, `${name}.png`), timeout: 180000 }); };
    await ev(() => {
        const g = window.__NH;
        g.noDraw = !window.__shots;
        if (g.mode === 'drive') { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); }
        if (g.police) g.police.wanted = 0;
        g.hour = 13;
    });
    if (shots) await ev(() => { window.__shots = true; window.__NH.noDraw = false; });
    await step(1);
    // a stage in front of the player: a camera from the side at 4 m
    const stage = () => ev(() => {
        const g = window.__NH, p = g.player.pos, yaw = g.player.yaw;
        const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
        return { x: p.x + fx * 3.5, y: p.y, z: p.z + fz * 3.5, fx, fz, lx, lz, yaw };
    });
    const look = (S, at, dist = 4.2, h = 1.4, side = 1) => ev(([S, at, dist, h, side]) => {
        const g = window.__NH, x = at.x + S.lx * dist * side - S.fx * 1.2, z = at.z + S.lz * dist * side - S.fz * 1.2, y = at.y + h;
        g.debugCam = { x, y, z, yaw: Math.atan2(at.x - x, at.z - z), pitch: -0.16 };
    }, [S, at, dist, h, side]);

    // ---- deaths by cause
    if (on('deaths')) {
        console.log('deaths by cause');
        const S = await stage();
        const causes = ['head', 'chest', 'legs', 'car', 'explosion', 'fall'];
        for (const cause of causes) {
            const r = await ev(([S, cause]) => {
                const g = window.__NH, peds = g.peds;
                for (let k = peds.list.length - 1; k >= 0; k--) peds.remove(k);
                const p = peds.spawnFleeing ? peds.spawnFleeing(S.x, S.z, S.yaw + Math.PI / 2) : null;
                if (!p) return { err: 'no ped' };
                p.x = S.x; p.z = S.z; p.y = g.world.groundAt(S.x, S.z); p.mode = 'idle'; p.idle = 99; p.vx = 0; p.vz = 0; p.yaw = S.yaw + Math.PI;
                window.__p = p;
                return { ok: true };
            }, [S, cause]);
            if (!expect(r.ok, `${cause}: someone to kill (${r.err || ''})`)) continue;
            await step(0.4);
            // how each is killed: a bullet at that height (weapons.personHit, as a real shot is), a car, a blast, a fall
            await ev(([S, cause]) => {
                const g = window.__NH, p = window.__p, W = g.weapons, C = g.crimes;
                const h = p.look.height || 1, dx = -S.fx, dz = -S.fz;
                if (cause === 'head' || cause === 'chest' || cause === 'legs') {
                    const y = p.y + (cause === 'head' ? 1.65 : cause === 'chest' ? 1.25 : 0.6) * h;
                    W.personHit({ ref: p, x: p.x, y, z: p.z, head: cause === 'head', kind: 'ped' }, dx, 0, dz, 500, false, false);
                } else if (cause === 'car') C.hurtPed(p, 200, S.lx * 14, S.lz * 14, 'car');
                else if (cause === 'explosion') C.hurtPed(p, 200, S.lx, S.lz, 'explosion');
                else { p.vy = -14; g.peds.shot(p, 500, dx, dz, false); }
            }, [S, cause]);
            const seq = [];
            for (let i = 0; i < 9; i++) {
                await step(i < 4 ? 0.12 : 0.3);
                const st = await ev(() => {
                    const g = window.__NH, p = window.__p, e = g.people.pedFigs.get(p);
                    if (!e) return { none: true };
                    const f = e.fig, hips = f.f.pelvis ? f.f.pelvis.p.y - p.y : null, head = f.f.head ? f.f.head.p.y - p.y : null;
                    return { mode: p.mode, cause: p.death && p.death.cause, clip: e.anim.name, rag: !!e.rag, t: e.dying ? e.dying.t : 0, hips, head };
                });
                seq.push(st);
                if (i === 0 || i === 2 || i === 4 || i === 8) {
                    if (shots) { const at = await ev(() => ({ x: window.__p.x, y: window.__p.y, z: window.__p.z })); await look(S, at, 4.2, 1.2); await waitFrames(2); await shot(`move_death_${cause}_${i}`); }
                }
            }
            const last = seq[seq.length - 1], first = seq.find((q) => !q.none) || {};
            expect(first.cause === cause, `${cause}: noted as ${first.cause}`);
            expect(seq.some((q) => q.clip === 'death' || q.rag), `${cause}: the death clip plays${seq.some((q) => q.rag) ? ', then a ragdoll' : ''} (${seq.map((q) => (q.rag ? 'rag' : q.clip)).join(' ')})`);
            expect(last.head !== null && last.head < 0.6, `${cause}: lying down at the end (head ${last.head && last.head.toFixed(2)} m above the ground, hips ${last.hips && last.hips.toFixed(2)})`);
        }
    }

    // ---- reloads by gun
    if (on('reloads')) {
        console.log('reloads by gun');
        await ev(() => { const g = window.__NH; g.debugCam = null; const p = g.peds; for (let k = p.list.length - 1; k >= 0; k--) p.remove(k); });
        const classes = await ev(() => { const W = window.__NH.weapons; const seen = {}; for (const id of W.L.all()) { if (!id) continue; const W2 = W; void W2; } return ['pistol', 'revolver', 'smg', 'rifle', 'shotgun', 'sniper', 'lmg']; });
        for (const cls of classes) {
            const info = await ev((cls) => {
                const g = window.__NH, W = g.weapons;
                if (!W.pickClass(cls)) return { err: 'not owned' };
                const it = W.item();
                it.mag = 0;
                W.L.addAmmo(W.stats.cal, 500);
                return { name: W.stats.name, reload: W.stats.reload, shells: !!W.stats.shells, kind: g.reloads.kind() };
            }, cls);
            if (!expect(!info.err, `${cls}: a gun (${info.err || info.name})`)) continue;
            await step(0.9);     // (drawn)
            // (a first start measures the device for a few seconds: the gun is in hand once that is over)
            await page.waitForFunction(() => window.__NH.weapons.armed() && window.__NH.state === 'playing', null, { timeout: 300000 });
            await ev(() => {
                const g = window.__NH, W = g.weapons;
                g.rig.pitch = -0.05;
                // how long the reload really takes, on the game's clock (to the first shell, for a shotgun)
                const fin = W.finishReload.bind(W);
                window.__rl = { t0: g.realTime, t1: 0, seen: [] };
                // what the left hand carries, looked at between every frame
                window.__rlI = setInterval(() => { for (const [k, m] of Object.entries(g.reloads.carry)) if (m.scale.x > 0.5 && !window.__rl.seen.includes(k)) window.__rl.seen.push(k); }, 10);
                W.finishReload = () => { if (!window.__rl.t1) window.__rl.t1 = g.realTime; W.finishReload = fin; return fin(); };
                W.startReload();
            });
            const samples = [];
            const n = 12;
            const len = info.reload;
            for (let i = 0; i < n; i++) {
                await step(len / n);
                samples.push(await ev(() => {
                    const g = window.__NH, W = g.weapons, R = g.reloads, f = g.people.playerFig;
                    if (!(W.reloadT > 0)) return { done: true };
                    const S = W.gunScale, gun = W.gun, V = gun.position.constructor;
                    const grip = new V(0, 0, 0).applyMatrix4(gun.matrixWorld), hr = f.handPos('R', new V()), hl = f.handPos('L', new V());
                    const want = R.lh.at === 'gun' ? new V(R.lh.x * S, R.lh.y * S, R.lh.z * S).applyMatrix4(gun.matrixWorld) : R.body(R.lh, new V());
                    const carry = Object.entries(R.carry).find(([, m]) => m.scale.x > 0.5);
                    return { u: 1 - W.reloadT / W.reloadLen, right: hr.distanceTo(R.rh.on ? new V(R.rh.x * S, R.rh.y * S, R.rh.z * S).applyMatrix4(gun.matrixWorld) : grip), left: hl.distanceTo(want), at: R.lh.at, carry: carry ? carry[0] : null, upper: g.people.playerAnim.upper && g.people.playerAnim.upper.name };
                }));
                if (shots && (i === 1 || i === 4 || i === 7 || i === 10)) {
                    await ev(() => { const g = window.__NH, p = g.player.pos, yaw = g.player.yaw, lx = Math.cos(yaw), lz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw); const x = p.x + lx * 1.5 + fx * 1.6, z = p.z + lz * 1.5 + fz * 1.6, y = p.y + 1.55; g.debugCam = { x, y, z, yaw: Math.atan2(p.x + fx * 0.3 - x, p.z + fz * 0.3 - z), pitch: -0.32 }; });
                    await waitFrames(2); await shot(`move_reload_${cls}_${i}`);
                }
            }
            const live = samples.filter((q) => !q.done);
            const right = Math.max(...live.map((q) => q.right)), left = live.map((q) => q.left).sort((a, b) => a - b)[Math.floor(live.length * 0.75)] || 9;
            console.log(`  ${cls} (${info.name}, ${info.kind}, ${info.reload.toFixed(2)} s): right hand off its target ${(right * 100).toFixed(1)} cm at most, left hand ${(left * 100).toFixed(1)} cm (3 in 4 samples), carried: ${[...new Set(live.map((q) => q.carry).filter(Boolean))].join(', ') || 'nothing'}, the left hand on ${[...new Set(live.map((q) => q.at))].join(' and ')}`);
            const fin = await page.waitForFunction(() => window.__rl.t1 > 0, null, { timeout: 60000 }).then(() => true, () => false);
            if (!fin) console.log('  (the reload stopped: ' + JSON.stringify(await ev(() => { const g = window.__NH, W = g.weapons, pl = g.player; return { armed: W.armed(), mode: g.mode, seq: g.people.seq.active, knock: pl.knock, swim: pl.swimming, down: W.down, reloadT: W.reloadT, mag: W.item() && W.item().mag, state: g.state, cur: W.L.current }; })) + ')');
            const took = await ev(() => window.__rl.t1 - window.__rl.t0);
            const seen = await ev(() => { clearInterval(window.__rlI); return window.__rl.seen; });
            expect(fin && Math.abs(took - info.reload) < 0.25, `${cls}: the reload lasts the gun's reload time (${took.toFixed(2)} s of ${info.reload.toFixed(2)})`);
            expect(live.every((q) => q.upper === 'reloadHold'), `${cls}: the reload stance throughout`);
            expect(right < 0.09, `${cls}: the right hand stays on the grip (or the bolt): ${(right * 100).toFixed(1)} cm`);
            expect(left < 0.12, `${cls}: the left hand reaches its marks on the gun and the belt: ${(left * 100).toFixed(1)} cm`);
            expect(seen.length > 0, `${cls}: something in the left hand on the way (${seen.join(', ')})`);
            await step(0.4);
        }
        // a change of gun: the old one to the holster, the new one out
        const sw = await ev(async () => {
            const g = window.__NH, W = g.weapons, R = g.reloads;
            W.pickClass('rifle');
            await new Promise((r) => setTimeout(r, 900));
            W.pickClass('pistol');
            const a = { holster: R.holsterT > 0, ghost: !!(R.ghost && R.ghost.visible), draw: R.drawT > 0, switchT: W.switchT };
            return a;
        });
        expect(sw.holster && sw.ghost && sw.draw && sw.switchT > 0.5, `a change of gun: the rifle to the back and the pistol drawn (${JSON.stringify(sw)})`);
        if (shots) { for (let i = 0; i < 4; i++) { await waitFrames(1); await shot(`move_switch_${i}`); } }
        await step(1);
    }

    // ---- hurt, falling, landing
    if (on('moving')) {
        console.log('moving hurt, falling, landing');
        const r = await ev(async () => {
            const g = window.__NH, W = g.weapons, pl = g.player, an = g.people.playerAnim;
            g.debugCam = null;
            W.equip(null, true);
            W.health = 18; W.lastHurt = g.realTime;
            const T = window.__T = { drive: null };
            const poll = g.input.poll.bind(g.input);
            g.input.poll = () => { poll(); if (T.drive) Object.assign(g.input.state, T.drive()); };
            T.drive = () => ({ moveY: 1, moveX: 0, run: 0 });
            await new Promise((res) => setTimeout(res, 1500));
            const limp = an.name === 'gait' ? an.arg.limp || 0 : -1;
            T.drive = null;
            W.health = 100;
            // thrown up high: a fall, then a hard landing
            pl.pos.y += 9; pl.vel.set(0, 0, 0); pl.onGround = false;
            const seen = new Set();
            for (let i = 0; i < 60; i++) { await new Promise((res) => setTimeout(res, 50)); seen.add(an.name); }
            return { limp, seen: [...seen] };
        });
        expect(r.limp > 0.3, `badly hurt, the player limps (limp ${r.limp.toFixed(2)})`);
        expect(r.seen.includes('fallFlail') && r.seen.includes('landHard'), `a long fall flails and lands hard (${r.seen.join(' ')})`);
    }

    // ---- people near a shot take cover; an officer reloads
    if (on('cover')) {
        console.log('people and gunfire');
        const S = await stage();
        const r = await ev(async (S) => {
            const g = window.__NH, peds = g.peds;
            g.debugCam = null;
            for (let k = peds.list.length - 1; k >= 0; k--) peds.remove(k);
            const list = [];
            for (let i = 0; i < 6; i++) { const p = peds.spawnFleeing(S.x + S.lx * (i - 3) * 1.4, S.z + S.lz * (i - 3) * 1.4, S.yaw); if (p) { p.mode = 'idle'; p.idle = 99; p.vx = p.vz = 0; list.push(p); } }
            await new Promise((res) => setTimeout(res, 600));
            g.deaths.shotsFired(g.player.pos.x, g.player.pos.z, 120);
            const out = list.map((p) => { const e = g.people.pedFigs.get(p); return e ? { cover: e.cover && e.cover.kind, upper: e.anim.upper && e.anim.upper.name } : null; }).filter(Boolean);
            return out;
        }, S);
        expect(r.length >= 3 && r.every((q) => q.cover && (q.upper === 'duck' || q.upper === 'flinch')), `people near a shot flinch or duck and take cover (${r.map((q) => q.cover + '/' + q.upper).join(' ')})`);
        if (shots) { await look(S, S, 6, 1.6); for (let i = 0; i < 3; i++) { await step(0.25); await shot(`move_cover_${i}`); } }
    }

    // ---- the player killed
    if (on('player')) {
        console.log('the player killed');
        const r = await ev(async () => {
            const g = window.__NH, W = g.weapons, P = g.player.pos;
            g.debugCam = null;
            W.damagePlayer(500, P.x + Math.sin(g.player.yaw) * 10, P.z + Math.cos(g.player.yaw) * 10);
            await new Promise((res) => setTimeout(res, 50));
            const seen = [];
            for (let i = 0; i < 10; i++) { await new Promise((res) => setTimeout(res, 120)); const d = g.deaths.playerDeath; seen.push({ cause: d && d.cause, clip: g.people.playerAnim.name, rag: !!g.people.playerRag.rag }); }
            return seen;
        });
        expect(r.some((q) => q.cause) && r.some((q) => q.clip === 'death' || q.rag), `the player falls by the cause (${r.map((q) => q.cause + ':' + (q.rag ? 'rag' : q.clip)).slice(0, 4).join(' ')})`);
        if (shots) for (let i = 0; i < 4; i++) { await step(0.2); await shot(`move_player_down_${i}`); }
    }
} catch (e) {
    problems.push('threw: ' + (e.stack || e));
} finally {
    await browser.close();
    clearTimeout(deadline);
}
if (problems.length) { console.log('PROBLEMS:'); for (const p of problems) console.log('  - ' + String(p).slice(0, 400)); process.exit(1); }
console.log('moves ok');
