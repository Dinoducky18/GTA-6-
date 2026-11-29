// Crew skills and loyalty (game/crew4/skills.js), tested with the game stepped by its own
// frame() and nothing drawn except for the pictures (lite build, 1280 x 720).
//
//   node web/build.mjs --lite && node web/test/crew_skills.mjs       every check
//   node web/test/crew_skills.mjs effects save                        only the checks named
//   NH_NOSHOTS=1 node web/test/crew_skills.mjs                        no pictures
//
// Checks: everyone (the four and the hired hands) has four skills and a loyalty; the skills
// change the AI (the getaway driver's speed and corner grip, the hacker's vault time, the
// crew's aim); a job done raises the part's skill and the loyalty (a fair cut), the leader's
// cut lowers the others' loyalty, a failed job lowers it; under 25 they refuse a call; the
// numbers come back from a save; the phone's Crew app and the board show them.
// Pictures (web/test/shots/r12-crew/): the Crew app, the board. Exit 1 on any failed check,
// console error or page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots', 'r12-crew');
const noShots = !!process.env.NH_NOSHOTS;
if (!noShots) fs.mkdirSync(shotDir, { recursive: true });
const want = process.argv.slice(2);
const log = (...a) => console.log('[crew_skills]', ...a);
const deadline = setTimeout(() => { console.error('[crew_skills] timed out'); process.exit(3); }, 30 * 60 * 1000);
const errors = [], results = [], checks = [];
const check = (name, what, run) => checks.push({ name, what, run });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => {
    try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`));
const ev = (fn, arg) => page.evaluate(fn, arg);

const fresh = () => ev(() => {
    const g = window.__NH, M = g.missions;
    if (M.current) M.abort();
    if (M.screens.endShown) M.screens.endAct('ok');
    if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); g.ui.showHud(true); }
    g.debugCam = null;
    if (g.mode === 'drive') g.exitVehicle(true);
    if (g.crimes) g.crimes.clearWanted('', { quiet: true });
    g.weapons.down = false; g.weapons.health = 100;
    M.state.done.prologue = { n: 1, best: 1 };
    for (const c of g.roster.chars) c.wanted = 0;
    for (const id of g.crewCall.fourIds()) { const p = M.plan(id); p.call = null; p.cut = 'even'; }
    g.hour = 11;
    g.settings.slowmo = 'off';
    if (g.phone.isOpen) g.phone.hide();
    for (let i = 0; i < 3; i++) g.frame();
});
const reload = (slot) => ev((slot) => { const g = window.__NH; g.save(slot, true); const ok = g.saveOk; g.startGame(false); g.startGame(true, slot); return ok; }, slot);
const step = () => ev(() => { const M = window.__NH.missions, m = M.current; return m && m.o ? { type: m.o.def.type, i: m.i } : { none: true }; });
const autoStep = (frames = 30) => ev((frames) => { const g = window.__NH, M = g.missions, s = M.current && M.current.o; M.auto(); for (let i = 0; i < frames && M.current && M.current.o === s; i++) g.frame(); return M.current && M.current.o ? M.current.o.def.type : null; }, frames);
// start Corbel Savings (the quiet way) with the usual parts: inside Dez, hacker Tomas, gunman Lena, driver Mara
const startJob = (o = {}) => ev((o) => {
    const g = window.__NH, M = g.missions, F = g.four, id = 'f4_branch', d = M.defs.get(id);
    for (const x of d.needs || []) M.state.done[x] = { n: 1, best: 1 };
    for (const x of d.setups) M.state.done[x.id] = { n: 1, best: 1 };
    delete M.state.done[id];
    const p = F.planOf({ def: d }); p.approach = 'quiet'; p.stage = null; p.play = o.play ?? 1; p.planted = null; p.cut = o.cut || 'even';
    Object.assign(p.roles, { inside: 1, hacker: 3, gunman: 2, driver: 0 });
    M.plan(id).call = null;
    const ok = M.start(id, { force: true, fresh: true });
    for (let i = 0; i < 4; i++) g.frame();
    return ok;
}, o);
const autoUntil = async (type, n = 40) => { for (let k = 0; k < n; k++) { const t = await step(); if (t.none || t.type === type) return t; await autoStep(30); } return step(); };
const finish = async () => { for (let k = 0; k < 40; k++) { const t = await step(); if (t.none) break; await autoStep(30); } return ev(() => { const g = window.__NH, M = g.missions, F = g.four; if (M.screens.endShown) M.screens.endAct('ok'); return { pass: !!(M.lastResult && M.lastResult.pass), why: M.lastResult && M.lastResult.why, lines: M.lastResult && M.lastResult.lines, split: F.lastSplit && { take: F.lastSplit.take, shares: F.lastSplit.shares, cut: F.lastSplit.cut }, last: g.crewSkills.last }; }); };
const snap = () => ev(() => { const C = window.__NH.crewSkills; const o = {}; for (const k of ['c0', 'c1', 'c2', 'c3', 'h:tessa', 'h:juno']) o[k] = C.of(k); return o; });
const numbers = {};

// ---------------------------------------------------------------------- the checks
check('start', 'the four and the hired hands each have driving, hacking, shooting, stealth and a loyalty', async () => {
    await fresh();
    const s = await snap();
    log(`  ${Object.values(s).map((o) => `${o.name}: drv ${Math.round(o.driving * 100)} hack ${Math.round(o.hacking * 100)} shoot ${Math.round(o.shooting * 100)} stealth ${Math.round(o.stealth * 100)} loyal ${o.loyalty}`).join(' | ')}`);
    numbers.start = s;
    for (const o of Object.values(s)) for (const k of ['driving', 'hacking', 'shooting', 'stealth']) if (!(o[k] >= 0 && o[k] <= 1)) return `${o.name} has no ${k}`;
    if (s.c0.loyalty !== 60 || s['h:tessa'].loyalty !== 50) return 'the loyalty did not start at 60 (the four) and 50 (a hand)';
    if (Math.abs(s['h:tessa'].driving - 0.76) > 0.01) return 'a hired driver did not start from her own skill';
    if (!(s.c3.hacking > s.c1.hacking)) return 'Tomas is not the better hacker';
    return null;
});

check('effects', 'the skills change the AI: the driver\'s speed and corner grip, the hacker\'s vault time, the crew\'s aim', async () => {
    await fresh();
    // the driver: a skilled driver's planned speeds against an unskilled one's (crew4/driver.js)
    const drv = await ev(() => {
        const g = window.__NH, G = g.four.getaway, D = G.driver.constructor;
        const lo = new D(g, 0.3), hi = new D(g, 0.95);
        return { corner90: [+lo.turnSpeed(Math.PI / 2).toFixed(1), +hi.turnSpeed(Math.PI / 2).toFixed(1)], corner45: [+lo.turnSpeed(Math.PI / 4).toFixed(1), +hi.turnSpeed(Math.PI / 4).toFixed(1)] };
    });
    log(`  corner speed, skill 0.30 vs 0.95: 90° ${drv.corner90.join(' vs ')} m/s, 45° ${drv.corner45.join(' vs ')} m/s`);
    // the vault time and the aim, before and after Tomas (hacker) and Lena (gunman) have grown
    const vault = async () => {
        if (!(await startJob())) return null;
        await autoUntil('vault4');
        const r = await ev(() => { const g = window.__NH, M = g.missions, F = g.four, m = M.current; return { step: m && m.o && m.o.def.type, dur: m && m.o ? m.o.dur : null, hack: F.skillOf('hacker', 'hacking'), drive: F.getaway.driver.skill, aim: (F.squad.mates.find((x) => x.role === 'gunman') || {}).sk.shooting }; });
        await ev(() => { const M = window.__NH.missions; if (M.current) M.abort(); if (M.screens.endShown) M.screens.endAct('ok'); });
        return r;
    };
    const a = await vault();
    await ev(() => { const C = window.__NH.crewSkills; C.add('c3', 'hacking', 1); C.add('c2', 'shooting', 1); C.add('c0', 'driving', 1); });
    await fresh();
    const b = await vault();
    await ev(() => { const C = window.__NH.crewSkills; delete C.store.p.c3; delete C.store.p.c2; delete C.store.p.c0; });
    log(`  before: ${JSON.stringify(a)}`);
    log(`  after +0.3 hacking (Tomas), shooting (Lena), driving (Mara): ${JSON.stringify(b)}`);
    numbers.effects = { drv, before: a, after: b };
    if (!a || !b || a.step !== 'vault4' || b.step !== 'vault4') return 'the job did not reach the vault';
    if (!(drv.corner90[1] > drv.corner90[0] + 1)) return 'the skilled driver is not faster in corners';
    if (!(b.dur < a.dur - 1)) return `the vault did not get quicker (${a.dur} s, then ${b.dur} s)`;
    if (!(b.aim > a.aim + 0.03)) return 'the gunman\'s aim did not grow';
    if (!(b.drive > a.drive + 0.03)) return 'the getaway driver did not get the grown skill';
    return null;
});

check('job', 'a job done: the part\'s skill rises for each of the crew, loyalty rises (a job done, a fair cut); the end screen says so', async () => {
    await fresh();
    const before = await snap();
    if (!(await startJob())) return 'did not start';
    const r = await finish();
    const after = await snap();
    log(`  ${r.pass ? 'passed' : `FAILED ${r.why}`}; split ${JSON.stringify(r.split)}`);
    log(`  changes: ${JSON.stringify(r.last)}`);
    numbers.job = r.last;
    if (!r.pass) return `the job did not pass: ${r.why}`;
    if (!r.last || r.last.length !== 4) return `the changes were recorded for ${r.last ? r.last.length : 0} people`;
    const tomas = r.last.find((e) => e.key === 'c3'), mara = r.last.find((e) => e.key === 'c0');
    if (!tomas || tomas.skill !== 'hacking' || !(tomas.after > tomas.before)) return 'the hacker\'s hacking did not grow';
    if (!mara || mara.skill !== 'driving' || !(after.c0.driving > before.c0.driving)) return 'the driver\'s driving did not grow';
    if (after.c3.loyalty !== before.c3.loyalty + 10) return `loyalty after a fair job: ${before.c3.loyalty} → ${after.c3.loyalty} (+10 expected)`;
    if (!(r.lines || []).some((l) => /loyalty/.test(l))) return 'the end screen does not show the changes';
    return null;
});

check('cut', 'the leader\'s cut: the player takes two shares, the others lose loyalty; a failed job costs loyalty too', async () => {
    await fresh();
    const before = await snap();
    if (!(await startJob({ cut: 'lead' }))) return 'did not start';
    const r = await finish();
    const mid = await snap();
    log(`  leader's cut: ${JSON.stringify(r.split)}; loyalty ${['c0', 'c2', 'c3'].map((k) => `${mid[k].name} ${before[k].loyalty} → ${mid[k].loyalty}`).join(', ')}`);
    if (!r.pass) return `the job did not pass: ${r.why}`;
    const sh = r.split.shares, who = await ev(() => window.__NH.who);
    const others = Object.keys(sh).filter((k) => +k !== who).map((k) => sh[k]);
    if (r.split.cut !== 'lead' || !(sh[who] > others[0] * 1.8)) return `the player did not take two shares: ${JSON.stringify(sh)}`;
    if (!(mid.c3.loyalty < before.c3.loyalty)) return 'a low cut did not lower loyalty';
    // a failed job
    await fresh();
    if (!(await startJob())) return 'did not start (2)';
    await autoUntil('vault4');
    await ev(() => { const M = window.__NH.missions; M.fail('The test called it off'); for (let i = 0; i < 4; i++) window.__NH.frame(); if (M.screens.endShown) M.screens.endAct('ok'); });
    const end = await snap();
    log(`  a failed job: loyalty ${['c0', 'c2', 'c3'].map((k) => `${end[k].name} ${mid[k].loyalty} → ${end[k].loyalty}`).join(', ')}`);
    numbers.cut = { split: r.split, before, mid, end };
    if (!(end.c3.loyalty <= mid.c3.loyalty - 8)) return 'a failed job did not lower loyalty by 8';
    return null;
});

