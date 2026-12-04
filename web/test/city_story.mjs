// Round 22: the story of a new city (game/story/city/), played through by script.
//   node web/build.mjs --lite && NH_CITY=<id> node web/test/city_story.mjs [check ...]
// The game is stepped by its own frame() (nothing drawn: lite build, 480 x 270), as web/test/story_c1.mjs does.
// Checks:
//   register   the five missions, their markers, the act, the phone's Story app and the contacts are there; the
//              first is open and the second waits for it; nothing of Miami's campaign is offered
//   play       each of the five is started with the character it needs, failed once on purpose and retried from
//              its checkpoint, played to its end, and is still done after a save and a reload
//   ending     both sides of the last mission's choice give their ending, kept in the save and in the list
//   resume     a checkpoint saved in the middle of a mission is carried on from after a reload
//   phone      ringing a giver offers the next mission and sets the way; the Story app replays one that is done
// Exit code 1 on a failed check, a console error or a page error.
import { openCity, play, CITY } from './lib/city.mjs';

const want = process.argv.slice(2);
const log = (...a) => console.log(`[city_story ${CITY}]`, ...a);
const deadline = setTimeout(() => { console.error('[city_story] timed out'); process.exit(3); }, 35 * 60 * 1000);
const { browser, page, errors } = await openCity(CITY, { width: 480, height: 270 });
await page.evaluate(() => { try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* as it is */ } });
await play(page);
const ev = (fn, arg) => page.evaluate(fn, arg);
// (stepped by the test: nothing drawn, a thirtieth of a second a frame, as the missions' own tests do)
await ev(() => { const g = window.__NH; Object.assign(g.settings, { softBody: false, disasters: 'off' }); g.applySettings(); g.noDraw = true; g.clock.getDelta = () => 1 / 30; });
const checks = [], results = [];
const check = (name, what, run) => checks.push({ name, what, run });

const IDS = await ev(() => window.__NH.cityStory ? window.__NH.cityStory.ids : null);
if (!IDS) { console.error(`[city_story] ${CITY} has no story`); await browser.close(); process.exit(1); }
const FLAG = await ev(() => window.__NH.cityStory.S.endingFlag);
const ENDS = await ev(() => Object.keys(window.__NH.cityStory.S.endings));

const fresh = () => ev(() => {
    const g = window.__NH, M = g.missions;
    if (M.current) M.abort();
    if (M.screens.endShown) M.screens.endAct('ok');
    if (M.screens.choiceShown) M.screens.closeChoice();
    if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); }
    g.debugCam = null;
    if (g.crimes) g.crimes.clearWanted('', { quiet: true });
    g.weapons.down = false; g.weapons.health = 100;
});
// Play the running mission by script: auto() the step, a few frames, again. stopAt: stop once that many
// checkpoints have been begun (for the failure and the resume).
const playThrough = (opts = {}) => ev(({ maxRounds, stopAt }) => {
    const g = window.__NH, M = g.missions, seen = [];
    let cps = 0, last = -1;
    for (let r = 0; r < maxRounds && M.current && !M.current.failed; r++) {
        const m = M.current, o = m.o;
        if (o && last !== o.i) { last = o.i; seen.push(o.def.type); if (o.def.checkpoint) cps++; }
        if (stopAt && cps >= stopAt && o && !o.def.checkpoint) break;
        M.auto();
        for (let k = 0; k < 12; k++) { g.frame(); if (!M.current) break; }
    }
    const res = M.lastResult;
    const c = M.current, o = c && c.o;
    if (!c && M.screens.endShown) M.screens.endAct('ok');
    const info = o ? ` [mode ${g.mode}, who ${g.who}, note ${c.note}, p ${o.p ? Math.round(Math.hypot(o.p.x - g.playerPos().x, o.p.z - g.playerPos().z)) + ' m' : 'none'}]` : '';
    return { done: !c, failed: !!(c && c.failed), i: c ? c.i : -1, step: o ? `${o.def.type} ${c.i}: ${o.def.text}${info}` : null, res: res ? { pass: res.pass, id: res.id, why: res.why, money: res.money, time: res.time, lines: res.lines } : null, seen, cps };
}, { maxRounds: opts.maxRounds || 260, stopAt: opts.stopAt || 0 });
const setDone = (ids) => ev((ids) => { const M = window.__NH.missions; M.state.done = {}; M.state.flags = {}; M.state.ending = null; M.state.cs = {}; for (const id of ids) M.state.done[id] = { n: 1, best: 1 }; M.refreshMarkers(); }, ids);
const startAs = (id, choice) => ev(({ id, choice }) => {
    const g = window.__NH, M = g.missions, def = M.defs.get(id);
    const who = def.who ? def.who[0] : 0;
    if (g.who !== who) { g.noSwitch = null; g.switchCharacter(who); }
    M.autoChoice = choice || null;
    // (at the mission's marker, as a player would be)
    const st = M.startOf(def);
    if (st) { if (g.mode === 'drive') g.exitVehicle(); g.player.place(st.x, g.world.groundAt(st.x, st.z, 300), st.z, 0); for (let k = 0; k < 3; k++) g.frame(); }
    const wrong = def.who ? M.why({ ...def, who: [(who + 1) % 4] }) : null;
    const why = M.why(def);
    return { ok: !why && M.start(id), why, who, wrong, name: g.roster.chars[who].name };
}, { id, choice });

