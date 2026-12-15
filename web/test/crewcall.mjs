// Crew heists: their own label and calling people in (game/crewcall.js), tested with the game
// stepped by its own frame() and nothing drawn except for the pictures (lite build, 1280 x 720).
//
//   node web/build.mjs --lite && node web/test/crewcall.mjs       every check
//   node web/test/crewcall.mjs labels split                       only the checks named
//   NH_NOSHOTS=1 node web/test/crewcall.mjs                       no pictures
//
// Checks: the labels differ (map blips, colour, icon, legend, map category, mission list, the
// marker's text, the notification, the phone's Jobs app); calling in each of the other three
// characters and a hired hand (yes, with a part and an ETA that counts down to "here"); the
// no's (busy at that hour, wanted, hurt, already in the crew, the crew full, the part taken);
// jobs played by script with 2, 3 and 4 people, the take split by the number; the crew list
// saved and loaded. Pictures (web/test/shots/r9-cine/): the map legend, the phone's Crew app.
// Exit code 1 on any failed check, console error or page error.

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
const shotDir = path.resolve(here, 'shots', 'r9-cine');
const noShots = !!process.env.NH_NOSHOTS;
if (!noShots) fs.mkdirSync(shotDir, { recursive: true });
const want = process.argv.slice(2);
const log = (...a) => console.log('[crewcall]', ...a);
const deadline = setTimeout(() => { console.error('[crewcall] timed out'); process.exit(3); }, 40 * 60 * 1000);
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
    for (const id of g.crewCall.fourIds()) { const p = M.plan(id); p.call = null; }
    g.hour = 11;       // nobody is busy at eleven in the morning
    g.settings.slowmo = 'off';
    if (g.phone.isOpen) g.phone.hide();
    for (let i = 0; i < 3; i++) g.frame();
});
const reload = (slot) => ev((slot) => { const g = window.__NH; g.save(slot, true); const ok = g.saveOk; g.startGame(false); g.startGame(true, slot); return ok; }, slot);
const step = () => ev(() => { const M = window.__NH.missions, m = M.current; return m && m.o ? { type: m.o.def.type, i: m.i } : { none: true }; });
const autoStep = (frames = 30) => ev((frames) => { const g = window.__NH, M = g.missions, s = M.current && M.current.o; M.auto(); for (let i = 0; i < frames && M.current && M.current.o === s; i++) g.frame(); return M.current && M.current.o ? M.current.o.def.type : null; }, frames);

