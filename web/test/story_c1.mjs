// Wave C, piece 1: the chapters after "Last Light" (story/chapters_c1.js), tested with the
// game stepped by its own frame() and nothing drawn (lite build, 480 x 270).
//
//   node web/build.mjs --lite && node web/test/story_c1.mjs          every check
//   node web/test/story_c1.mjs chapters                              only the checks named
//
// Checks: the acts, missions and markers are registered and locked as they should be; every
// chapter starts, is played through by script (missions.auto()) with its choice, is saved and
// reloaded with its progress and choice; a checkpoint saved mid-chapter is resumed after a
// reload; every prep job plays through and opens its part of the final board; the phone's
// Story app lists the chapters and replays a mission. Exit code 1 on any failed check,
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
const want = process.argv.slice(2);
const log = (...a) => console.log('[story_c1]', ...a);
const deadline = setTimeout(() => { console.error('[story_c1] timed out'); process.exit(3); }, 25 * 60 * 1000);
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

// Everything the story asks for before Act 5: the campaign and the four crew heists.
const BEFORE = ['prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger', 'greens_fees', 'rooftop_exit', 'hard_shoulder', 'grain_truth', 'covered_bridge', 'glasshouse', 'counting', 'last_light', 'f4_branch', 'f4_armoured', 'f4_vault', 'f4_central'];
const CHAPTERS = [
    { id: 'c1_marked', key: 'c1_wash', v: 'burn' },
    { id: 'c1_tide', key: 'c1_split', v: 'even' },
    { id: 'c1_glass', key: 'c1_trust', v: 'delphine' },
    { id: 'c1_blood', key: 'c1_mercy', v: 'hand' },
    { id: 'c1_board', key: 'c1_lead', v: 'quiet' },
];
const PREP = [{ id: 'fp_tunnel', opens: ['plan', 'tunnel'] }, { id: 'fp_noise', opens: ['plan', 'loud'] }, { id: 'fp_inside', opens: ['plan', 'inside'] }, { id: 'fp_wheels', opens: ['esc', 'boat'] }];

// Play the running mission by script: auto() the step, a few frames, again; the end screen is closed.
const playThrough = (maxRounds = 200) => ev((maxRounds) => {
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
    const info = o ? ` [mode ${g.mode}, note ${c.note}, p ${o.p ? Math.round(Math.hypot(o.p.x - g.playerPos().x, o.p.z - g.playerPos().z)) + ' m' : 'none'}]` : '';
    return { done: !c, failed: !!(c && c.failed), step: o ? `${o.def.type} ${c.i}: ${o.def.text}${info}` : null, res: res ? { pass: res.pass, id: res.id, why: res.why, money: res.money, time: res.time, lines: res.lines } : null, seen };
}, maxRounds);

const fresh = () => ev(() => {
    const g = window.__NH;
    if (g.missions.current) g.missions.abort();
    if (g.missions.screens.endShown) g.missions.screens.endAct('ok');
    if (g.missions.screens.choiceShown) g.missions.screens.closeChoice();
    if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); }
    g.debugCam = null;
    g.crimes && g.crimes.clearWanted('', { quiet: true });
    if (g.weapons.down) { g.weapons.down = false; g.weapons.health = 100; }
    g.weapons.health = 100;
});
const doneAll = (ids) => ev((ids) => { const M = window.__NH.missions; for (const id of ids) M.state.done[id] = { n: 1, best: 1 }; }, ids);