// ---------------------------------------------------------------------- the checks
check('register', 'the five missions, markers, act, Story app and contacts are there; nothing of Miami\'s campaign', async () => {
    await fresh(); await setDone([]);
    const r = await ev((ids) => {
        const g = window.__NH, M = g.missions, S = g.cityStory;
        const list = M.list();
        const missing = ids.filter((id) => !M.defs.get(id) || !list.some((d) => d.id === id && d.kind === 'story') || !M.markers.some((m) => m.def.id === id));
        const nostart = ids.filter((id) => !M.startOf(M.defs.get(id)));
        const miami = ['prologue', 'fare_game', 'crane_shift', 'long_shot', 'ledger', 'last_light', 'c1_marked', 'fin_meridian'].filter((id) => M.defs.get(id));
        const givers = [...new Set(ids.map((id) => M.defs.get(id).giver))];
        const whos = new Set(); for (const id of ids) for (const w of M.defs.get(id).who || [0, 1, 2, 3]) whos.add(w);
        g.pause(); g.ui.push('missions'); M.screens.renderList();
        const html = document.getElementById('mlistbody').innerHTML;
        g.ui.pop(); g.resume ? g.resume() : (g.state = 'playing');
        return { missing, nostart, miami, open1: M.locked(M.defs.get(ids[0])), locked2: M.locked(M.defs.get(ids[1])), act: M.actOf(ids[0]), app: g.phone.apps.some((a) => a.id === 'story'),
            contacts: givers.filter((k) => !g.phone.contacts.some((c) => c.id === k)), next: S.next(), whos: [...whos].sort().join(''), title: S.S.title,
            inList: ids.filter((id) => !html.includes(M.defs.get(id).name.replace(/&/g, '&amp;'))), chip: html.includes(S.S.title), side: list.filter((d) => d.kind === 'side').length, sideLocked: list.filter((d) => d.kind === 'side' && d.locked).length, heists: list.filter((d) => d.kind === 'heist').length, state: g.state };
    }, IDS);
    log(`  ${JSON.stringify(r)}`);
    if (r.state !== 'playing') await ev(() => { const g = window.__NH; g.state = 'playing'; g.modal = null; g.ui.hideAll(); });
    if (r.missing.length) return `missing: ${r.missing.join(', ')}`;
    if (r.nostart.length) return `no start place: ${r.nostart.join(', ')}`;
    if (r.miami.length) return `Miami's campaign is here: ${r.miami.join(', ')}`;
    if (r.open1) return `the first mission is locked: ${r.open1}`;
    if (!r.locked2) return 'the second mission was open before the first';
    if (!r.app) return 'no Story app on the phone';
    if (r.contacts.length) return `givers who are not phone contacts: ${r.contacts.join(', ')}`;
    if (!r.next || r.next.id !== IDS[0]) return `next is not the first mission: ${JSON.stringify(r.next)}`;
    if (r.whos !== '0123') return `the story does not use all four: ${r.whos}`;
    if (r.inList.length) return `not in the pause menu's list: ${r.inList.join(', ')}`;
    if (!r.chip) return 'the pause menu\'s list does not name the story';
    if (!r.side || !r.heists) return 'the side jobs or the heists are gone';
    if (r.sideLocked > r.side / 2) return `the story locked the side jobs: ${r.sideLocked} of ${r.side}`;
    return null;
});