// ---------------------------------------------------------------------- the checks
check('labels', 'crew heists and heists are labelled differently: map blip colour, icon and category, legend, list, marker text, notification, phone Jobs', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions;
        // every heist open: their markers show
        for (const d of M.defs.values()) for (const n of d.needs || []) M.state.done[n] = M.state.done[n] || { n: 1, best: 1 };
        for (const id of ['f4_branch', 'f4_armoured', 'f4_vault', 'f4_central', 'cr_reserve', 'last_light']) delete M.state.done[id];
        M.refreshMarkers();
        const out = []; M.blips(out);
        const crew = out.filter((b) => b.cat === 'crewheist'), solo = out.filter((b) => b.cat === 'heist');
        const legend = M.legend();
        const cats = window.__cats ? window.__cats() : null;
        // the mission list
        M.screens.filter = 'crew'; M.screens.renderList();
        const crewList = [...document.querySelectorAll('#mlistbody .item b')].map((b) => b.textContent).join(' | ');
        M.screens.filter = 'heists'; M.screens.renderList();
        const soloList = [...document.querySelectorAll('#mlistbody .item b')].map((b) => b.textContent).join(' | ');
        M.screens.filter = 'all';
        // the marker's text: stand on each kind's marker
        const prompts = {};
        const said = []; const pr = M.prompt.bind(M); M.prompt = (t, fn) => { said.push(t); return pr(t, fn); };
        for (const mk of M.markers) {
            if (!mk.shown || mk.def.kind !== 'heist') continue;
            const t = M.heistTag(mk.def); if (prompts[t.tag]) continue;
            // (the markers of a job's set-ups can stand on the same spot: the others are hidden for this)
            const hid = M.markers.filter((o) => o !== mk && o.shown); for (const o of hid) o.shown = false;
            g.player.pos.set(mk.x, mk.y, mk.z); said.length = 0;
            M.idle();
            for (const o of hid) o.shown = true;
            prompts[t.tag] = said.find((x) => /planning board/.test(x)) || said[0] || '';
        }
        M.prompt = pr;
        // the marker colours
        const ringCol = {};
        for (const mk of M.markers) { if (mk.def.kind !== 'heist') continue; const t = M.heistTag(mk.def); ringCol[t.tag] = '#' + mk.ring.material.color.getHexString(); }
        // the notifications
        const n0 = g.phone.messages.length;
        delete M.state.flags['fourmsg:f4_branch']; M.state.done.f4_branch = undefined; delete M.state.done.f4_branch;
        g.four.announce();
        const fourMsg = g.phone.messages.length > n0 ? g.phone.messages[0].text : '';
        for (const k of Object.keys(M.state.flags)) if (/^crewmsg/.test(k)) delete M.state.flags[k];
        const n1 = g.phone.messages.length;
        g.heists.announce();
        const soloMsg = g.phone.messages.length > n1 ? g.phone.messages[0].text : '';
        // the phone's Jobs app
        g.phone.show(); g.phone.openApp('jobs');
        const heads = [...document.querySelectorAll('.ph-head')].map((h) => h.textContent);
        const kinds = [...document.querySelectorAll('.ph-item')].map((x) => x.dataset.kind).filter(Boolean);
        g.phone.hide();
        return {
            crew: crew.map((b) => ({ color: b.color, icon: b.icon, label: b.label })), solo: solo.slice(0, 3).map((b) => ({ color: b.color, icon: b.icon, label: b.label })),
            legend, crewList, soloList, prompts, ringCol, fourMsg, soloMsg, heads, crewJobs: kinds.filter((k) => k === 'crewheist').length, soloJobs: kinds.filter((k) => k === 'heist').length,
        };
    });
    log(`  map: crew ${JSON.stringify(r.crew.slice(0, 2))}; heist ${JSON.stringify(r.solo.slice(0, 2))}`);
    log(`  legend: ${r.legend.replace(/<[^>]+>/g, '')}`);
    log(`  list (crew tab): ${r.crewList.slice(0, 160)}`);
    log(`  list (heists tab): ${r.soloList.slice(0, 160)}`);
    log(`  markers: ${JSON.stringify(r.prompts)}; colours ${JSON.stringify(r.ringCol)}`);
    log(`  messages: "${r.fourMsg.slice(0, 80)}" / "${r.soloMsg.slice(0, 80)}"`);
    log(`  phone Jobs: ${r.heads.join(' / ')} (${r.crewJobs} crew heists, ${r.soloJobs} heists)`);
    if (!r.crew.length) return 'no crew heist on the map';
    if (!r.solo.length) return 'no heist on the map';
    if (r.crew.some((b) => b.color === r.solo[0].color || b.icon === r.solo[0].icon || !/^Crew heist/.test(b.label))) return 'the map shows them alike';
    if (!/crew heists/.test(r.legend)) return 'no legend entry';
    if (!/Crew heist/.test(r.crewList) || /The Four/.test(r.soloList) || !/Heist/.test(r.soloList)) return 'the list does not tell them apart';
    if (!/^E: Crew heist/.test(r.prompts['Crew heist'] || '') || !/^E: Heist/.test(r.prompts.Heist || '')) return `marker text: ${JSON.stringify(r.prompts)}`;
    if (r.ringCol['Crew heist'] === r.ringCol.Heist) return 'the markers are the same colour';
    if (!/^Crew heist/.test(r.fourMsg) || !/^Heist/.test(r.soloMsg)) return 'the notifications are alike';
    if (!r.heads.includes('Crew heists') || !r.crewJobs) return 'the phone has no Crew heists section';
    return null;
});

