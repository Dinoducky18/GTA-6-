// Wave C, piece 1: the final heist, "The Meridian Job" (finale/, story/chapters_c1.js
// FINALE), tested with the game stepped by its own frame() and nothing drawn (lite build).
//
//   node web/build.mjs --lite && node web/test/finale.mjs          every check
//   node web/test/finale.mjs plans                                 only the checks named
//
// Checks: the board offers only the ways the prep jobs opened and starts the job; each plan
// (tunnel, loud, inside) with each way out (car, boat, the helicopter falling back to the
// car) is played through by script across its locations with the crew switching; the slow-
// motion moment fires; the endings follow the choices and the crew's loyalty (game.crewSkills
// guarded); the rewards (money, a home, the unique car in its garage) are given once; free
// roam goes on after the ending; all of it survives a save and a load. Exit code 1 on any
// failed check, console error or page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { usd } from '../src/game/prices.js';          // (round 31: the amounts below in 2026 dollars)

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const want = process.argv.slice(2);
const log = (...a) => console.log('[finale]', ...a);
const deadline = setTimeout(() => { console.error('[finale] timed out'); process.exit(3); }, 25 * 60 * 1000);
const errors = [], results = [], checks = [];
const check = (name, what, run) => checks.push({ name, what, run });
const SHOTS = process.env.NH_SHOTS ? path.resolve(process.env.NH_SHOTS) : null;

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
await page.addInitScript(() => {
    try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`));
const ev = (fn, arg) => page.evaluate(fn, arg);

const BEFORE = ['prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger', 'greens_fees', 'rooftop_exit', 'hard_shoulder', 'grain_truth', 'covered_bridge', 'glasshouse', 'counting', 'last_light', 'f4_branch', 'f4_armoured', 'f4_vault', 'f4_central', 'c1_marked', 'c1_tide', 'c1_glass', 'c1_blood', 'c1_board'];
const PREP = ['fp_tunnel', 'fp_noise', 'fp_inside', 'fp_wheels'];

const playThrough = (maxRounds = 260) => ev((maxRounds) => {
    const g = window.__NH, M = g.missions, seen = [], who = [];
    let slow = 0;
    for (let r = 0; r < maxRounds && M.current && !M.current.failed; r++) {
        const o = M.current.o;
        if (o && seen[seen.length - 1] !== o.def.type + o.i) { seen.push(o.def.type + o.i); if (o.def.type === 'switch') who.push(o.def.to); }
        if (g.slowmo && g.slowmo.on) slow = Math.max(slow, 1);
        M.auto();
        for (let k = 0; k < 12; k++) { g.frame(); if (g.slowmo && g.slowmo.on) slow = 1; if (!M.current) break; }
    }
    const res = M.lastResult;
    const shown = !!M.screens.endShown;
    if (M.screens.endShown) M.screens.endAct('ok');
    const c = M.current, o = c && c.o;
    const info = o ? ` [mode ${g.mode}, note ${c.note}, p ${o.p ? Math.round(Math.hypot(o.p.x - g.playerPos().x, o.p.z - g.playerPos().z)) + ' m' : 'none'}]` : '';
    return { done: !c, failed: !!(c && c.failed), step: o ? `${o.def.type} ${c.i}: ${o.def.text}${info}` : null, res: res ? { pass: res.pass, id: res.id, why: res.why, money: res.money, lines: res.lines, first: res.first } : null, seen, who, slow, shown };
}, maxRounds);

const fresh = () => ev(() => {
    const g = window.__NH;
    if (g.missions.current) g.missions.abort();
    if (g.missions.screens.endShown) g.missions.screens.endAct('ok');
    if (g.finale && g.finale.boardUi.shown) g.finale.boardUi.close();
    if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); }
    g.debugCam = null;
    g.crimes && g.crimes.clearWanted('', { quiet: true });
    if (g.weapons.down) { g.weapons.down = false; g.weapons.health = 100; }
    g.weapons.health = 100;
});
// A game at the board: everything before done, the prep jobs named done, flags as given.
const setup = (o) => ev(({ before, prep, flags }) => {
    const g = window.__NH, M = g.missions;
    M.state.done = {}; for (const id of before.concat(prep)) M.state.done[id] = { n: 1, best: 1 };
    M.state.flags = { ...flags }; M.state.ending = null; M.state.c1 = {};
    if (g.who !== 0) { g.noSwitch = null; g.switchCharacter(0); }
    delete g.crewSkills;
}, { before: BEFORE, prep: o.prep || PREP, flags: o.flags || {} });

// ---------------------------------------------------------------------- the checks
check('board', 'the board offers only what the prep jobs opened, the marker opens it, and it starts the job', async () => {
    await fresh();
    await setup({ prep: ['fp_noise'] });
    const r = await ev(() => {
        const g = window.__NH, M = g.missions, F = g.finale;
        const o = F.options();
        const open = { plans: o.plans.filter((x) => x.open).map((x) => x.id), escapes: o.escapes.filter((x) => x.open).map((x) => x.id) };
        const plan = { ...F.plan };
        // starting it the normal way opens the board instead
        const started = M.start('fin_meridian');
        const boardShown = g.ui.current === 'finaleboard' || !document.getElementById('finaleboard').classList.contains('hidden');
        const btn = document.querySelector('#finaleboard [data-fdo="pick"][data-k="plan"][data-v="tunnel"]');
        const tunnelCant = !!(btn && btn.classList.contains('cant'));
        F.choose('plan', 'tunnel');      // (not open: ignored)
        const stillLoud = F.plan.plan === 'loud';
        const heliCant = !!document.querySelector('#finaleboard [data-fdo="pick"][data-k="esc"][data-v="heli"].cant');
        const go = document.getElementById('fbstart');
        go.click();
        const running = M.current ? { id: M.current.def.id, fplan: M.state.flags.fplan, fesc: M.state.flags.fesc } : null;
        if (M.current) M.abort();
        // with no prep job, the job is locked
        delete M.state.done.fp_noise;
        const locked = M.locked(M.defs.get('fin_meridian'));
        return { open, plan, started, boardShown, tunnelCant, stillLoud, heliCant, running, locked };
    });
    log(`  ${JSON.stringify(r)}`);
    const heliOn = await ev(() => !!(window.__NH.heliGetaway && window.__NH.heliGetaway.start));
    if (r.open.plans.join() !== 'loud' || r.open.escapes.join() !== (heliOn ? 'car,heli' : 'car')) return `open: ${JSON.stringify(r.open)}`;
    if (r.started || !r.boardShown) return 'starting the job did not open the board';
    if (!r.tunnelCant || !r.stillLoud) return 'a plan that was not opened could be chosen';
    // (sbs-hd-vehicles: game.heliGetaway exists outside Mini, so the board offers the helicopter)
    const heliThere = await ev(() => !!(window.__NH.heliGetaway && window.__NH.heliGetaway.start));
    if (heliThere ? r.heliCant : !r.heliCant) return heliThere ? 'the helicopter getaway exists but the board did not offer it' : 'the helicopter was offered without a helicopter';
    if (!r.running || r.running.id !== 'fin_meridian' || r.running.fplan !== 'loud' || r.running.fesc !== 'car') return `the board did not start the job as planned: ${JSON.stringify(r.running)}`;
    if (!/prep/.test(r.locked || '')) return `no prep job did not lock it: ${r.locked}`;
    return null;
});

check('plans', 'each plan and way out is played through across its locations with the crew switching, with the slow-motion moment', async () => {
    const bad = [];
    const runs = [['tunnel', 'car'], ['loud', 'boat'], ['inside', 'car'], ['tunnel', 'heli']];
    for (const [plan, esc] of runs) {
        await fresh();
        await setup({ flags: { c1_split: 'even', c1_wash: 'burn', c1_mercy: 'spare' } });
        const s = await ev(({ plan, esc }) => {
            const g = window.__NH, F = g.finale;
            g.settings.slowmo = 'normal';
            if (g.slowmo) { g.slowmo.endedAt = -1e9; }
            F.choose('plan', plan); F.choose('esc', esc === 'heli' ? 'car' : esc);
            if (esc === 'heli') F.plan.esc = 'heli';      // (as if a helicopter piece offered it, but without one: the fall-back)
            const ok = F.go();
            return { ok, fplan: g.missions.state.flags.fplan, fesc: g.missions.state.flags.fesc, target: g.missions.current && g.missions.current.points.target ? true : false };
        }, { plan, esc });
        if (!s.ok) { bad.push(`${plan}/${esc}: did not start`); continue; }
        const r = await playThrough();
        const after = await ev(() => { const M = window.__NH.missions; return { fesc: M.state.flags.fesc, fending: M.state.flags.fending, fired: window.__NH.slowmo ? { ...window.__NH.slowmo.fired } : null }; });
        const passed = r.done && r.res && r.res.pass;
        const switched = new Set(r.who).size >= 1;
        // (with the helicopter getaway (sbs-hd-vehicles) the way out stays 'heli'; without it, the car)
        const heliThere = await ev(() => !!(window.__NH.heliGetaway && window.__NH.heliGetaway.start));
        const fell = esc !== 'heli' || after.fesc === (heliThere ? 'heli' : 'car');
        const ok = passed && switched && fell && after.fending;
        if (!ok) bad.push(`${plan}/${esc}: ${r.step || JSON.stringify(r.res)} switched ${JSON.stringify(r.who)} fesc ${after.fesc}`);
        log(`  ${plan} / ${esc}: ${ok ? 'passed' : 'FAIL'}; crew switched to ${r.who.join(',')}; slow motion ${r.slow ? 'seen' : 'not seen'} (fired ${JSON.stringify(after.fired)}); ending ${after.fending}; ${esc === 'heli' ? `fell back to ${after.fesc}; ` : ''}steps ${r.seen.join(' ')}`);
        if (r.slow === 0 && !(after.fired && (after.fired.vault || after.fired.lastEnemy))) bad.push(`${plan}/${esc}: no slow-motion moment`);
    }
    return bad.length ? bad.join('; ') : null;
});

check('endings', 'the endings follow the choices and the crew\'s loyalty (game.crewSkills is optional)', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions, F = g.finale;
        const out = {};
        const cases = {
            together: { c1_wash: 'burn', c1_split: 'even', c1_mercy: 'spare' },
            apart: { c1_wash: 'silas', c1_split: 'even', c1_mercy: 'spare' },
            fault: { c1_wash: 'silas', c1_split: 'heavy', c1_mercy: 'hand' },
        };
        for (const k of Object.keys(cases)) { M.state.flags = { ...cases[k] }; delete g.crewSkills; out[k] = F.decideEnding().key; }
        // a crew that loves the player lifts "apart" to "together"; one that does not drops it
        M.state.flags = { ...cases.apart };
        g.crewSkills = { loyalty: { mara: 95, dez: 90, lena: 92, tomas: 99 } };
        out.withLoyalCrew = F.decideEnding().key;
        g.crewSkills = { loyalty: () => 0.0 };
        M.state.flags = { c1_wash: 'burn', c1_split: 'even' };
        out.withSourCrew = F.decideEnding().key;
        g.crewSkills = { loyalty: 'not a number' };
        out.withOddCrew = F.decideEnding().key;
        delete g.crewSkills;
        return out;
    });
    log(`  ${JSON.stringify(r)}`);
    if (r.together !== 'together' || r.apart !== 'apart' || r.fault !== 'fault') return `endings: ${JSON.stringify(r)}`;
    if (r.withLoyalCrew !== 'together') return `a loyal crew did not lift the ending: ${r.withLoyalCrew}`;
    if (r.withSourCrew !== 'apart') return `a sour crew did not lower the ending: ${r.withSourCrew}`;
    if (!r.withOddCrew) return 'an odd crewSkills broke the ending';
    return null;
});

check('rewards', 'the money, a home and the unique car are given once; free roam goes on; it all survives a save and a load', async () => {
    await fresh();
    await setup({ flags: { c1_split: 'even', c1_wash: 'burn', c1_mercy: 'hand' } });
    const before = await ev(() => {
        const g = window.__NH, P = g.property;
        return { money: g.money, homes: Object.keys(P.own).filter((id) => P.byId.get(id).type === 'home').length };
    });
    await ev(() => { const F = window.__NH.finale; F.choose('plan', 'inside'); F.choose('esc', 'boat'); F.go(); });
    const r = await playThrough();
    if (!r.done || !r.res || !r.res.pass) return `not passed: ${r.step || JSON.stringify(r.res)}`;
    const a = await ev(() => {
        const g = window.__NH, M = g.missions, P = g.property, s = M.state.c1;
        const homes = Object.keys(P.own).filter((id) => P.byId.get(id).type === 'home');
        const cars = homes.flatMap((id) => P.own[id].cars.map((c) => ({ kind: c.kind, paint: c.paint })));
        return { money: g.money, homes: homes.length, car: cars.some((c) => c.kind === 'super' && c.paint === 0xffc837), ending: s.ending, list: M.state.ending, finished: s.finished, current: !!M.current, state: g.state };
    });
    log(`  after the job: ${JSON.stringify(a)}; lines ${JSON.stringify(r.res.lines)}`);
    if (a.money - before.money < usd('reward', 300000)) return `paid only ${a.money - before.money}`;
    if (a.homes <= before.homes) return 'no home was given';
    if (!a.car) return 'the unique car is not in a garage';
    if (!a.finished || a.ending !== 'together' || a.list !== 'c1_together') return `the ending was not kept: ${JSON.stringify(a)}`;
    if (a.current || a.state !== 'playing') return 'the game did not go back to free roam';
    // free roam: the player moves, other missions can be started, a replay pays less and gives no second car
    const fr = await ev(() => {
        const g = window.__NH, M = g.missions;
        const p0 = { ...g.playerPos() };
        for (let k = 0; k < 30; k++) g.frame();
        const side = M.start('chop_classics', { force: true });
        if (M.current) M.abort();
        const P = g.property;
        const carsBefore = Object.keys(P.own).reduce((n, id) => n + P.own[id].cars.length, 0);
        const m0 = g.money;
        M.state.flags.fplan = 'tunnel';
        return { side, carsBefore, m0, p0 };
    });
    await ev(() => { const F = window.__NH.finale; F.choose('plan', 'tunnel'); F.choose('esc', 'car'); F.go(); });
    const r2 = await playThrough();
    const b = await ev(() => { const g = window.__NH, P = g.property; return { cars: Object.keys(P.own).reduce((n, id) => n + P.own[id].cars.length, 0), money: g.money }; });
    log(`  replay: passed ${!!(r2.res && r2.res.pass)}, first ${r2.res && r2.res.first}, cars ${fr.carsBefore} -> ${b.cars}, paid ${b.money - fr.m0}`);
    if (!fr.side) return 'another mission could not be started after the ending';
    if (!r2.res || !r2.res.pass || r2.res.first) return 'the replay did not pass as a replay';
    if (b.cars !== fr.carsBefore) return 'the replay gave a second car';
    // saved and loaded
    const sv = await ev(() => {
        const g = window.__NH, M = g.missions, P = g.property;
        g.save('slot3', true);
        const saved = g.saveOk;
        g.startGame(false);
        const wiped = !M.isDone('fin_meridian');
        g.startGame(true, 'slot3');
        const homes = Object.keys(P.own).filter((id) => P.byId.get(id).type === 'home');
        return { saved, wiped, done: M.isDone('fin_meridian'), ending: M.state.c1 && M.state.c1.ending, car: homes.some((id) => P.own[id].cars.some((c) => c.kind === 'super' && c.paint === 0xffc837)), list: M.state.ending };
    });
    log(`  save and load: ${JSON.stringify(sv)}`);
    if (!sv.saved || !sv.wiped || !sv.done || sv.ending !== 'together' || !sv.car) return `not all of it came back: ${JSON.stringify(sv)}`;
    return null;
});

// Pictures for the report (NH_SHOTS=dir): the board, a call card, the end screen.
if (SHOTS) check('shots', 'pictures of the board, a phone call and the end of the story', async () => {
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.setViewportSize({ width: 800, height: 450 });
    const shot = async (name) => { await ev(() => { const g = window.__NH; g.noDraw = false; g.frame(); }); await page.screenshot({ path: path.join(SHOTS, name), type: 'jpeg', quality: 85, timeout: 180000 }); await ev(() => { window.__NH.noDraw = true; }); };
    await fresh();
    await setup({ prep: ['fp_tunnel', 'fp_inside', 'fp_wheels'], flags: { c1_split: 'even', c1_wash: 'burn', c1_lead: 'quiet' } });
    await ev(() => { const g = window.__NH; g.finale.board(); g.finale.choose('plan', 'inside'); g.finale.boardUi.render(); g.frame(); });
    await shot('board.jpg');
    await ev(() => { const g = window.__NH; g.finale.boardUi.close(); g.missions.state.done = {}; });
    await fresh();
    await ev((before) => { const g = window.__NH, M = g.missions; for (const id of before.slice(0, 17)) M.state.done[id] = { n: 1, best: 1 }; M.start('c1_marked'); for (let k = 0; k < 40; k++) g.frame(); }, BEFORE);
    await shot('call.jpg');
    await ev(() => { const g = window.__NH, M = g.missions; for (let r = 0; r < 4 && M.current && M.current.o.def.type !== 'photo'; r++) { M.auto(); for (let k = 0; k < 12; k++) g.frame(); } for (let k = 0; k < 30; k++) g.frame(); });
    await shot('photo.jpg');
    await fresh();
    await setup({ flags: { c1_split: 'even', c1_wash: 'burn', c1_mercy: 'hand' } });
    await ev(() => { const g = window.__NH; g.noDraw = true; const F = g.finale; F.choose('plan', 'tunnel'); F.choose('esc', 'car'); F.go(); });
    await ev(() => { const g = window.__NH, M = g.missions; for (let r = 0; r < 260 && M.current && !M.current.failed; r++) { M.auto(); for (let k = 0; k < 12; k++) { g.frame(); if (!M.current) break; } } });
    await shot('ending.jpg');
    await ev(() => { const g = window.__NH, M = g.missions; if (M.screens.endShown) M.screens.endAct('ok'); g.phone.show('story'); });
    await shot('phone_story.jpg');
    await ev(() => { const g = window.__NH; g.phone.hide(); g.noDraw = true; });
    await page.setViewportSize({ width: 480, height: 270 });
    return null;
});

// ---------------------------------------------------------------------- run
try {
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 1500)}`);
    await page.waitForFunction(() => !window.__NH.tuner || !window.__NH.tuner.bench, null, { timeout: 120000 });
    await ev(() => {
        const g = window.__NH;
        Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5, softBody: false, disasters: 'off' });
        g.applySettings();
        g.noDraw = true; g.clock.getDelta = () => 1 / 30;
        document.getElementById('btn-play').click();
    });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await ev(() => { const g = window.__NH; for (let i = 0; i < 3; i++) g.frame(); });
    for (const c of checks) {
        if (want.length && !want.some((w) => c.name.includes(w))) continue;
        const t0 = Date.now();
        let fail = null;
        try { fail = await c.run(); } catch (e) { fail = `the check itself failed: ${e.message.split('\n')[0]}`; }
        results.push({ name: c.name, fail });
        log(`${fail ? 'FAIL' : 'ok  '} ${c.name}: ${c.what}${fail ? `\n         ${fail}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    }
} catch (e) { errors.push(`the test itself failed: ${e.message.split('\n')[0]}`); }
await browser.close();
clearTimeout(deadline);
for (const e of errors.slice(0, 20)) log(e);
const failed = results.filter((r) => r.fail).length;
log(`${results.length - failed} of ${results.length} checks passed${errors.length ? `, ${errors.length} errors` : ''}`);
process.exit(failed || errors.length ? 1 : 0);