check('play', 'each mission: the character it needs, a failure and a retry, played to the end, saved and reloaded', async () => {
    const bad = [];
    for (let k = 0; k < IDS.length; k++) {
        const id = IDS[k];
        await fresh(); await setDone(IDS.slice(0, k));
        const s = await startAs(id, { [FLAG]: ENDS[0] });
        if (!s.ok) { bad.push(`${id}: did not start (${s.why})`); log(`  ${id}: FAIL did not start: ${s.why}`); continue; }
        if (s.wrong && /\b(Mara|Dez|Lena|Tomas)\b/.test(s.wrong)) bad.push(`${id}: the refusal names a Miami character: ${s.wrong}`);
        if (s.wrong === null && k < 4) bad.push(`${id}: another character could start it`);
        // up to the first checkpoint and a little beyond, then a failure, then the retry
        const a = await playThrough({ stopAt: 1 });
        if (a.done) { bad.push(`${id}: ended before any checkpoint`); continue; }
        const f = await ev(() => {
            const g = window.__NH, M = g.missions, m = M.current;
            const at = m.i, cp = m.cp.i;
            M.fail('The test failed it on purpose');
            for (let i = 0; i < 6; i++) g.frame();
            const res = M.lastResult, shown = !!M.screens.endShown;
            const ok = M.retry();
            if (M.screens.endShown) M.screens.endAct('retry');
            for (let i = 0; i < 6; i++) g.frame();
            return { at, cp, failed: res && res.pass === false && res.canRetry, shown, ok, now: M.current ? M.current.i : -1, retries: M.current ? M.current.stats.retries : -1, state: g.state };
        });
        if (!f.failed || !f.ok || f.now !== f.cp || f.retries < 1) { bad.push(`${id}: failure and retry ${JSON.stringify(f)}`); log(`  ${id}: FAIL retry ${JSON.stringify(f)}`); await fresh(); continue; }
        if (f.state !== 'playing') await ev(() => { const g = window.__NH; g.state = 'playing'; g.modal = null; g.ui.hideAll(); });
        const r = await playThrough();
        const passed = r.done && r.res && r.res.pass && r.res.id === id;
        if (!passed) { bad.push(`${id}: ${r.step || JSON.stringify(r.res)}`); log(`  ${id}: FAIL at ${r.step || JSON.stringify(r.res)} (steps ${a.seen.concat(r.seen).join(' ')})`); continue; }
        const sv = await ev((id) => {
            const g = window.__NH, M = g.missions;
            g.save('slot3', true);
            const saved = g.saveOk;
            g.startGame(false);
            const wiped = !M.state.done[id];
            g.startGame(true, 'slot3');
            return { saved, wiped, done: !!M.state.done[id], next: g.cityStory.next(), key: Object.keys(localStorage).filter((x) => x.startsWith('sbs.save')).join(' ') };
        }, id);
        const ok = sv.saved && sv.wiped && sv.done;
        if (!ok) bad.push(`${id}: save and reload ${JSON.stringify(sv)}`);
        log(`  ${id} (${s.name}): ${ok ? 'passed' : 'FAIL'} in ${Math.round(r.res.time)} s of game time, paid ${r.res.money}; failed at step ${f.at}, retried from ${f.cp}; reloaded ${sv.done ? 'done' : 'NOT done'}; next: ${sv.next ? sv.next.id : 'the story is told'}; steps ${a.seen.concat(r.seen.slice(1)).join(' ')}`);
    }
    return bad.length ? bad.join('; ') : null;
});

check('ending', 'each side of the last mission\'s choice gives its ending, kept in the save and shown in the list', async () => {
    const bad = [], last = IDS[IDS.length - 1];
    for (const v of ENDS) {
        await fresh(); await setDone(IDS.slice(0, -1));
        const s = await startAs(last, { [FLAG]: v });
        if (!s.ok) { bad.push(`${v}: did not start (${s.why})`); continue; }
        const r = await playThrough();
        if (!(r.done && r.res && r.res.pass)) { bad.push(`${v}: ${r.step || JSON.stringify(r.res)}`); continue; }
        const e = await ev(() => {
            const g = window.__NH, M = g.missions, S = g.cityStory;
            g.save('slot3', true); g.startGame(false);
            const wiped = !S.finished();
            g.startGame(true, 'slot3');
            g.pause(); g.ui.push('missions'); M.screens.renderList();
            const html = document.getElementById('mlistbody').innerHTML;
            g.state = 'playing'; g.modal = null; g.ui.hideAll();
            const k = S.finished();
            return { k, wiped, ending: M.state.ending, name: k ? S.S.endings[k].name : null, inList: k ? html.includes(S.S.endings[k].name) : false, next: S.next() };
        });
        const ok = e.k === v && e.wiped && e.ending === `city_${v}` && e.inList && !e.next && (r.res.lines || []).some((l) => l.startsWith('Ending: '));
        if (!ok) bad.push(`${v}: ${JSON.stringify(e)} lines ${JSON.stringify(r.res.lines)}`);
        log(`  ${v}: ${ok ? 'passed' : 'FAIL'}: "${e.name}"`);
    }
    return bad.length ? bad.join('; ') : null;
});