// ---------------------------------------------------------------------- the checks
check('register', 'Acts 5 and 6, the eleven missions and their markers are there; a chapter is locked until Last Light and its crew heist', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions, S = g.story;
        M.state.done = {}; M.state.flags = {};
        const ids = ['c1_marked', 'c1_tide', 'c1_glass', 'c1_blood', 'c1_board', 'fp_tunnel', 'fp_noise', 'fp_inside', 'fp_wheels', 'fin_meridian'];
        const missing = ids.filter((id) => !M.defs.get(id) || !M.list().some((d) => d.id === id) || !M.markers.some((m) => m.def.id === id));
        const lockedEarly = M.locked(M.defs.get('c1_marked'));
        for (const id of ['prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger', 'greens_fees', 'rooftop_exit', 'hard_shoulder', 'grain_truth', 'covered_bridge', 'glasshouse', 'counting', 'last_light']) M.state.done[id] = { n: 1, best: 1 };
        const lockedHeist = M.locked(M.defs.get('c1_marked'));
        M.state.done.f4_branch = { n: 1, best: 1 };
        const open1 = M.locked(M.defs.get('c1_marked'));
        const locked2 = M.locked(M.defs.get('c1_tide'));
        const finLocked = M.locked(M.defs.get('fin_meridian'));
        const acts = [5, 6].map((n) => !!(window.__NH.missions && M.actOf(n === 5 ? 'c1_marked' : 'fin_meridian') === n));
        const app = !!(g.phone && g.phone.apps.some((a) => a.id === 'story'));
        const next = S.next();
        return { missing, lockedEarly, lockedHeist, open1, locked2, finLocked, acts, app, next, cast: !!(window.__NH.missions.say && true) };
    });
    log(`  ${JSON.stringify(r)}`);
    if (r.missing.length) return `missing: ${r.missing.join(', ')}`;
    if (!r.lockedEarly) return 'chapter 1 was open from the start';
    if (!/Corbel/.test(r.lockedHeist || '')) return `chapter 1 did not ask for the Corbel Savings crew heist: ${r.lockedHeist}`;
    if (r.open1) return `chapter 1 still locked after Corbel Savings: ${r.open1}`;
    if (!r.locked2) return 'chapter 2 was open before chapter 1';
    if (!r.finLocked) return 'the final heist was open';
    if (!r.acts.every(Boolean)) return 'the acts are not numbered 5 and 6';
    if (!r.app) return 'no Story app on the phone';
    if (!r.next || r.next.id !== 'c1_marked') return `next is not chapter 1: ${JSON.stringify(r.next)}`;
    return null;
});

check('chapters', 'each chapter starts, is played through by script with its choice, is saved and reloaded with its progress', async () => {
    const bad = [];
    for (let k = 0; k < CHAPTERS.length; k++) {
        const c = CHAPTERS[k];
        await fresh();
        await ev(({ before, prev }) => { const M = window.__NH.missions; M.state.done = {}; for (const id of before.concat(prev)) M.state.done[id] = { n: 1, best: 1 }; }, { before: BEFORE, prev: CHAPTERS.slice(0, k).map((x) => x.id) });
        const s = await ev(({ id, key, v }) => {
            const g = window.__NH, M = g.missions;
            if (g.who !== 0) { g.noSwitch = null; g.switchCharacter(0); }
            M.autoChoice = { [key]: v };
            const why = M.why(M.defs.get(id));
            const money = g.money;
            return { ok: !why && M.start(id), why, money };
        }, c);
        if (!s.ok) { bad.push(`${c.id}: did not start (${s.why})`); log(`  ${c.id}: FAIL did not start: ${s.why}`); continue; }
        const r = await playThrough();
        const passed = r.done && r.res && r.res.pass && r.res.id === c.id;
        if (!passed) { bad.push(`${c.id}: ${r.step || JSON.stringify(r.res)}`); log(`  ${c.id}: FAIL at ${r.step || JSON.stringify(r.res)} (steps ${r.seen.join(' ')})`); continue; }
        // saved and reloaded
        const sv = await ev(({ id, key }) => {
            const g = window.__NH, M = g.missions;
            const money = g.money;
            g.save('slot3', true);
            const saved = g.saveOk;
            g.startGame(false);
            const wiped = !M.isDone(id);
            g.startGame(true, 'slot3');
            return { saved, wiped, done: M.isDone(id), flag: M.state.flags[key], money, back: Math.round(g.money) === Math.round(money), next: g.story.next() };
        }, c);
        const ok = sv.saved && sv.wiped && sv.done && sv.flag === c.v;
        if (!ok) bad.push(`${c.id}: save/reload ${JSON.stringify(sv)}`);
        log(`  ${c.id}: ${ok ? 'passed' : 'FAIL'} in ${Math.round(r.res.time)} s, paid ${r.res.money}, ${c.key}=${sv.flag}, reloaded ${sv.done ? 'done' : 'NOT done'}; next: ${sv.next ? sv.next.id : 'none'}; steps ${r.seen.join(' ')}`);
    }
    return bad.length ? bad.join('; ') : null;
});

