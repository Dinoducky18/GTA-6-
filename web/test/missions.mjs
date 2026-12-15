// Missions, heists and the story, tested with the game stepped by its own frame() and
// nothing drawn (lite build, 480 x 270).
//
//   node web/build.mjs --lite && node web/test/missions.mjs            every check
//   node web/test/missions.mjs starts play                            only the checks named
//
// Checks: every mission, set-up and heist starts and its first objective has a place and
// a route; one mission and one heist are played through by script (missions.auto() does
// in the world what the player would) to the payout; a failure offers a retry from the
// checkpoint; progress survives a save and a load; the campaign's choices give the ending
// they should; the interfaces for the phone and properties answer. Exit code 1 on any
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
const log = (...a) => console.log('[missions]', ...a);
const deadline = setTimeout(() => { console.error('[missions] timed out'); process.exit(3); }, 25 * 60 * 1000);
const errors = [], results = [], checks = [];
const check = (name, what, run) => checks.push({ name, what, run });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
await page.addInitScript(() => {
    try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`));
const ev = (fn, arg) => page.evaluate(fn, arg);
const step = (n = 1) => ev((n) => { const g = window.__NH; for (let i = 0; i < n; i++) g.frame(); }, n);

// Play the running mission by script: auto() the step, a few frames, again; the end screen is closed.
const playThrough = (maxRounds = 160) => ev((maxRounds) => {
    const g = window.__NH, M = g.missions, seen = [];
    for (let r = 0; r < maxRounds && M.current && !M.current.failed; r++) {
        const o = M.current.o;
        if (o && seen[seen.length - 1] !== o.def.type + o.i) seen.push(o.def.type + o.i);
        M.auto();
        for (let k = 0; k < 12; k++) { g.frame(); if (!M.current) break; }
    }
    const res = M.lastResult;
    if (M.screens.endShown) M.screens.endAct('ok');
    const c = M.current, o = c && c.o;
    const info = o ? ` [state ${g.state}, screen ${g.ui.current}, step ${o.t.toFixed(1)} s, mode ${g.mode}, note ${c.note}, p ${o.p ? Math.round(Math.hypot(o.p.x - g.playerPos().x, o.p.z - g.playerPos().z)) + ' m' : 'none'}]` : '';
    return { done: !c, failed: !!(c && c.failed), step: o ? `${o.def.type} ${c.i}: ${o.def.text}${info}` : null, res, seen };
}, maxRounds);

const fresh = () => ev(() => {
    const g = window.__NH;
    if (g.missions.current) g.missions.abort();
    if (g.missions.screens.endShown) g.missions.screens.endAct('ok');
    if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); }
    g.debugCam = null;
    g.crimes && g.crimes.clearWanted('', { quiet: true });
    if (g.weapons.down) { g.weapons.down = false; g.weapons.health = 100; }
    g.weapons.health = 100;
});

// ---------------------------------------------------------------------- the checks
check('starts', 'every mission, set-up and heist starts, and its first objective has a place and a route', async () => {
    const ids = await ev(() => window.__NH.missions.list().map((d) => d.id));
    const bad = [];
    for (const id of ids) {
        await fresh();
        const r = await ev((id) => {
            const g = window.__NH, M = g.missions;
            if (M.list().find((d) => d.id === id).kind === 'heist') { for (const s of M.defs.get(id).setups) M.state.done[s.id] = { n: 1, best: 1 }; }
            if (!M.start(id, { force: true })) return { err: 'did not start' };
            // past the opening scene
            for (let k = 0; k < 40 && M.current && M.current.o && M.current.o.def.type === 'scene'; k++) { M.auto(); g.frame(); g.frame(); }
            for (let k = 0; k < 30; k++) g.frame();
            const m = M.current;
            if (!m || !m.o) return { err: 'no step' };
            const o = m.o, t = o.def.type;
            const needsPlace = !['escape', 'lose', 'survive', 'wait', 'switch', 'choice', 'scene'].includes(t);
            const p = o.p || o.from || (o.gates && o.gates[0]) || null;
            if (needsPlace && !p) return { err: `${t}: no place` };
            if (!needsPlace) return { ok: true, t };
            const d = g.nav.routeTo(p.x, p.z);
            const routed = !!(g.nav.objective || g.nav.target);
            const start = M.startOf(m.def);
            if (!start) return { err: 'no start marker' };
            // (routes into the counties can be long until the nav's county road costs are fixed elsewhere)
            return { ok: Number.isFinite(d) && d < 200000 && routed, t, d: Math.round(d), routed, county: g.world.countyAt(start.x, start.z) };
        }, id);
        if (!r.ok) bad.push(`${id}: ${r.err || JSON.stringify(r)}`);
        log(`  ${id}: ${r.ok ? `${r.t}${r.d !== undefined ? `, ${r.d} m by road, county ${r.county}` : ''}` : 'FAIL ' + (r.err || JSON.stringify(r))}`);
    }
    await fresh();
    await ev(() => { const M = window.__NH.missions; M.state.done = {}; });
    return bad.length ? bad.join('; ') : null;
});

check('play', 'a mission is played through by script to the end, with its payout', async () => {
    await fresh();
    const before = await ev(() => { const g = window.__NH; g.missions.state.done.prologue = { n: 1, best: 1 }; return g.money; });
    const ok = await ev(() => window.__NH.missions.start('crane_shift', { force: true }));
    if (!ok) return 'did not start';
    const r = await playThrough();
    if (!r.done || !r.res || !r.res.pass) return `not passed: ${JSON.stringify(r)}`;
    const after = await ev(() => ({ money: window.__NH.money, done: window.__NH.missions.isDone('crane_shift') }));
    log(`  crane_shift passed in ${Math.round(r.res.time)} s, paid ${r.res.money}, steps ${r.seen.join(' ')}`);
    if (!after.done) return 'not marked done';
    if (after.money < before + usd('reward', 2000)) return `paid ${after.money - before}, not the reward`;
    return null;
});

check('heist', 'a heist is planned and played through by script, with the split', async () => {
    await fresh();
    const r0 = await ev(() => {
        const g = window.__NH, M = g.missions;
        for (const id of ['prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger', 'greens_fees', 'rooftop_exit', 'hard_shoulder', 'grain_truth', 'covered_bridge', 'gh_van', 'gh_card']) M.state.done[id] = { n: 1, best: 1 };
        const p = M.plan('glasshouse'); p.approach = 'quiet'; p.roles.inside = 3; p.roles.wheel = 0; p.crew.driver = 'moss'; p.crew.hacker = 'felix'; p.crew.gunman = 'sasha';
        if (g.who !== 0) { g.noSwitch = null; g.switchCharacter(0); }
        const others = g.roster.chars.map((c) => c.money);
        M.board('glasshouse');
        const boardOpen = g.ui.current === 'heistboard' && !document.getElementById('hbstart').classList.contains('cant');
        M.screens.act({ do: 'hstart' });
        return { boardOpen, started: !!M.current, money: g.money, others, why: M.why(M.defs.get('glasshouse')) };
    });
    if (!r0.boardOpen) return 'the board did not offer the job';
    if (!r0.started) return 'the job did not start from the board';
    const r = await playThrough(220);
    if (!r.done || !r.res || !r.res.pass) return `not passed: ${JSON.stringify({ step: r.step, failed: r.failed, seen: r.seen, res: r.res })}`;
    const after = await ev(() => ({ money: window.__NH.money, others: window.__NH.roster.chars.map((c) => c.money), done: window.__NH.missions.isDone('glasshouse'), flags: window.__NH.missions.state.flags }));
    log(`  glasshouse passed: ${r.res.lines.join(' | ')}; steps ${r.seen.join(' ')}`);
    const gained = after.money - r0.money + after.others.reduce((a, b, i) => a + (b - r0.others[i]), 0);
    if (!after.done) return 'not marked done';
    if (gained < usd('reward', 20000)) return `the crew gained only ${gained}`;
    if (after.flags.approach !== 'quiet') return 'the approach was not remembered';
    return null;
});

check('retry', 'a failed mission offers retry from its checkpoint, and quit ends it', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions;
        M.start('blackpine', { force: true });
        for (let k = 0; k < 60 && M.current.o.def.type === 'scene'; k++) { M.auto(); g.frame(); g.frame(); }
        for (let k = 0; k < 10; k++) g.frame();
        const cpI = M.current.cp.i, at = M.current.i;
        g.weapons.knockOut();
        for (let k = 0; k < 3; k++) g.frame();
        const failed = M.current && M.current.failed && M.lastResult && !M.lastResult.pass && g.ui.current === 'missionend';
        M.screens.act({ do: 'endretry' });
        const back = M.current && !M.current.failed && M.current.i === cpI;
        for (let k = 0; k < 10; k++) g.frame();
        M.fail('test');
        M.screens.act({ do: 'endquit' });
        return { failed, back, cpI, at, quit: !M.current, state: g.state };
    });
    if (!r.failed) return `no failure screen: ${JSON.stringify(r)}`;
    if (!r.back) return `retry did not go back to the checkpoint: ${JSON.stringify(r)}`;
    if (!r.quit || r.state !== 'playing') return `quit did not end it: ${JSON.stringify(r)}`;
    return null;
});

check('save', 'mission and heist progress and the story\'s choices survive a save and a load', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions;
        M.state.flags.trust = 'hester';
        M.state.rep = 77;
        M.plan('glasshouse').setups = ['gh_van', 'gh_card'];
        g.save('slot2', true);
        const saved = g.saveOk;
        g.startGame(false);
        const wiped = !M.isDone('crane_shift') && !M.state.flags.trust;
        g.startGame(true, 'slot2');
        return { saved, wiped, crane: M.isDone('crane_shift'), heist: M.isDone('glasshouse'), trust: M.state.flags.trust, rep: M.state.rep, setups: M.plan('glasshouse').setups.length, approach: M.plan('glasshouse').approach };
    });
    if (!r.saved) return 'not saved';
    if (!r.wiped) return 'a new game kept the progress';
    if (!r.crane || !r.heist || r.trust !== 'hester' || r.rep !== 77 || r.setups < 2 || r.approach !== 'quiet') return `not all of it came back: ${JSON.stringify(r)}`;
    return null;
});

check('story', 'the acts open in order, the choices give their endings, the phone and property interfaces answer', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions;
        // (round 28: the Mini edition leaves the story out, core/edition.js 'story', game.js installStory)
        if (window.__NH_EDITION === 'mini' && !M.defs.get('prologue')) return { skipped: true, mini: true };
        M.state.done = {}; M.state.flags = {};
        const a1 = M.available();
        const lockedAct2 = M.defs.get('greens_fees') ? !!M.locked(M.defs.get('greens_fees')) : 'absent';
        // the phone: an offer, and told when a mission is done
        let told = null;
        M.on('done', (e) => { told = e.id; });
        const offered = M.offer('prologue', 'Odile');
        const listed = M.info('prologue').offered === 'Odile';
        // a property that is given and one that is asked for (another part of the game supplies them)
        g.properties = { owned: new Set(), owns(id) { return this.owned.has(id); }, give(id) { this.owned.add(id); } };
        M.defs.get('night_class').requires = { property: 'nightclub' };
        M.defs.get('prologue').reward = { ...M.defs.get('prologue').reward, property: 'nightclub' };
        // the opening, by script
        M.start('prologue');
        const trail = [];
        for (let r = 0; r < 60 && M.current; r++) { M.auto(); for (let k = 0; k < 10; k++) g.frame(); const c = M.current; if (c) { const o = c.o; const t = `${o && o.def && o.def.type}:${c.step}${c.failed ? ':F' : ''}`; if (trail[trail.length - 1] !== t) trail.push(t); } }
        window.__trail = { trail, cur: M.current ? { failed: M.current.failed, why: M.current.failWhy || M.current.reason || null, text: document.getElementById('mission-obj') ? document.getElementById('mission-obj').textContent : null } : null };
        if (M.screens.endShown) M.screens.endAct('ok');
        const opened = M.isDone('prologue') && told === 'prologue' && g.properties.owns('nightclub') && !M.locked(M.defs.get('night_class'));
        M.defs.get('night_class').requires = { property: 'boathouse' };
        const needs = /property/.test(M.locked(M.defs.get('night_class')) || '');
        window.__needsWhy = { locked: M.locked(M.defs.get('night_class')), prologue: M.isDone('prologue'), opened };
        delete M.defs.get('night_class').requires; delete g.properties;
        // the finale, twice, with different choices
        for (const id of ['fare_game', 'crane_shift', 'long_shot', 'ledger', 'greens_fees', 'rooftop_exit', 'hard_shoulder', 'grain_truth', 'covered_bridge', 'glasshouse', 'counting']) M.state.done[id] = { n: 1, best: 1 };
        const endings = [];
        // (round 28: the Mini edition leaves Acts 5 and 6 and the finale out, core/edition.js 'story': no endings to play there)
        const finale = !!M.defs.get('last_light');
        if (finale) for (const [trust, tomas] of [['hester', 'save'], ['odile', 'run']]) {
            M.state.flags.trust = trust; delete M.state.done.last_light; M.state.lost = null;
            M.autoChoice = { tomas };
            M.start('last_light');
            for (let r = 0; r < 120 && M.current && !M.current.failed; r++) { M.auto(); for (let k = 0; k < 12; k++) g.frame(); }
            const stuck = M.current ? `${M.current.o && M.current.o.def.type} ${M.current.failed ? 'failed' : ''}` : '';
            if (M.screens.endShown) M.screens.endAct('ok');
            endings.push({ ending: M.state.ending, stuck, tomasLocked: g.roster.refusal(3) });
        }
        M.state.lost = null;
        return { a1: a1.length, lockedAct2, offered, listed, needs, opened, endings, finale, mini: window.__NH_EDITION === 'mini' };
    });
    if (r.skipped) { log('  the Mini edition leaves the story out (by design): nothing to check'); return null; }
    log(`  act one open: ${r.a1} missions; endings ${JSON.stringify(r.endings)}`);
    if (!r.lockedAct2) return 'act two was open from the start';
    if (r.lockedAct2 === 'absent' && !r.mini) return 'act two (greens_fees) is missing';
    if (!r.offered || !r.listed) return 'offer() was not shown';
    if (!r.needs) return `a property that was asked for did not lock the mission (${JSON.stringify(await page.evaluate(() => ({ ...window.__needsWhy, ...window.__trail })))})`;
    if (!r.opened) return `the prologue did not pass, tell the phone, give the property and open the next: ${JSON.stringify(r)}`;
    if (!r.finale) return r.mini ? null : 'the finale (last_light) is missing outside the Mini edition';
    if (r.endings[0].ending !== 'clean') return `trusting Hester and saving Tomas gave ${JSON.stringify(r.endings[0])}`;
    if (r.endings[1].ending !== 'lastlight') return `running gave ${JSON.stringify(r.endings[1])}`;
    if (!/port/.test(r.endings[1].tomasLocked || '')) return 'Tomas could still be switched to after the Last Light ending';
    return null;
});

// Only when asked for (node web/test/missions.mjs all): every mission, set-up and heist
// played through by script, one after another.
if (want.includes('all')) check('all', 'every mission, set-up and heist played through by script', async () => {
    let ids = await ev(() => window.__NH.missions.list().map((d) => d.id));
    if (process.env.NH_IDS) ids = process.env.NH_IDS.split(',');
    const bad = [];
    for (const id of ids) {
        await fresh();
        await ev((id) => {
            const g = window.__NH, M = g.missions, d = M.defs.get(id);
            if (d.kind === 'heist') { for (const s of d.setups) M.state.done[s.id] = { n: 1, best: 1 }; }
            if (d.who && !d.who.includes(g.who)) { g.noSwitch = null; g.switchCharacter(d.who[0]); for (let k = 0; k < 5; k++) g.frame(); }
            M.autoChoice = {};
            M.start(id, { force: true });
        }, id);
        const r = await playThrough(220);
        const ok = r.done && r.res && r.res.pass && r.res.id === id;
        if (!ok) bad.push(`${id} (${r.step || (r.res && r.res.why) || 'not passed'})`);
        log(`  ${id}: ${ok ? `passed in ${Math.round(r.res.time)} s` : `FAIL at ${r.step || JSON.stringify(r.res)}`}`);
    }
    return bad.length ? bad.join('; ') : null;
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
    await step(3);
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