check('resume', 'a checkpoint saved in the middle of a mission is carried on from after a reload', async () => {
    await fresh(); await setDone(IDS.slice(0, 1));
    const s = await startAs(IDS[1]);
    if (!s.ok) return `did not start: ${s.why}`;
    const a = await playThrough({ stopAt: 1 });
    const r = await ev(() => {
        const g = window.__NH, M = g.missions, S = g.cityStory;
        const cp = M.current ? M.current.cp.i : -1;
        const had = S.resumable();
        g.save('slot3', true);
        g.startGame(false);
        const none = S.resumable();
        g.startGame(true, 'slot3');
        const back = S.resumable();
        const ok = S.resume();
        for (let i = 0; i < 6; i++) g.frame();
        return { cp, had, none, back, ok, now: M.current ? M.current.i : -1, id: M.current ? M.current.def.id : null };
    });
    log(`  ${JSON.stringify(r)}`);
    if (!r.had || r.none || !r.back || !r.ok || r.now < r.cp) return `resume: ${JSON.stringify(r)}`;
    const p = await playThrough();
    if (!(p.done && p.res && p.res.pass)) return `after the resume: ${p.step || JSON.stringify(p.res)}`;
    if (await ev(() => !!window.__NH.cityStory.resumable())) return 'still resumable after the mission was passed';
    void a;
    return null;
});

check('phone', 'ringing a giver offers the next mission and sets the way; the Story app lists the five and replays one', async () => {
    await fresh(); await setDone(IDS.slice(0, 1));
    const r = await ev((ids) => {
        const g = window.__NH, M = g.missions, S = g.cityStory, ph = g.phone;
        const d = M.defs.get(ids[1]);
        g.nav.clear && g.nav.clear('waypoint');
        const c = ph.contacts.find((x) => x.id === d.giver);
        c.call();
        const offered = M.state.offered[ids[1]];
        const way = g.nav.waypoint || g.nav.target || null;
        const el = document.createElement('div');
        S.screen(el);
        const rows = [...el.querySelectorAll('[data-mission]')].map((x) => x.dataset.mission);
        const d0 = M.defs.get(ids[0]);
        if (d0.who && !d0.who.includes(g.who)) { g.noSwitch = null; g.switchCharacter(d0.who[0]); }
        const ok = S.replay(ids[0]);
        const cur = M.current ? M.current.def.id : null, replay = M.current ? M.current.replay : null;
        if (M.current) M.abort();
        return { offered, said: ph.said, way: !!way, rows, ok, cur, replay, list: S.missions().map((m) => `${m.n}${m.done ? 'd' : m.locked ? 'l' : 'o'}`).join(' ') };
    }, IDS);
    log(`  ${JSON.stringify(r)}`);
    if (!r.offered) return 'ringing the giver did not offer the mission';
    if (!r.said) return 'the giver said nothing';
    if (r.rows.join() !== IDS.join()) return `the Story app's rows: ${r.rows.join()}`;
    if (!r.ok || r.cur !== IDS[0] || !r.replay) return `replay: ${JSON.stringify(r)}`;
    return null;
});

// ---------------------------------------------------------------------- run
for (const c of checks) {
    if (want.length && !want.includes(c.name)) continue;
    const t0 = Date.now();
    let why = null;
    try { why = await c.run(); } catch (e) { why = `threw: ${e.message.split('\n')[0]}`; }
    results.push({ name: c.name, why });
    log(`${why ? 'FAIL' : 'ok  '} ${c.name}: ${c.what}${why ? `\n        ${why}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}
await browser.close();
clearTimeout(deadline);
const failed = results.filter((r) => r.why);
if (errors.length) { console.error(`[city_story ${CITY}] ${errors.length} error(s):`); for (const e of errors.slice(0, 12)) console.error('   ', e); }
log(`${results.length - failed.length} of ${results.length} checks passed${errors.length ? `, ${errors.length} page or console errors` : ''}`);
process.exit(failed.length || errors.length ? 1 : 0);