check('calls', 'calling in each of the other three and a hired hand: yes with a part and an ETA that counts down to "here"; the crew list on the phone', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, C = g.crewCall, M = g.missions, id = 'f4_branch';
        const ans = [];
        for (let i = 0; i < 4; i++) if (i !== g.who) { const a = C.call(`c${i}`, id); ans.push({ who: i, ...a }); }
        const crew0 = C.crew(id);
        // the crew is full now: a hand is refused
        const full = C.call('h:wren', id);
        // everyone arrives
        let k = 0; for (; k < 6000 && C.crew(id).some((c) => c.status !== 'here'); k++) g.frame();
        const crew1 = C.crew(id);
        // the phone's Crew app
        g.phone.show(); g.phone.openApp('crew');
        const rows = [...document.querySelectorAll('.ph-item')].map((x) => x.dataset.crew || x.dataset.call || '').filter(Boolean);
        const text = document.querySelector('.ph-head') ? document.querySelector('.ph-head').textContent : '';
        g.phone.hide();
        // a hand on a fresh crew
        M.plan(id).call = null;
        const hand = C.call('h:juno', id);
        const handCrew = C.crew(id);
        return { ans: ans.map((a) => ({ who: a.who, ok: a.ok, role: a.role, eta: a.eta, text: a.text })), crew0, full, frames: k, crew1, rows, text, hand, handCrew, size: C.size(id) };
    });
    for (const a of r.ans) log(`  ${a.who}: ${a.ok ? 'yes' : 'no'} ${a.role || ''} ${a.eta}s: "${a.text}"`);
    log(`  full crew, then a hand: ${r.full.reason} "${r.full.text}"`);
    log(`  all here after ${r.frames} frames: ${r.crew1.map((c) => `${c.name} ${c.role} ${c.status}`).join(', ')}`);
    log(`  phone: "${r.text}" rows ${r.rows.join(',')}`);
    log(`  a hired hand: ${r.hand.ok ? 'yes' : 'no'} ${r.hand.role} "${r.hand.text}"`);
    if (r.ans.length !== 3 || r.ans.some((a) => !a.ok || !a.role || !(a.eta > 0))) return 'not every character said yes with a part and an ETA';
    if (new Set(r.ans.map((a) => a.role)).size !== 3) return 'two were given the same part';
    if (r.full.ok || r.full.reason !== 'full') return `a fifth was let in: ${r.full.reason}`;
    if (r.crew1.some((c) => c.status !== 'here')) return 'they did not arrive';
    if (!r.rows.includes('you') || r.rows.filter((x) => /^c\d/.test(x)).length < 3) return 'the phone does not list the crew';
    if (!r.hand.ok || r.hand.role !== 'hacker') return 'the hired hacker did not join as the hacker';
    return null;
});

check('answers', 'the no\'s: busy at that hour, wanted, hurt, already in the crew, the part taken; each with a line of their own', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, C = g.crewCall, M = g.missions, id = 'f4_branch', R = g.roster;
        const others = [0, 1, 2, 3].filter((i) => i !== g.who);
        const out = {};
        // busy: each character's own hour
        const BUSY = { 0: 7, 1: 14, 2: 20, 3: 2 };
        // (round 12, owner decision: nobody is busy any more: at their old busy hour they say yes)
        const b = others[0]; g.hour = BUSY[b]; out.busy = C.call(`c${b}`, id); g.hour = 11; M.plan(id).call = null;
        // wanted
        R.chars[others[1]].wanted = 2; out.wanted = C.call(`c${others[1]}`, id); R.chars[others[1]].wanted = 0;
        // hurt (from a job they went down in)
        C.rec(id).hurt[`c${others[2]}`] = g.playTime + 300; out.hurt = C.call(`c${others[2]}`, id); C.rec(id).hurt = {};
        // already in
        C.call(`c${others[0]}`, id); out.already = C.call(`c${others[0]}`, id);
        // the part taken: two drivers
        M.plan(id).call = null;
        out.d1 = C.call('h:wren', id); out.d2 = C.call('h:moss', id);
        // a hand busy at its hour
        M.plan(id).call = null; g.hour = 3; out.handBusy = C.call('h:wren', id); g.hour = 11; M.plan(id).call = null;
        return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { ok: v.ok, reason: v.reason, text: v.text }]));
    });
    for (const [k, v] of Object.entries(r)) log(`  ${k}: ${v.ok ? 'yes' : 'no'} (${v.reason}) "${v.text}"`);
    const expect = { wanted: 'wanted', hurt: 'hurt', already: 'already', d2: 'role' };
    if (!r.busy.ok || !r.handBusy.ok) return `someone was busy at their old hour: ${r.busy.reason}, ${r.handBusy.reason}`;
    const bad = Object.keys(expect).filter((k) => r[k].ok || r[k].reason !== expect[k]);
    if (bad.length) return `wrong answers: ${bad.map((k) => `${k}=${r[k].reason}`).join(', ')}`;
    if (!r.d1.ok) return 'the first driver was refused';
    if (new Set([r.wanted.text, r.hurt.text, r.already.text]).size < 3) return 'the lines are not their own';
    return null;
});

