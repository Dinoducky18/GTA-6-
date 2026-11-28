// Street events and reputation (game.street, web/src/game/events/), played in the game.
//
//   node web/build.mjs --lite && node web/test/street_events.mjs [part ...]
//
// Parts (all when none is named):
//   kinds    every event type is forced near the player, starts (people/cars made, a blip on
//            the map), and BOTH choices are taken (E and G); the physical part the player does
//            (bringing a robber down, driving to the hospital ...) is done by the event's
//            solve() and the event's own code sees it and ends it; the outcome and the change
//            of reputation are checked against the table below
//   keys     a robbery is stopped with the real E key (the hint, the key, the fight)
//   rules    nothing starts during a mission, a phone call or with the setting Off; the
//            cool-down holds; with Normal one at a time; one starts by itself when allowed
//   rep      reputation tiers, the police letting a hero off, the shop discount, the
//            pause chip, the phone's Street app, posts in the feed
//   save     reputation saved and loaded; an old save and rubbish load as nothing
//   cost     script time per frame with nothing running and with an event running
//   shots    1280x720 JPEG pictures in web/test/shots/r11-events/
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots', 'r11-events');
fs.mkdirSync(shotDir, { recursive: true });
const ALL = ['kinds', 'keys', 'rules', 'rep', 'save', 'cost', 'shots'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => !parts.length || parts.includes(p);

const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[street] ${s}`);

// which way the reputation goes for each choice (+1 up, -1 down, 0 unchanged)
const EXPECT = {
    robbery: [1, -1], crash: [1, 1], chase: [1, -1], race: [-1, 0], ride: [1, 0], snatch: [1, -1], breakdown: [1, -1],
    gang: [1, -1], tourist: [1, -1], hitrun: [1, 1], armored: [1, -1], gator: [1, 0], boat: [1, 1],
};
const MODE = { robbery: 'foot', crash: 'car', chase: 'car', race: 'car', ride: 'car', snatch: 'foot', breakdown: 'car', gang: 'foot', tourist: 'foot', hitrun: 'car', armored: 'foot', gator: 'car', boat: 'foot' };

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|pointer lock|PointerLock/i.test(m.text())) console.log(`  console error: ${m.text().slice(0, 200)}`); if (m.type() === 'warning' && /street event/.test(m.text())) console.log(`  warning: ${m.text().slice(0, 300)}`); });
const ev = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, arg, timeout = 240000) => page.waitForFunction(fn, arg, { timeout, polling: 50 });
const frames = async (n = 2) => { const f0 = await ev(() => window.__NH.stats.frames); await until((f) => window.__NH.stats.frames >= f, f0 + n); };
const draw = (on) => ev((v) => { window.__NH.noDraw = !v; }, on);
const pic = async (name) => { await draw(true); await frames(4); await page.screenshot({ path: path.join(shotDir, `${name}.jpg`), type: 'jpeg', quality: 88, timeout: 600000 }); await draw(false); };

try {
    await page.goto(pathToFileURL(html).href);
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing');
    await draw(false);
    await frames(10);
    const base = await ev(() => { const g = window.__NH, S = g.street; return S ? { on: true, setting: g.settings.streetEvents, rep: S.rep, tier: S.tier, kinds: Object.keys(S.constructor && window.__NH.street ? window.__NH.street : {}) } : { on: false }; });
    check(base.on, 'game.street is installed');
    check(base.setting === 'normal', `the setting defaults to Normal (${base.setting})`);
    const settingRow = await ev(() => { const f = document.getElementById('settingsform'); return !!f && /Street events/.test(f.textContent); });
    check(settingRow, 'the settings form has a "Street events" row');

    // helpers in the page: the player on foot or in a car, everything quiet
    await ev(() => {
        const g = window.__NH;
        window.__st = {
            quiet() {
                const g = window.__NH;
                if (g.crimes && g.crimes.clearWanted) { try { g.crimes.clearWanted('test'); } catch (e) { /* */ } }
                if (g.police) { g.police.wanted = 0; }
                if (g.weapons) { g.weapons.health = 100; g.weapons.down = false; }
                g.street.clear(); g.street.gapUntil = g.realTime + 1e6; g.street.coolKind = {};
                // (cars an earlier event left at the kerb are taken away: every event here starts at the same spot)
                for (const v of g.vehicles.slice()) if (v !== g.ownCar && v !== g.vehicle && !v.slot && !v.policeCar) g.removeVehicle(v);
            },
            foot() { const g = window.__NH; if (g.mode === 'drive' && g.vehicle) { g.vehicle.vel.set(0, 0, 0); g.exitVehicle(true); } },
            car() { const g = window.__NH; if (g.mode !== 'drive') { const c = g.ownCar; const P = g.player.pos; c.place(P.x + 3, g.world.groundAt(P.x + 3, P.z), P.z, c.group.rotation.y); g.enterVehicle(c, true); } if (g.vehicle) { g.vehicle.vel.set(0, 0, 0); } },
            home: null,
        };
        window.__st.home = { x: g.playerPos().x, z: g.playerPos().z };
    });
    const goHome = () => ev(() => { const g = window.__NH, h = window.__st.home; if (g.mode === 'drive') { const v = g.vehicle; v.place(h.x, g.world.groundAt(h.x, h.z), h.z, v.group.rotation.y); v.vel.set(0, 0, 0); } else { g.player.pos.x = h.x; g.player.pos.z = h.z; g.player.pos.y = g.world.groundAt(h.x, h.z) + 0.1; } });

    // a spot for each event that needs a particular place (the Everglades, a Keys dock)
    const placeFor = async (kind) => {
        if (kind === 'boat') {
            return ev(() => {
                const g = window.__NH, F = g.fleet, P = g.playerPos();
                let best = null;
                for (const sl of F.slots) if (sl.kind === 'boat') { const d = Math.hypot(sl.x - P.x, sl.z - P.z); if (!best || d < best.d) best = { sl, d }; }
                if (!best) return false;
                const nr = g.world.plan.nearestRoad(best.sl.x, best.sl.z, 200);
                if (!nr) return false;
                g.player.pos.x = nr.x; g.player.pos.z = nr.z; g.player.pos.y = g.world.groundAt(nr.x, nr.z) + 0.1;
                g.world.focus(nr.x, nr.z);
                return true;
            });
        }
        return true;
    };

    if (run('kinds')) {
        log('every event type, both choices');
        const kinds = process.env.NH_KINDS ? process.env.NH_KINDS.split(',') : Object.keys(EXPECT);   // (NH_KINDS=robbery,crash: only those)
        for (const kind of kinds) {
            for (const n of [1, 2]) {
                await ev(() => window.__st.quiet());
                await goHome();
                await ev((m) => { if (m === 'foot') window.__st.foot(); else window.__st.car(); }, MODE[kind]);
                await frames(3);
                if (!(await placeFor(kind))) { check(false, `${kind}: a place for it`); continue; }
                await frames(3);
                const st = await ev((kind) => {
                    const g = window.__NH, S = g.street, r0 = S.rep;
                    let e = null;
                    for (let k = 0; k < 6 && !e; k++) e = S.force(kind);
                    if (!e) return { ok: false, why: S.lastWhy };
                    window.__ev = e;
                    const blip = g.blips().some((b) => b.cat === 'street');
                    return { ok: true, r0, blip, peds: e.peds.length, cars: e.cars.length, state: e.state, x: e.x, z: e.z, intro: e.intro };
                }, kind);
                if (!check(st.ok, `${kind} (choice ${n}): starts${st.why ? ` (${st.why})` : ''}`)) continue;
                if (n === 1) check(st.blip, `${kind}: a blip on the map while it runs`);
                // the boat is out on the water: the walk out to it is what solve() stands for
                await frames(4);
                const res = await ev(async ({ n, kind }) => {
                    const g = window.__NH, S = g.street, e = window.__ev;
                    const wait = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); });
                    if (!S.active.includes(e)) return { early: true, h: S.history[S.history.length - 1] };
                    if (kind !== 'snatch') e.choose(n);
                    for (let i = 0; i < 400 && S.active.includes(e); i++) {
                        e.solve();
                        if (kind === 'snatch' && e.state === 'held') e.choose(n);
                        await wait(3);
                    }
                    const h = S.history[S.history.length - 1];
                    return { done: !S.active.includes(e), h, rep: S.rep, state: e.state };
                }, { n, kind });
                const h = res.h || {};
                check(res.done && h.kind === kind && h.result !== 'aborted', `${kind} (choice ${n}): resolves (${h.result || res.state || 'still running'})`);
                const d = (res.rep ?? st.r0) - st.r0, want = EXPECT[kind][n - 1];
                const sign = d > 0 ? 1 : d < 0 ? -1 : 0;
                check(sign === want, `${kind} (choice ${n}): reputation ${want > 0 ? 'up' : want < 0 ? 'down' : 'unchanged'} (${d >= 0 ? '+' : ''}${d})`);
                // (back to neutral for the next one: the tier changes what some events do)
                await ev(() => { const S = window.__NH.street; S.st.rep = 0; });
            }
        }
        const posts = await ev(() => { const SO = window.__NH.social; return SO ? SO.posts.filter((p) => p.topic === 'street').length : -1; });
        check(posts > 0, `the town posts about what the player did in the feed (${posts} posts)`);
    }

    if (run('keys')) {
        log('a robbery with the real keys');
        await ev(() => window.__st.quiet());
        await goHome();
        await ev(() => window.__st.foot());
        await frames(3);
        const s = await ev(() => { const g = window.__NH, e = g.street.force('robbery'); window.__ev = e; return e ? { x: e.x, z: e.z } : null; });
        if (check(!!s, 'a robbery starts')) {
            // walk up: the player put beside them, the hint shows, E is pressed
            await ev(() => { const g = window.__NH, e = window.__ev; g.player.pos.x = e.x + 4; g.player.pos.z = e.z + 4; g.player.pos.y = g.world.groundAt(e.x + 4, e.z + 4) + 0.1; });
            await frames(4);
            const hint = await ev(() => window.__NH.ui.hintText || '');
            check(/E: stop it/.test(hint), `the hint offers the choice ("${hint}")`);
            await page.keyboard.down('KeyE'); await frames(2); await page.keyboard.up('KeyE');
            await frames(3);
            const st = await ev(() => { const g = window.__NH, e = window.__ev; return { state: e.state, hostile: g.jobs.hostiles.has(e.robber) }; });
            check(st.state === 'fight' && st.hostile, `E: the robber turns on the player with his gun (${st.state})`);
            await ev(() => { const g = window.__NH, e = window.__ev; g.peds.shoved(e.robber, 1, 0); });
            await frames(4);
            const h = await ev(() => { const S = window.__NH.street; return S.history[S.history.length - 1]; });
            check(h && h.kind === 'robbery' && h.result === 'stopped', `knocked down: the robbery is stopped (${h && h.result})`);
        }
    }

    if (run('rules')) {
        log('when events may start');
        await ev(() => window.__st.quiet());
        await goHome();
        await ev(() => window.__st.car());
        await frames(3);
        // a mission: nothing starts, and one running is ended
        const m = await ev(async () => {
            const g = window.__NH, S = g.street;
            const wait = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); });
            const e = S.force('crash');
            g.noSwitch = 'Not during this mission';
            const busy = S.busy();
            await wait(3);
            const ended = !S.active.includes(e);
            S.gapUntil = 0; g.settings.streetEvents = 'many';
            const t0 = g.realTime; let started = 0;
            while (g.realTime - t0 < 12) { await wait(5); if (S.active.length) started++; }
            g.noSwitch = null;
            return { busy, ended, started };
        });
        check(m.busy === 'mission', `busy() says "mission" during a mission (${m.busy})`);
        check(m.ended, 'a mission starting ends a running event');
        check(m.started === 0, 'nothing starts during a mission (12 s of game time on Many)');
        // a phone call
        const ph = await ev(async () => {
            const g = window.__NH, S = g.street;
            const wait = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); });
            S.clear(); S.gapUntil = 0;
            g.phone.ring('Test', 8);
            const busy = S.busy();
            const t0 = g.realTime; let started = 0;
            while (g.realTime - t0 < 6 && g.phone.callT > 0) { await wait(5); if (S.active.length) started++; }
            return { busy, started };
        });
        check(ph.busy === 'phone' && ph.started === 0, `nothing starts during a phone call (${ph.busy}, ${ph.started})`);
        // Off
        const off = await ev(async () => {
            const g = window.__NH, S = g.street;
            const wait = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); });
            S.clear(); g.settings.streetEvents = 'off'; S.gapUntil = 0; g.phone.callT = 0;
            const t0 = g.realTime; let started = 0;
            while (g.realTime - t0 < 10) { await wait(5); if (S.active.length) started++; }
            return { started };
        });
        check(off.started === 0, 'with the setting Off nothing starts');
        // the cool-down, then one starts by itself, and only one at a time on Normal
        const cd = await ev(async () => {
            const g = window.__NH, S = g.street;
            const wait = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); });
            g.settings.streetEvents = 'normal'; S.coolKind = {};
            let e = null;
            for (const k of ['crash', 'ride', 'race', 'chase', 'hitrun', 'breakdown', 'crash', 'ride']) { e = S.force(k); if (e) break; }
            const kind = e && e.kind;
            if (e) S.finish(e, 'ignored', {});
            const gap = S.gapUntil - g.realTime;
            const t0 = g.realTime; let during = 0;
            while (g.realTime - t0 < 8) { await wait(5); if (S.active.length) during++; }
            // the gap over: one starts by itself (the director's own choice of kind)
            S.gapUntil = g.realTime; S.lookT = 0;
            const t1 = g.realTime; let first = null, most = 0;
            while (g.realTime - t1 < 60) {
                await wait(5);
                if (S.active.length && !first) first = S.active[0].kind;
                most = Math.max(most, S.active.length);
                if (first && g.realTime - t1 > 25) break;
            }
            return { kind, gap, during, first, most };
        });
        check(cd.gap >= 100, `after an event the next waits (Normal: ${Math.round(cd.gap)} s)`);
        check(cd.during === 0, 'nothing starts during the cool-down');
        check(!!cd.first, `when the gap is over, one starts by itself (${cd.first})`);
        check(cd.most <= 1, `Normal: one at a time (${cd.most} at most)`);
    }

    if (run('rep')) {
        log('reputation');
        await ev(() => window.__st.quiet());
        const r = await ev(() => {
            const g = window.__NH, S = g.street, out = {};
            S.st.rep = 0; out.t0 = S.tier;
            S.addRep(30, 'test: a good deed'); out.t1 = S.tier; out.label = S.label();
            // the police let a hero off speeding about half the time
            g.police.wanted = 0; S.letOff = 0; let raised = 0;
            for (let i = 0; i < 40; i++) { g.police.crime('speeding', g.playerPos()); if (g.police.wanted > 0) { raised++; g.police.wanted = 0; } }
            out.letOff = S.letOff; out.raised = raised;
            // the shop: a tenth back for a hero
            const m0 = g.money;
            try {
                const ST = g.stores, L = g.loadouts[g.who];
                L.health = 50;
                const P = g.panel, pay0 = P.pay;
                P.pay = (amt) => { g.money -= amt; return true; };
                ST.buyItem({ id: 'test', name: 'Test shop' }, { name: 'Test sandwich', heal: 10, price: 100 });
                P.pay = pay0;
            } catch (e) { out.shopErr = String(e); }
            out.spent = m0 - g.money;
            // the pause screen and the phone app
            g.drawPauseMap(); out.chip = /Reputation/.test(document.getElementById('pausestats').textContent);
            g.phone.show('street'); out.app = /Reputation/.test(document.getElementById('phone') ? document.getElementById('phone').textContent : document.body.textContent); g.phone.hide();
            S.addRep(-70, 'test: a bad deed'); out.t2 = S.tier;
            S.st.rep = 0;
            return out;
        });
        check(r.t0 === 'neutral' && r.t1 === 'hero' && r.t2 === 'feared', `tiers: neutral, hero at +30, feared at -40 (${r.t0}, ${r.t1}, ${r.t2})`);
        check(r.letOff > 5 && r.raised > 5, `a hero is let off speeding about half the time (${r.letOff} let off, ${r.raised} reported)`);
        check(r.spent === 90, `a hero pays $90 for a $100 item (${r.spent}${r.shopErr ? `, ${r.shopErr}` : ''})`);
        check(r.chip, 'the pause screen shows the reputation');
        check(r.app, 'the phone\'s Street app shows the reputation');
    }

    if (run('save')) {
        log('saved and loaded');
        await ev(() => window.__st.quiet());
        const s = await ev(async () => {
            const g = window.__NH, S = g.street;
            S.st.rep = 0; S.addRep(42, 'test: saved'); S.st.done.robbery = 3;
            g.save('slot3', true);
            S.st.rep = -5;
            return { ok: g.saveOk };
        });
        check(s.ok, 'the game saves');
        await ev(() => window.__NH.startGame(true, 'slot3'));
        await until(() => window.__NH.state === 'playing');
        await frames(5);
        const l = await ev(() => { const S = window.__NH.street; return { rep: S.rep, tier: S.tier, robberies: S.st.done.robbery, log: S.st.log.length, active: S.active.length }; });
        check(l.rep === 42 && l.tier === 'hero' && l.robberies === 3 && l.log > 0, `reputation comes back (${JSON.stringify(l)})`);
        const junk = await ev(() => { const g = window.__NH, S = g.street; g.progress.street = { rep: 'lots', done: [1, 2], log: 'x' }; const a = S.rep; delete g.progress.street; const b = S.rep; return { a, b, tier: S.tier }; });
        check(junk.a === 0 && junk.b === 0 && junk.tier === 'neutral', `rubbish or nothing in a save loads as neutral (${JSON.stringify(junk)})`);
    }

    if (run('cost')) {
        log('script time per frame');
        await ev(() => window.__st.quiet());
        await goHome();
        await ev(() => window.__st.car());
        await frames(3);
        const c = await ev(async () => {
            const g = window.__NH, S = g.street, out = {};
            const wait = (k) => new Promise((r) => { const f0 = g.stats.frames; const t = () => (g.stats.frames >= f0 + k ? r() : setTimeout(t, 5)); t(); });
            const reset = () => { const C = S.cost; C.frames = 0; C.ms = 0; C.max = 0; C.activeFrames = 0; C.activeMs = 0; C.activeMax = 0; };
            const read = () => { const C = S.cost; return { frames: C.frames, avg: +(C.ms / Math.max(1, C.frames)).toFixed(4), max: +C.max.toFixed(3), active: C.activeFrames, activeAvg: +(C.activeMs / Math.max(1, C.activeFrames)).toFixed(4), activeMax: +C.activeMax.toFixed(3) }; };
            reset(); await wait(200); out.idle = read();
            for (const kind of ['chase', 'crash', 'gang']) {
                S.clear(); S.coolKind = {};
                if (kind === 'gang') window.__st.foot();
                const e = S.force(kind);
                if (!e) { out[kind] = null; continue; }
                if (kind === 'chase') e.choose(1);
                reset(); await wait(200); out[kind] = read();
            }
            S.clear();
            return out;
        });
        log(`idle ${JSON.stringify(c.idle)}`);
        for (const k of ['chase', 'crash', 'gang']) log(`${k} ${JSON.stringify(c[k])}`);
        check(c.idle && c.idle.avg < 0.05, `nothing running: ${c.idle && c.idle.avg} ms a frame on average`);
        for (const k of ['chase', 'crash', 'gang']) check(c[k] && c[k].activeAvg < 0.3, `${k} running: ${c[k] && c[k].activeAvg} ms a frame on average (max ${c[k] && c[k].activeMax})`);
        fs.writeFileSync(path.join(shotDir, 'cost.json'), JSON.stringify(c, null, 1));
    }

    if (run('shots')) {
        log('pictures');
        const shoot = async (kind, mode, name, choose, after = 6) => {
            await ev(() => window.__st.quiet());
            await goHome();
            await ev((m) => { if (m === 'foot') window.__st.foot(); else window.__st.car(); }, mode);
            await frames(3);
            const ok = await ev(({ kind, choose }) => {
                const g = window.__NH, e = g.street.force(kind);
                window.__ev = e;
                if (!e) return false;
                if (choose) e.choose(choose);
                // the camera behind the player, looking at the event
                // (9 m from the event, on the player's side, looking at it; the frame counter hidden)
                const P = g.playerPos(), dx = e.x - P.x, dz = e.z - P.z, l = Math.hypot(dx, dz) || 1;
                const cx = e.x - dx / l * 9 + dz / l * 2, cz = e.z - dz / l * 9 - dx / l * 2;
                g.debugCam = { x: cx, y: g.world.groundAt(cx, cz) + 2.6, z: cz, yaw: Math.atan2(e.x - cx, e.z - cz), pitch: -0.16 };
                g.settings.showFps = false;
                return true;
            }, { kind, choose });
            if (!ok) { console.log(`  (no picture of ${kind})`); return; }
            await frames(after);
            await pic(name);
            await ev(() => { window.__NH.debugCam = null; });
        };
        await shoot('robbery', 'foot', '01_robbery');
        await shoot('crash', 'car', '02_crash');
        await shoot('gang', 'foot', '03_gang_fight');
        await shoot('armored', 'foot', '04_armoured_van');
        await shoot('breakdown', 'car', '05_breakdown');
        // the phone's Street app
        await ev(() => { window.__st.quiet(); const g = window.__NH; g.street.addRep(28, 'stopped a shop robbery'); g.phone.show('street'); });
        await frames(4);
        await pic('06_phone_street_app');
        await ev(() => { const g = window.__NH; g.phone.hide(); g.street.st.rep = 0; });
    }
} catch (e) {
    problems.push(`test error: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' ') : e}`);
}
await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s):\n - ${problems.join('\n - ')}` : '\nstreet events: all checks passed');
process.exit(problems.length ? 1 : 0);