check('refuse', 'loyalty under 25: a character and a hired hand say no when called, with a line of their own', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, C = g.crewCall, K = g.crewSkills, id = C.job().id, other = [0, 1, 2, 3].find((i) => i !== g.who);
        K.rec(`c${other}`).loyalty = 10; K.rec('h:tessa').loyalty = 12;
        const a = C.call(`c${other}`, id), b = C.call('h:tessa', id);
        K.rec(`c${other}`).loyalty = 60; K.rec('h:tessa').loyalty = 50;
        const c = C.call(`c${other}`, id);
        C.clear(id);
        return { a, b, c };
    });
    log(`  low loyalty: ${JSON.stringify(r.a)} | ${JSON.stringify(r.b)}; loyal again: ${JSON.stringify(r.c && { ok: r.c.ok, reason: r.c.reason })}`);
    if (!r.a || r.a.ok || r.a.reason !== 'loyalty') return 'a character with low loyalty came';
    if (!r.b || r.b.ok || r.b.reason !== 'loyalty') return 'a hired hand with low loyalty came';
    if (!r.c || !r.c.ok) return 'a loyal character did not come';
    return null;
});

check('save', 'the skills and loyalty come back from a save; an old save without them loads with everyone at the start', async () => {
    await fresh();
    await ev(() => { const K = window.__NH.crewSkills; K.add('c1', 'driving', 0.5); K.add('h:tessa', 'stealth', 0.4); K.rec('c1').loyalty = 33; });
    const a = await snap();
    const ok = await reload('crewskills');
    const b = await snap();
    log(`  before: Dez driving ${a.c1.driving.toFixed(3)}, Tessa stealth ${a['h:tessa'].stealth.toFixed(3)}, Dez loyalty ${a.c1.loyalty}; after the reload: ${b.c1.driving.toFixed(3)}, ${b['h:tessa'].stealth.toFixed(3)}, ${b.c1.loyalty}`);
    if (!ok) return 'the save failed';
    if (!(a.c1.driving > 0.5) || Math.abs(a.c1.driving - b.c1.driving) > 1e-6 || Math.abs(a['h:tessa'].stealth - b['h:tessa'].stealth) > 1e-6 || b.c1.loyalty !== 33) return 'the numbers did not come back';
    // an old save (no crewSkills in it)
    const old = await ev(() => { const g = window.__NH; delete g.progress.crewSkills; g.save('crewold', true); g.startGame(false); g.startGame(true, 'crewold'); const K = g.crewSkills; return { ok: g.saveOk, c1: K.of('c1'), store: !!K.store }; });
    if (!old.ok || old.c1.loyalty !== 60) return 'an old save did not load with the starting loyalty';
    return null;
});