check('choices', 'the other side of each choice also plays through (and Tomas comes back after the Last Light ending)', async () => {
    const bad = [];
    const other = { c1_wash: 'silas', c1_split: 'heavy', c1_trust: 'silas', c1_mercy: 'spare', c1_lead: 'loud' };
    for (let k = 0; k < CHAPTERS.length; k++) {
        const c = CHAPTERS[k];
        await fresh();
        await ev(({ before, prev, k }) => { const M = window.__NH.missions; M.state.done = {}; M.state.flags = { c1_trust: 'silas' }; for (const id of before.concat(prev)) M.state.done[id] = { n: 1, best: 1 }; M.state.lost = k === 0 ? [3] : null; }, { before: BEFORE, prev: CHAPTERS.slice(0, k).map((x) => x.id), k });
        const ok0 = await ev(({ id, key, v }) => { const M = window.__NH.missions; M.autoChoice = { [key]: v }; return M.start(id); }, { ...c, v: other[c.key] });
        if (!ok0) { bad.push(`${c.id}: did not start`); continue; }
        const r = await playThrough();
        const st = await ev(({ key }) => { const M = window.__NH.missions; return { flag: M.state.flags[key], lost: M.state.lost, tomas: M.state.flags.c1_tomas }; }, c);
        const ok = r.done && r.res && r.res.pass && st.flag === other[c.key] && (k !== 0 || (st.tomas === 'back' && !st.lost));
        if (!ok) bad.push(`${c.id} (${other[c.key]}): ${r.step || JSON.stringify(r.res)} ${JSON.stringify(st)}`);
        log(`  ${c.id} with ${c.key}=${other[c.key]}: ${ok ? 'passed' : 'FAIL'}${k === 0 ? `, Tomas ${st.tomas}, lost ${JSON.stringify(st.lost)}` : ''}`);
    }
    return bad.length ? bad.join('; ') : null;
});

check('resume', 'a checkpoint saved in the middle of a chapter is carried on from after a reload', async () => {
    await fresh();
    await ev((before) => { const M = window.__NH.missions; M.state.done = {}; M.state.flags = {}; for (const id of before.concat(['c1_marked', 'c1_tide'])) M.state.done[id] = { n: 1, best: 1 }; }, BEFORE);
    const r = await ev(() => {
        const g = window.__NH, M = g.missions;
        if (g.who !== 0) { g.noSwitch = null; g.switchCharacter(0); }
        M.start('c1_glass');
        // on to the third checkpoint (the roof)
        for (let k = 0; k < 120 && M.current && !(M.current.o && M.current.o.def.type === 'enter'); k++) { M.auto(); for (let f = 0; f < 10; f++) g.frame(); }
        const at = M.current ? M.current.i : -1;
        const saved = g.story.st.resume ? { ...g.story.st.resume } : null;
        g.save('slot3', true);
        g.startGame(false);
        const gone = !M.current && !g.story.resumable();
        g.startGame(true, 'slot3');
        const offer = g.story.resumable();
        const ok = g.story.resume();
        const back = M.current ? { id: M.current.def.id, i: M.current.i, type: M.current.o && M.current.o.def.type } : null;
        return { at, saved: saved ? { id: saved.id, i: saved.i } : null, gone, offer, ok, back };
    });
    log(`  ${JSON.stringify(r)}`);
    if (!r.saved || r.saved.i !== r.at) return `no checkpoint kept at step ${r.at}: ${JSON.stringify(r.saved)}`;
    if (!r.gone) return 'a new game still offered the checkpoint';
    if (!r.offer || r.offer.id !== 'c1_glass') return 'the reloaded game did not offer the checkpoint';
    if (!r.ok || !r.back || r.back.id !== 'c1_glass' || r.back.i !== r.at) return `resume did not go back to the checkpoint: ${JSON.stringify(r.back)}`;
    // and it can be finished from there
    await ev(() => { window.__NH.missions.autoChoice = { c1_trust: 'delphine' }; });
    const p = await playThrough();
    if (!p.done || !p.res || !p.res.pass) return `not finished after resuming: ${p.step || JSON.stringify(p.res)}`;
    const after = await ev(() => ({ resume: window.__NH.story.resumable() }));
    if (after.resume) return 'the checkpoint was still offered after the chapter was done';
    return null;
});