// a job with a called crew of n people, played by script: the split
async function playWith(keys) {
    await fresh();
    const set = await ev((keys) => {
        const g = window.__NH, C = g.crewCall, M = g.missions, F = g.four, id = 'f4_branch';
        const d = M.defs.get(id);
        for (const n of d.needs || []) M.state.done[n] = { n: 1, best: 1 };
        for (const s of d.setups) M.state.done[s.id] = { n: 1, best: 1 };
        delete M.state.done[id];
        const p = F.planOf({ def: d }); p.approach = 'quiet'; p.stage = null; p.play = g.who;
        M.plan(id).call = null;
        for (const k of keys) C.call(k, id);
        // (one still on the way at the start: refused while nobody is here)
        const early = M.start(id, { force: true, fresh: true });
        for (const m of C.rec(id).members) m.eta = 0;
        for (let i = 0; i < 20; i++) g.frame();
        const before = g.roster.chars.map((c, i) => (i === g.who ? g.money : c.money));
        const ok = M.start(id, { force: true, fresh: true });
        for (let i = 0; i < 6; i++) g.frame();
        return { ok, early, waitWhy: C.waitWhy, before, size: C.size(id), mates: F.squad.mates.map((m) => ({ i: m.i, name: m.name, role: m.role })), roles: { ...F.squad.roles }, who: g.who };
    }, keys);
    if (!set.ok) return { err: 'did not start', set };
    for (let k = 0; k < 40; k++) { const t = await step(); if (t.none) break; await autoStep(30); }
    const res = await ev(() => {
        const g = window.__NH, M = g.missions, F = g.four;
        if (M.screens.endShown) M.screens.endAct('ok');
        return { pass: !!(M.lastResult && M.lastResult.pass), why: M.lastResult && M.lastResult.why, lines: M.lastResult && M.lastResult.lines, split: F.lastSplit && { take: F.lastSplit.take, shares: F.lastSplit.shares, ways: F.lastSplit.ways }, money: g.roster.chars.map((c, i) => (i === g.who ? g.money : c.money)), crewAfter: g.crewCall.crew('f4_branch').length };
    });
    return { set, res };
}
check('split', 'jobs with 2, 3 and 4 people (a hired hand among them): the squad is those who came, the take split by the number', async () => {
    const fails = [];
    const who = await ev(() => window.__NH.who);
    const others = [0, 1, 2, 3].filter((i) => i !== who);
    for (const keys of [[`c${others[0]}`], [`c${others[0]}`, 'h:juno'], [`c${others[0]}`, `c${others[1]}`, `c${others[2]}`]]) {
        const n = keys.length + 1;
        const r = await playWith(keys);
        if (r.err) { fails.push(`${n}: ${r.err}`); continue; }
        log(`  ${n} people: squad ${r.set.mates.map((m) => `${m.name} (${m.role})`).join(', ')}; parts ${JSON.stringify(r.set.roles)}`);
        log(`    ${r.res.pass ? 'passed' : `FAILED ${r.res.why}`}: ${JSON.stringify(r.res.split)}; lines: ${(r.res.lines || []).slice(0, 6).join(' | ')}`);
        if (r.set.early) fails.push(`${n}: started with nobody at the board`);
        if (r.set.mates.length !== n - 1) fails.push(`${n}: the squad had ${r.set.mates.length} AI members`);
        if (!r.res.pass) { fails.push(`${n}: the job did not pass (${r.res.why})`); continue; }
        const sh = Object.values(r.res.split.shares || {}).filter((x) => x > 0);
        if (r.res.split.ways !== n || sh.length !== n || sh.some((x) => Math.abs(x - r.res.split.take / n) > 1)) fails.push(`${n}: not split ${n} ways: ${JSON.stringify(r.res.split)}`);
        const gained = r.res.money[who] - r.set.before[who];
        // (the job's own small extras, a pick-up or a bonus, may come on top of the share)
        if (gained < r.res.split.take / n - 2 || gained > r.res.split.take / n + usd('reward', 5000)) fails.push(`${n}: the player got ${gained}, not ${Math.round(r.res.split.take / n)}`);
        if (keys.includes('h:juno') && !r.set.mates.some((m) => m.name === 'Juno Szabo')) fails.push('the hired hand was not in the squad under her own name');
        if (r.res.crewAfter !== 0) fails.push(`${n}: the crew list was not spent after the job`);
    }
    return fails.length ? fails.join('; ') : null;
});