check('ui', 'the phone\'s Crew app and the planning board show each one\'s skills and loyalty; pictures', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions, C = g.crewCall, id = C.job().id;
        C.call('h:juno', id);
        g.phone.show(); g.phone.openApp('crew');
        for (let i = 0; i < 2; i++) g.frame();
        const phone = document.querySelectorAll('.ph-skills').length, bars = document.querySelectorAll('.ph-skills .cskill').length;
        return { phone, bars, id };
    });
    if (!noShots) {
        await ev(() => { const g = window.__NH; g.noDraw = false; g.ui.subtitle('', 0.01); for (let i = 0; i < 3; i++) g.frame(); });
        await page.screenshot({ path: path.join(shotDir, 'crew-app-skills.jpg'), type: 'jpeg', quality: 85 });
    }
    const b = await ev(() => {
        const g = window.__NH, M = g.missions, C = g.crewCall;
        g.phone.hide(); C.clear(C.job().id);
        M.state.done.f4b_meet = { n: 1, best: 1 };
        M.board('f4_branch');
        for (let i = 0; i < 2; i++) g.frame();
        const n = document.querySelectorAll('#hbbody [data-skills]').length, cut = document.querySelectorAll('#hbbody [data-do="cut"]').length;
        return { n, cut };
    });
    if (!noShots) {
        await ev(() => { const el = document.querySelector('#hbbody [data-skills]'); if (el) el.scrollIntoView({ block: 'center' }); for (let i = 0; i < 2; i++) window.__NH.frame(); });
        await page.screenshot({ path: path.join(shotDir, 'board-skills.jpg'), type: 'jpeg', quality: 85 });
    }
    await ev(() => { const g = window.__NH, S = g.missions.screens; S.act({ do: 'hclose' }); g.noDraw = true; });
    log(`  phone: ${r.phone} rows with bars (${r.bars} bars); board: ${b.n} people with bars, ${b.cut} cut buttons`);
    numbers.ui = { ...r, board: b };
    if (r.phone < 5) return `the Crew app showed bars on ${r.phone} rows`;
    if (b.n !== 4 || b.cut !== 2) return 'the board did not show the four with bars and the cut choice';
    return null;
});