check('prep', 'each prep job plays through and opens its part of the final board', async () => {
    const bad = [];
    for (const p of PREP) {
        await fresh();
        await ev((ids) => { const M = window.__NH.missions; M.state.done = {}; for (const id of ids) M.state.done[id] = { n: 1, best: 1 }; }, BEFORE.concat(CHAPTERS.map((c) => c.id)));
        const s = await ev((id) => {
            const g = window.__NH, M = g.missions, d = M.defs.get(id);
            if (d.who && !d.who.includes(g.who)) { g.noSwitch = null; g.switchCharacter(d.who[0]); for (let k = 0; k < 5; k++) g.frame(); }
            const before = g.finale.options();
            return { why: M.why(d), ok: M.start(id), before };
        }, p.id);
        if (!s.ok) { bad.push(`${p.id}: did not start (${s.why})`); continue; }
        const r = await playThrough();
        const o = await ev(() => window.__NH.finale.options());
        const list = p.opens[0] === 'plan' ? o.plans : o.escapes, was = p.opens[0] === 'plan' ? s.before.plans : s.before.escapes;
        const opened = list.find((x) => x.id === p.opens[1]).open && !was.find((x) => x.id === p.opens[1]).open;
        const ok = r.done && r.res && r.res.pass && opened;
        if (!ok) bad.push(`${p.id}: ${r.step || JSON.stringify(r.res)} opened ${opened}`);
        log(`  ${p.id}: ${ok ? 'passed' : 'FAIL'}, opens ${p.opens.join(' ')}: ${opened}; steps ${r.seen.join(' ')}`);
    }
    return bad.length ? bad.join('; ') : null;
});

check('phone', 'the Story app lists the chapters, offers a resume and replays a mission that is done', async () => {
    await fresh();
    const r = await ev((before) => {
        const g = window.__NH, M = g.missions, ph = g.phone;
        M.state.done = {}; for (const id of before.concat(['c1_marked'])) M.state.done[id] = { n: 1, best: 1 };
        g.story.st.resume = { id: 'c1_tide', i: 1, pts: {}, prev: null, pos: null, who: g.who };
        if (ph.isOpen) ph.hide();
        ph.show('story');
        const body = document.getElementById('ph-screen') || document.getElementById('ph-body');
        const rows = [...document.querySelectorAll('#phone .ph-item')];
        const names = rows.map((x) => x.textContent);
        const hasCh = ['Chapter 1', 'Chapter 2', 'Chapter 5', 'The Meridian Job'].every((t) => names.some((n) => n.includes(t)));
        const resumeRow = rows.find((x) => x.dataset.act === 'resume');
        const replayRow = rows.find((x) => x.dataset.mission === 'c1_marked');
        const badge = ph.apps.find((a) => a.id === 'story').badge();
        if (replayRow && replayRow._pick) replayRow._pick();
        for (let k = 0; k < 3; k++) g.frame();
        const replaying = M.current ? { id: M.current.def.id, replay: M.current.replay } : null;
        if (M.current) M.abort();
        delete g.story.st.resume;
        if (ph.isOpen) ph.hide();
        return { n: rows.length, hasCh, resume: !!resumeRow, badge, replaying, body: !!body };
    }, BEFORE);
    log(`  ${JSON.stringify(r)}`);
    if (!r.hasCh) return 'the chapters are not all listed';
    if (!r.resume || r.badge !== 1) return 'no resume offered';
    if (!r.replaying || r.replaying.id !== 'c1_marked' || !r.replaying.replay) return `the replay did not start: ${JSON.stringify(r.replaying)}`;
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