// GETAWAY FIX: the AI driver's escape with three stars, three runs of up to 100 s of game time
async function escapeRun(n) {
    await fresh();
    const st = await ev(() => {
        const g = window.__NH, M = g.missions, F = g.four, id = 'f4_branch', d = M.defs.get(id);
        for (const x of d.needs || []) M.state.done[x] = { n: 1, best: 1 };
        for (const x of d.setups) M.state.done[x.id] = { n: 1, best: 1 };
        delete M.state.done[id];
        const p = F.planOf({ def: d }); p.approach = 'quiet'; p.stage = null; p.play = 1; p.getaway = undefined; p.planted = null;
        Object.assign(p.roles, { inside: 1, hacker: 3, gunman: 2, driver: 0 });
        M.plan(id).call = null;
        return { ok: M.start(id, { force: true, fresh: true }), car: F.planOf({ def: d }).getaway };
    });
    if (!st.ok) return { err: 'did not start' };
    for (let k = 0; k < 60; k++) { const t = await step(); if (t.none || t.type === 'escape4') break; await autoStep(30); }
    const t0 = await ev(() => { const g = window.__NH, F = g.four, M = g.missions; g.crimes.setWanted(3, 'A bank robbery', { desc: true }); g.crimes.response.setRoadBlocks('on'); const c = F.getaway.car; return { step: M.current && M.current.o && M.current.o.def.type, ai: F.getaway.aiDrives, prepped: !!(c && c.crewPrepped), kind: c && c.kind, cap: g.police.pursuitCap }; });
    if (t0.step !== 'escape4') return { err: `no escape step (${t0.step})` };
    const r = await ev(() => {
        const g = window.__NH, M = g.missions, F = g.four;
        let maxChasing = 0, units = 0, k = 0; window.__trace = [];
        for (; k < 3000; k++) {
            const m = M.current;
            if (!m || !m.o || m.o.def.type !== 'escape4' || g.police.wanted === 0) break;
            g.frame();
            maxChasing = Math.max(maxChasing, g.police.chasing || 0);
            if (k % 300 === 0) { const o = m.o, c = F.getaway.car, P = c ? c.group.position : g.playerPos(); let nd = 1e9; for (const u of g.police.units) nd = Math.min(nd, u.car.group.position.distanceTo(P)); (window.__trace = window.__trace || []).push(`${Math.round(k / 30)}s w${g.police.wanted}${g.police.seen ? 'S' : ''} ${o.phase}${o.shake ? '/shake' : ''} v${c ? Math.round(c.forwardSpeed()) : '-'} swap${o.swap ? Math.round(Math.hypot(P.x - o.swap.x, P.z - o.swap.z)) : '-'} cop${Math.round(nd)} dmg${c ? (c.damage || 0).toFixed(2) : '-'}`); }
            units = Math.max(units, g.police.units.length);
        }
        const m = M.current, es = m && m.escapeStats;
        const why = M.lastResult && M.lastResult.why;
        return { trace: window.__trace.join(' | '), why, step: m && m.o && m.o.def.type, secs: +(k / 30).toFixed(1), wanted: g.police.wanted, swapped: m && m.swapped, auto: es && es.autoLost !== undefined ? +es.autoLost.toFixed(1) : null, dmg: es ? +es.dmg.toFixed(3) : null, maxChasing, units };
    });
    await ev(() => { const M = window.__NH.missions; if (M.current) M.abort(); if (M.screens.endShown) M.screens.endAct('ok'); });
    return { ...t0, ...r, car: st.car };
}
check('getaway', 'Getaway fix: the AI driver loses three stars within 100 s in most of three runs (prepared car, three cars chasing at most, lost after an unseen switch)', async () => {
    const runs = [];
    for (let n = 0; n < 3; n++) { const r = await escapeRun(n); runs.push(r); log(`  run ${n + 1}: ${JSON.stringify(r)}`); }
    const bad = runs.filter((r) => r.err);
    if (bad.length) return `a run did not reach the escape: ${bad.map((r) => r.err).join('; ')}`;
    if (runs.some((r) => !r.prepped || r.cap !== 3 || r.car !== 'muscle')) return 'the car was not prepared, or no chase cap, or not the muscle car by default';
    if (runs.some((r) => r.maxChasing > 3)) return 'more than three patrol cars chased at once';
    const lost = runs.filter((r) => r.wanted === 0 && r.secs <= 100).length;
    log(`  lost all three stars within 100 s in ${lost} of 3 runs`);
    return lost >= 2 ? null : `lost the stars in only ${lost} of 3 runs`;
});