// ---------------------------------------------------------------------- run
try {
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 1500)}`);
    await ev(() => {
        const g = window.__NH;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5, softBody: false, disasters: 'off' });
        g.applySettings();
        g.noDraw = true; g.clock.getDelta = () => 1 / 30;
        document.getElementById('btn-play').click();
    });
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await ev(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; for (let i = 0; i < 3; i++) g.frame(); });
    for (const c of checks) {
        if (want.length && !want.some((w) => c.name.includes(w))) continue;
        const t0 = Date.now();
        let why;
        try { why = await c.run(); } catch (e) { why = `the check itself failed: ${e.message.split('\n')[0]}`; }
        results.push({ name: c.name, pass: !why });
        log(`${why ? 'FAIL' : 'pass'} ${c.name} (${Math.round((Date.now() - t0) / 1000)} s)${why ? `: ${why}` : ''}`);
    }
} catch (e) {
    errors.push(`run: ${e.message}`);
}
log(`numbers: ${JSON.stringify(numbers)}`);
const passed = results.filter((r) => r.pass).length;
log(`${passed} of ${results.length} checks passed`);
if (errors.length) log(`errors:\n  ${errors.slice(0, 12).join('\n  ')}`);
clearTimeout(deadline);
await browser.close();
process.exit(passed === results.length && !errors.length ? 0 : 1);