check('save', 'the crew list (who is coming, their part, the ETA) is saved and loaded', async () => {
    await fresh();
    const before = await ev(() => {
        const g = window.__NH, C = g.crewCall, id = 'f4_armoured', others = [0, 1, 2, 3].filter((i) => i !== g.who);
        C.call(`c${others[0]}`, id); C.call('h:rook', id);
        C.rec(id).members[0].eta = 0;
        for (let i = 0; i < 20; i++) g.frame();
        return C.crew(id);
    });
    const ok = await reload('crewcall');
    const after = await ev(() => window.__NH.crewCall.crew('f4_armoured'));
    log(`  before: ${JSON.stringify(before)}`);
    log(`  after a reload: ${JSON.stringify(after)}`);
    if (!ok) return 'the save failed';
    if (after.length !== before.length || after.some((c, k) => c.key !== before[k].key || c.role !== before[k].role || c.status !== before[k].status)) return 'the crew came back different';
    return null;
});

check('pictures', 'the map legend with the crew heists, the phone\'s Crew app (1280 x 720)', async () => {
    if (noShots) return null;
    await fresh();
    await ev(() => {
        const g = window.__NH, C = g.crewCall, id = C.job().id, others = [0, 1, 2, 3].filter((i) => i !== g.who);
        C.call(`c${others[0]}`, id); C.call(`c${others[1]}`, id); C.call('h:juno', id);
        C.rec(id).members[0].eta = 0;
        for (let i = 0; i < 4; i++) g.frame();
        g.noDraw = false;
        g.ui.subtitle('', 0.01);
        g.phone.show(); g.phone.openApp('crew');
        for (let i = 0; i < 3; i++) g.frame();
    });
    await page.screenshot({ path: path.join(shotDir, 'crew-phone.jpg'), type: 'jpeg', quality: 85 });
    await ev(() => { const g = window.__NH; g.phone.hide(); for (let i = 0; i < 2; i++) g.frame(); g.pause(); for (let i = 0; i < 4; i++) g.frame(); });
    await page.screenshot({ path: path.join(shotDir, 'crew-map.jpg'), type: 'jpeg', quality: 85 });
    await ev(() => { const g = window.__NH; g.resume(); g.noDraw = true; });
    log('  pictures: shots/r9-cine/crew-phone.jpg, crew-map.jpg');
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
        let fail = null;
        try { fail = await c.run(); } catch (e) { fail = `the check itself failed: ${e.message.split('\n')[0]}`; }
        results.push({ name: c.name, fail });
        log(`${fail ? 'FAIL' : 'ok  '} ${c.name} (${((Date.now() - t0) / 1000).toFixed(0)} s)${fail ? `: ${fail}` : ''}`);
    }
} catch (e) {
    errors.push(`run: ${e.message}`);
}
await browser.close();
clearTimeout(deadline);
const failed = results.filter((r) => r.fail);
for (const e of errors.slice(0, 10)) log(e);
log(`${results.length - failed.length} of ${results.length} checks passed${errors.length ? `, ${errors.length} errors` : ''}`);
process.exit(failed.length || errors.length ? 1 : 0);
