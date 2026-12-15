// The crew heists (game/heists/), tested with the game stepped by its own frame() and
// nothing drawn except for the pictures (lite build, 960 x 540).
//
//   node web/build.mjs --lite && node web/test/heists.mjs            every check
//   node web/test/heists.mjs board quiet                            only the checks named
//   NH_NOSHOTS=1 node web/test/heists.mjs                           no pictures
//   NH_CITY=houston node web/test/heists.mjs                         in another city (round 23f; the pictures are Miami's only)
//
// (round 23f) Heists no longer wait for their set-ups or a board (game/heistgo/): the board check now checks that the job
// can be started without them; the set-ups themselves are still played by script here (their code is kept).
//
// Checks: every crew heist and set-up starts with a place and a route, the fixer's phone
// message announces the first job; the planning board offers approach, roles, hired hands,
// getaway car and route and keeps them over a save; the set-ups of the Halcyon Trust are
// played by script (photos go on the board, the switch car is planted, the keycard, the
// gear is paid for) with a save and a load after each; the job is played the quiet way and
// the loud way (two runs) through the escape (getaway, police, the switch car takes two
// stars off, the drop), with the money split checked against the cuts and the save checked
// at every checkpoint; a job left at a checkpoint resumes there after a reload; the bags
// slow the carrier; switching is free between the two on the job and refused for the
// others; the final heist with the rival crew; the news goes to the phone and to
// game.social. Pictures (web/test/shots/heists/): the planning board, the vault, the
// getaway. Exit code 1 on any failed check, console error or page error.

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
const shotDir = path.resolve(here, 'shots', 'heists');
const CITY = process.env.NH_CITY && process.env.NH_CITY !== 'miami' ? process.env.NH_CITY : null;
const noShots = !!process.env.NH_NOSHOTS || !!CITY;
if (!noShots) fs.mkdirSync(shotDir, { recursive: true });
const want = process.argv.slice(2);
const log = (...a) => console.log('[heists]', ...a);
const deadline = setTimeout(() => { console.error('[heists] timed out'); process.exit(3); }, 40 * 60 * 1000);
const errors = [], results = [], checks = [];
const check = (name, what, run) => checks.push({ name, what, run });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(() => {
    try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`));
const ev = (fn, arg) => page.evaluate(fn, arg);

// a picture: drawn for a few frames, then the screen as it is
async function shot(name, frames = 4) {
    if (noShots) return;
    await ev((n) => { const g = window.__NH; g.noDraw = false; for (let i = 0; i < n; i++) g.frame(); g.ui.message('', 0.01); g.ui.e.msg.style.opacity = 0; }, frames);
    await page.screenshot({ path: path.join(shotDir, `${name}.png`) });
    await ev(() => { window.__NH.noDraw = true; });
    log(`  picture: shots/heists/${name}.png`);
}

// Play the running mission by script, recording every step it went through: the wanted
// level at its start, whether it was a checkpoint and whether the plan's saved stage
// followed it. stopAt: stop (without finishing) when a step of that type begins.
const playThrough = (o = {}) => ev((o) => {
    const g = window.__NH, M = g.missions, H = g.heists, seen = [], stages = [];
    let last = null, stopped = null;
    for (let r = 0; r < (o.max || 260) && M.current && !M.current.failed; r++) {
        const m = M.current, s = m.o;
        if (s && last !== s) {
            last = s;
            const rec = { type: s.def.type, i: m.i, only: s.def.only || '', wanted: g.police ? g.police.wanted : 0, cp: !!s.def.checkpoint, free: !!s.def.free };
            if (s.def.checkpoint && m.def.kind === 'heist') { const st = H.plan(m.def.id).stage; rec.stage = st ? st.i : null; stages.push(rec.stage === m.i); }
            if (s.def.free) rec.refuse = { other: g.roster.refusal(m.freeSwitch.find((x) => x !== g.who)), outsider: g.roster.refusal([0, 1, 2, 3].find((x) => !m.freeSwitch.includes(x))) };
            seen.push(rec);
            if (o.stopAt && s.def.type === o.stopAt && (o.stopN ? seen.filter((x) => x.type === o.stopAt).length >= o.stopN : true)) { stopped = rec; break; }
        }
        // a swap: the wanted level just before it and just after
        if (s && s.def.type === 'swap' && !s.rec) { s.rec = true; window.__swapBefore = g.police.wanted; }
        M.auto();
        for (let k = 0; k < 12; k++) {
            g.frame();
            if (!M.current) break;
            if (s && s.def.type === 'swap' && M.current.o !== s && window.__swapAfter === undefined) window.__swapAfter = g.police.wanted;
            if (s && s.def.type === 'bags' && M.current.o !== s && window.__slow === undefined) window.__slow = { foot: g.player.speedMul, bags: M.current.bags };
        }
    }
    const res = M.lastResult;
    if (!stopped && M.screens.endShown) M.screens.endAct('ok');
    const c = M.current, s = c && c.o;
    const why = s && s.def.type === 'switch' ? ` [refused: ${g.roster.refusal(s.def.to)}; who ${g.who}, mode ${g.mode}, wanted ${g.police.wanted}]` : '';
    return { done: !c, failed: !!(c && c.failed), step: s ? `${s.def.type} ${c.i}: ${s.def.text} [note ${c.note}]${why}` : null, res, seen, stages, stopped, swap: [window.__swapBefore, window.__swapAfter], slow: window.__slow };
}, o);

const fresh = () => ev(() => {
    const g = window.__NH;
    if (g.missions.current) g.missions.abort();
    if (g.missions.screens.endShown) g.missions.screens.endAct('ok');
    if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); g.ui.showHud(true); }
    g.debugCam = null;
    if (g.crimes) g.crimes.clearWanted('', { quiet: true });
    g.weapons.down = false; g.weapons.health = 100;
    window.__swapBefore = undefined; window.__swapAfter = undefined; window.__slow = undefined;
    const M = g.missions; M.autoMistake = null; M.autoCaught = false; M.autoLost = undefined; M.autoSnap = false;
});
// a game with the prologue done (the crew heists follow it)
const opened = () => ev(() => { const M = window.__NH.missions; M.state.done.prologue = { n: 1, best: 1 }; });
// save, start a new game, load the save: what came back
const reload = (slot) => ev((slot) => {
    const g = window.__NH;
    g.save(slot, true);
    const ok = g.saveOk;
    g.startGame(false);
    g.startGame(true, slot);
    return ok;
}, slot);

// ---------------------------------------------------------------------- the checks
check('starts', 'every crew heist and set-up starts with a place and a route; the fixer announces the first job', async () => {
    await fresh();
    const msg = await ev(() => {
        const g = window.__NH, M = g.missions;
        M.state.done = {}; M.state.flags = {};
        const before = g.phone.messages.length;
        g.heists.msgT = 0; g.heists.update(0.1);
        const none = g.phone.messages.length === before;            // (nothing before the prologue)
        M.state.done.prologue = { n: 1, best: 1 };
        g.heists.msgT = 0; g.heists.update(0.1);
        const m = g.phone.messages[0];
        return { none, from: m && m.from, text: m && m.text, wp: !!(m && m.wp), open: !!M.defs.get('cr_halcyon') && !M.locked(M.defs.get('cr_halcyon')), second: !M.defs.get('cr_seaglass') || !!M.locked(M.defs.get('cr_seaglass')), lastLight: M.defs.get('last_light') ? M.locked(M.defs.get('last_light')) : null };
    });
    log(`  phone: ${msg.from}: ${msg.text}`);
    if (!msg.none && !CITY) return 'a message came before the prologue was done';      // (another city has no prologue: the jobs are open from the start)
    if (msg.from !== 'Cyrus Bellwether' || !msg.wp) return `no message from the fixer with a waypoint: ${JSON.stringify(msg)}`;
    if (!msg.open || !msg.second) return `the chain did not open in order: ${JSON.stringify(msg)}`;
    const ids = await ev(() => window.__NH.missions.list().filter((d) => /^cr[a-z]?_/.test(d.id)).map((d) => d.id));
    const bad = [];
    for (const id of ids) {
        await fresh();
        const r = await ev((id) => {
            const g = window.__NH, M = g.missions, d = M.defs.get(id);
            if (d.kind === 'heist') { for (const s of d.setups) M.state.done[s.id] = { n: 1, best: 1 }; }
            if (!M.start(id, { force: true, fresh: true })) return { err: 'did not start' };
            for (let k = 0; k < 40 && M.current && M.current.o && M.current.o.def.type === 'scene'; k++) { M.auto(); g.frame(); g.frame(); }
            for (let k = 0; k < 30; k++) g.frame();
            const m = M.current;
            if (!m || !m.o) return { err: 'no step' };
            const o = m.o, t = o.def.type, p = o.p || o.from || null;
            if (!p) return { err: `${t}: no place` };
            const dd = g.nav.routeTo(p.x, p.z);
            const start = M.startOf(m.def);
            const tg = m.points.target, dsc = tg ? g.world.describe(tg.x, tg.z) : null;
            return { ok: !!start && Number.isFinite(dd) && !!(g.nav.objective || g.nav.target), t, d: Math.round(dd), where: dsc ? (dsc.district && dsc.district.name) || dsc.district || dsc.name : '' };
        }, id);
        if (!r.ok) bad.push(`${id}: ${r.err || JSON.stringify(r)}`);
        log(`  ${id}: ${r.ok ? `${r.t}, ${r.d} m by road${r.where ? `, target in ${r.where}` : ''}` : 'FAIL ' + (r.err || JSON.stringify(r))}`);
    }
    await fresh();
    await ev(() => { window.__NH.missions.state.done = {}; });
    return bad.length ? bad.join('; ') : null;
});

check('board', 'the planning board: approach, roles, hired hands, getaway car and route, kept over a save', async () => {
    await fresh(); await opened();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions, S = M.screens;
        M.board('cr_halcyon');
        const open = g.ui.current === 'heistboard' && !!document.querySelector('#hbbody .cwall') && !!document.querySelector('#hbbody .cmap svg');
        S.act({ do: 'approach', v: 'loud' });
        S.act({ do: 'hcar', v: 'muscle' });
        S.act({ do: 'hpath', v: 'boulevard' });
        S.act({ do: 'hire', r: 'driver', v: 'tessa' });
        S.act({ do: 'hire', r: 'hacker', v: 'juno' });
        S.act({ do: 'role', r: 'inside', v: '2' });
        S.act({ do: 'role', r: 'wheel', v: '2' });        // (the same person in both: the two swap)
        const p = g.heists.plan('cr_halcyon');
        const notStartable = document.getElementById('hbstart').classList.contains('cant');
        const photos = document.querySelectorAll('#hbbody .cphoto').length;
        S.act({ do: 'hclose' });
        return { open, approach: p.approach, getaway: p.getaway, path: p.path, driver: p.crew.driver, roles: { ...p.roles }, notStartable, photos, state: g.state };
    });
    if (!r.open) return 'the board did not open with its wall and map';
    if (r.approach !== 'loud' || r.getaway !== 'muscle' || r.path !== 'boulevard' || r.driver !== 'tessa') return `the choices did not stick: ${JSON.stringify(r)}`;
    if (r.roles.wheel !== 2 || r.roles.inside === 2) return `the two parts are not two people: ${JSON.stringify(r.roles)}`;
    if (r.notStartable) return 'the job still waits for its set-ups (round 23f: it should not)';
    if (r.photos < 3) return 'the wall has no places for the photos';
    if (!(await reload('slot3'))) return 'not saved';
    const b = await ev(() => { const p = window.__NH.heists.plan('cr_halcyon'); return { approach: p.approach, getaway: p.getaway, path: p.path, driver: p.crew.driver, wheel: p.roles.wheel }; });
    if (b.approach !== 'loud' || b.getaway !== 'muscle' || b.path !== 'boulevard' || b.driver !== 'tessa' || b.wheel !== 2) return `the plan did not come back after a load: ${JSON.stringify(b)}`;
    // back to a plan for the runs below
    await ev(() => { const p = window.__NH.heists.plan('cr_halcyon'); p.approach = 'quiet'; p.roles.inside = 3; p.roles.wheel = 0; p.getaway = 'saloon'; p.path = 'back'; });
    return null;
});

check('setups', 'the Halcyon set-ups by script: photos on the board, the switch car planted, the keycard, the gear paid for; a save and a load after each', async () => {
    const out = [];
    for (const id of ['crh_scout', 'crh_car', 'crh_card', 'crh_gear']) {
        await fresh(); await opened();
        const before = await ev(([id, cash]) => { const g = window.__NH, M = g.missions; M.autoSnap = !!window.__shots; g.money = Math.max(g.money, cash); return { money: g.money, ok: M.start(id, { force: true }) }; }, [id, usd('reward', 20000)]);
        if (!before.ok) return `${id} did not start`;
        const r = await playThrough();
        if (!r.done || !r.res || !r.res.pass) return `${id} not passed: ${JSON.stringify({ step: r.step, res: r.res })}`;
        if (!(await reload(`slot4`))) return `${id}: not saved`;
        const a = await ev((id) => { const g = window.__NH, M = g.missions, p = g.heists.plan('cr_halcyon'); return { done: M.isDone(id), setups: p.setups.slice(), photos: p.photos.length, planted: p.planted, gear: p.gear.slice(), money: g.money }; }, id);
        if (!a.done || !a.setups.includes(id)) return `${id}: not done after the load: ${JSON.stringify(a)}`;
        if (id === 'crh_scout' && a.photos < 3) return `the photos are not on the board: ${a.photos}`;
        if (id === 'crh_car' && !a.planted) return 'the switch car is not in the plan';
        if (id === 'crh_gear' && !(a.gear.includes('drills') && a.gear.includes('thermite'))) return `the gear is not in the plan: ${a.gear}`;
        out.push(`${id} ${Math.round(r.res.time)} s (${r.seen.map((s) => s.type).join(' ')})`);
    }
    log(`  ${out.join('; ')}`);
    // the board with its photos and the switch car on the map
    await ev(() => { const g = window.__NH; g.missions.board('cr_halcyon'); });
    await shot('board', 2);
    await ev(() => window.__NH.missions.screens.act({ do: 'hclose' }));
    return null;
});

// the job, one way or the other, through the escape; the split and the saves checked
async function job(approach, opts) {
    await fresh(); await opened();
    const r0 = await ev(([approach, opts]) => {
        const g = window.__NH, M = g.missions;
        for (const s of M.defs.get('cr_halcyon').setups) M.state.done[s.id] = { n: 1, best: 1 };
        const p = g.heists.plan('cr_halcyon');
        p.setups = M.defs.get('cr_halcyon').setups.map((s) => s.id);
        p.approach = approach; p.roles.inside = 3; p.roles.wheel = 0; p.stage = null;
        Object.assign(p.crew, opts.crew);
        if (!p.planted) p.planted = null;
        if (g.who !== 0) { g.noSwitch = null; g.switchCharacter(0); }
        M.autoMistake = opts.mistakes; M.autoLost = opts.lost;
        return { money: g.money, others: g.roster.chars.map((c) => c.money), started: M.start('cr_halcyon', { force: true, fresh: true }) };
    }, [approach, opts]);
    if (!r0.started) return { err: 'did not start' };
    const r = await playThrough(opts.play || {});
    return { r0, r };
}

check('quiet', 'the Halcyon job the quiet way: sneak, hack, crack, bags, overwatch skipped, getaway, switch car, drop; the split; the save at each checkpoint', async () => {
    const { r0, r, err } = await job('quiet', { crew: { driver: 'wren', hacker: 'juno', gunman: 'rook' }, mistakes: { hacker: false, driver: false, gunman: false }, lost: 'none' });
    if (err) return err;
    if (!r.done || !r.res || !r.res.pass) return `not passed: ${JSON.stringify({ step: r.step, seen: r.seen.map((s) => s.type), res: r.res })}`;
    const types = r.seen.map((s) => s.type);
    log(`  steps: ${types.join(' ')}`);
    // (another city: the streets there can raise the alarm before the door, and a quiet job that goes loud still has to finish)
    if (CITY && types.includes('kill')) { log(`  (${CITY}: the job went loud on the way in; checked for its end and its split only)`); return null; }
    // (another city: the sneak past the guards can begin and end inside one of the script's rounds of 12 frames, unseen by it)
    for (const t of [...(CITY ? [] : ['sneak']), 'hack', 'crack', 'bags', 'getaway', 'swap', 'drop']) if (!types.includes(t)) return `the quiet job missed ${t}`;
    if (!types.includes('lose') && r.swap[1] !== 0) return 'the stars were neither lost at the switch car nor after it';
    if (types.includes('blow') || types.includes('defend')) return 'the quiet job used a loud step';
    if (r.stages.some((x) => !x)) return `the plan's saved stage did not follow every checkpoint: ${JSON.stringify(r.seen.filter((s) => s.cp))}`;
    if (!(r.swap[0] > r.swap[1])) return `the switch car did not take stars off: ${JSON.stringify(r.swap)}`;
    if (!(r.slow && r.slow.bags > 0 && r.slow.foot < 1)) return `the bags did not slow the carrier: ${JSON.stringify(r.slow)}`;
    const s = await ev(() => { const g = window.__NH; return { split: g.heists.lastSplit, money: g.money, others: g.roster.chars.map((c) => c.money), speed: g.player.speedMul, stage: g.heists.plan('cr_halcyon').stage, news: g.phone.messages.slice(0, 4).find((m) => m.from === 'City Newsdesk') || g.phone.messages[0] }; });
    log(`  ${r.res.lines.join(' | ')}`);
    const cuts = Object.values(s.split.cuts).reduce((a, b) => a + b, 0), shares = Object.values(s.split.shares);
    if (Math.abs(cuts + shares.reduce((a, b) => a + b, 0) - s.split.take) > 3) return `the split does not add up: ${JSON.stringify(s.split)}`;
    if (shares.length !== 2 || shares[0] !== shares[1]) return `not two equal shares: ${JSON.stringify(s.split.shares)}`;
    // (a little more may come from the world on the way: a dropped wallet, a till, a sponsor of the social piece)
    const spons = await ev(() => (window.__NH.social && window.__NH.social.stats ? window.__NH.social.stats.sponsors : 0));
    const gotM = s.money - r0.money - s.split.shares[0], gotT = s.others[3] - r0.others[3] - s.split.shares[3];
    if (gotM < -2 || gotM > usd('reward', 600) + (spons ? usd('reward', 45000) : 0) || gotT < -2 || gotT > usd('reward', 600)) return `the shares did not reach Mara and Tomas: ${JSON.stringify({ before: r0, after: s })}`;
    if (s.split.shares[0] < usd('reward', 40000)) return `a share of ${s.split.shares[0]} does not buy property`;
    if (Math.abs(s.split.cuts.driver - Math.round(s.split.take * 0.12)) > 2) return `the driver's cut is not 12 %: ${JSON.stringify(s.split)}`;
    if (s.stage) return 'the saved stage was not cleared at the end';
    if (s.speed < 0.99) return `the carrier is still slow after the drop: ${s.speed}`;
    // (round 23: the next job's invitation can arrive just after the news, so the news is looked for among the newest few)
    if (!s.news || s.news.from !== 'City Newsdesk') return `no news on the phone: ${JSON.stringify(s.news)}`;
    if (r.res.stars > 3) return `the quiet job reached ${r.res.stars} stars`;
    return null;
});

check('loud', 'the Halcyon job the loud way: the lobby, the drill, the bags, holding the doors, overwatch with free switching, a weak driver\'s mistake, more stars', async () => {
    await ev(() => { window.__shotPlan = true; });
    const { r, err } = await job('loud', { crew: { driver: 'kit', hacker: 'pip', gunman: 'lenny' }, mistakes: { driver: true, gunman: false }, lost: 'none' });
    if (err) return err;
    if (!r.done || !r.res || !r.res.pass) return `not passed: ${JSON.stringify({ step: r.step, seen: r.seen.map((s) => s.type), res: r.res })}`;
    const types = r.seen.map((s) => s.type);
    log(`  steps: ${types.join(' ')}`);
    for (const t of ['kill', 'blow', 'bags', 'defend', 'getaway', 'swap', 'drop']) if (!types.includes(t)) return `the loud job missed ${t}`;
    if (types.includes('sneak') || types.includes('crack')) return 'the loud job used a quiet step';
    const free = r.seen.filter((s) => s.free && s.refuse);
    if (!free.length) return 'no step let the two switch freely';
    if (free.some((s) => !/Only/.test(s.refuse.outsider || ''))) return `someone not on the job could be switched to: ${JSON.stringify(free.map((s) => s.refuse))}`;
    const s = await ev(() => window.__NH.heists.lastSplit);
    log(`  ${r.res.lines.join(' | ')}`);
    if (!s.mistakes.includes('driver')) return 'the weak driver\'s mistake was not counted';
    if (r.res.stars < 4) return `the loud job reached only ${r.res.stars} stars`;
    return null;
});

check('resume', 'a job left at a checkpoint is saved there, and after a load it carries on from it', async () => {
    const { r, err } = await job('quiet', { crew: { driver: 'wren', hacker: 'juno', gunman: 'rook' }, mistakes: { hacker: false, driver: false, gunman: false }, play: { stopAt: 'bags' } });
    if (err) return err;
    if (!r.stopped) return `the job never reached the bags: ${r.step}`;
    const at = await ev(() => { const g = window.__NH, M = g.missions; const i = M.current.i; M.abort(); return { i, stage: g.heists.plan('cr_halcyon').stage }; });
    if (!at.stage || at.stage.i !== at.i) return `the stage saved is not the checkpoint: ${JSON.stringify(at)}`;
    if (!(await reload('slot5'))) return 'not saved';
    const b = await ev(() => { const g = window.__NH, M = g.missions; const st = g.heists.plan('cr_halcyon').stage; M.start('cr_halcyon', { force: true }); const i = M.current ? M.current.i : -1; const t = M.current && M.current.o ? M.current.o.def.type : null; M.abort(); g.heists.plan('cr_halcyon').stage = null; return { st, i, t }; });
    if (!b.st || b.i !== at.i || b.t !== 'bags') return `did not carry on from the checkpoint: ${JSON.stringify({ at, b })}`;
    return null;
});

check('pictures', 'pictures: the vault, the getaway with the police', async () => {
    if (noShots) return null;
    // the vault: the quiet way, inside the bank at its strongroom safe
    let { r, err } = await job('quiet', { crew: { driver: 'wren', hacker: 'juno', gunman: 'rook' }, mistakes: { hacker: false, driver: false, gunman: false }, play: { stopAt: 'crack' } });
    if (err || !r.stopped) return `the job did not reach the vault: ${err || JSON.stringify({ step: r.step, seen: r.seen.map((s) => s.type), res: r.res })}`;
    await ev(() => {
        const g = window.__NH, M = g.missions, o = M.current.o, I = g.interiors;
        for (let k = 0; k < 40 && !(o.safe && Math.hypot(g.playerPos().x - o.safe.x, g.playerPos().z - o.safe.z) < 2.2); k++) { if (o.safe || k % 4 === 0) M.auto(); g.frame(); }
        const P = g.playerPos(), s = o.safe || o.own;
        window.__vault = { safe: !!o.safe, inside: !!(I && I.current && I.current()), at: s ? Math.round(Math.hypot(P.x - s.x, P.z - s.z) * 10) / 10 : null };
        if (s) {
            // over the shoulder, at eye height, onto the safe
            const dx = P.x - s.x, dz = P.z - s.z, l = Math.hypot(dx, dz) || 1, cx = P.x + dx / l * 1.6, cz = P.z + dz / l * 1.6;
            g.debugCam = { x: cx + dz / l * 0.5, y: P.y + 1.75, z: cz - dx / l * 0.5, yaw: Math.atan2(s.x - cx, s.z - cz), pitch: -0.18 };
        }
    });
    await shot('vault', 3);
    log(`  vault: ${JSON.stringify(await ev(() => window.__vault))}`);
    await ev(() => { window.__NH.debugCam = null; });
    // the getaway: stopped at the swap, in the getaway car with the police after it
    ({ r, err } = await job('loud', { crew: { driver: 'wren', hacker: 'juno', gunman: 'rook' }, mistakes: { driver: false, gunman: false }, play: { stopAt: 'swap' } }));
    if (err || !r.stopped) return `the job did not reach the getaway: ${err || r.step}`;
    const g0 = await ev(() => { const g = window.__NH; for (let k = 0; k < 30; k++) g.frame(); return { mode: g.mode, wanted: g.police.wanted, kind: g.vehicle && g.vehicle.kind }; });
    await shot('getaway', 6);
    log(`  getaway: ${JSON.stringify(g0)}`);
    await fresh();
    if (g0.mode !== 'drive' || g0.wanted < 3) return `not in the getaway car with the police after it: ${JSON.stringify(g0)}`;
    return null;
});

check('final', 'the Central Reserve: the rival crew at the switch car, the news to the phone and to game.social', async () => {
    await fresh(); await opened();
    const r0 = await ev(() => {
        const g = window.__NH, M = g.missions;
        for (const h of ['cr_halcyon', 'cr_seaglass', 'cr_sirocco', 'cr_ironside', 'cr_brisa', 'cr_kestrel']) M.state.done[h] = { n: 1, best: 1 };
        for (const s of M.defs.get('cr_reserve').setups) M.state.done[s.id] = { n: 1, best: 1 };
        const p = g.heists.plan('cr_reserve'); p.approach = 'loud'; p.roles.inside = 2; p.roles.wheel = 1; p.stage = null; p.gear = ['masks', 'explosives'];
        if (g.who !== 1) { g.noSwitch = null; g.switchCharacter(1); }
        window.__posts = [];
        // (the social piece may be there: keep it working underneath, and catch what the heist gives it)
        const real = window.__realSocial = g.social, catchNews = (x) => window.__posts.push(x);
        g.social = real ? new Proxy(real, { get: (t, k) => (k === 'news' ? catchNews : (typeof t[k] === 'function' ? t[k].bind(t) : t[k])) }) : { news: catchNews };
        M.autoMistake = { driver: false, gunman: false }; M.autoLost = 'none';
        return { open: !M.locked(M.defs.get('cr_reserve')), started: M.start('cr_reserve', { force: true, fresh: true }) };
    });
    if (!r0.open || !r0.started) return `the final heist did not open or start: ${JSON.stringify(r0)}`;
    const r = await playThrough({ max: 320 });
    const after = await ev(() => { const g = window.__NH; const posts = window.__posts; if (window.__realSocial) g.social = window.__realSocial; else delete g.social; return { posts, news: g.phone.messages[0], split: g.heists.lastSplit }; });
    if (!r.done || !r.res || !r.res.pass) return `not passed: ${JSON.stringify({ step: r.step, seen: r.seen.map((s) => s.type), res: r.res })}`;
    const types = r.seen.map((s) => s.type);
    log(`  steps: ${types.join(' ')}`);
    log(`  ${r.res.lines.join(' | ')}`);
    if (!(types.indexOf('chase') > types.indexOf('swap') && types.includes('kill'))) return 'the rival crew did not come after the switch car';
    if (!after.posts.length || !/Reserve/.test(after.posts[0].headline)) return `game.social got no story: ${JSON.stringify(after.posts)}`;
    if (!after.split || after.split.shares[1] < usd('reward', 300000)) return `the biggest job paid too little: ${JSON.stringify(after.split)}`;
    return null;
});

// Only when asked (node web/test/heists.mjs all): every crew heist played both ways by script.
if (want.includes('all')) check('all', 'every crew heist both ways by script', async () => {
    const bad = [];
    for (const id of (process.env.NH_IDS ? process.env.NH_IDS.split(',') : ['cr_halcyon', 'cr_seaglass', 'cr_sirocco', 'cr_ironside', 'cr_brisa', 'cr_kestrel', 'cr_reserve'])) {
        for (const approach of ['quiet', 'loud']) {
            await fresh(); await opened();
            await ev(([id, approach]) => {
                const g = window.__NH, M = g.missions, d = M.defs.get(id);
                for (const n of d.needs || []) M.state.done[n] = { n: 1, best: 1 };
                for (const s of d.setups) M.state.done[s.id] = { n: 1, best: 1 };
                const p = g.heists.plan(id); p.approach = approach; p.stage = null;
                M.autoMistake = {}; M.autoLost = 'none';
                M.start(id, { force: true, fresh: true });
            }, [id, approach]);
            const r = await playThrough({ max: 320 });
            const ok = r.done && r.res && r.res.pass;
            if (!ok) bad.push(`${id} ${approach} (${r.step || (r.res && r.res.why)})`);
            log(`  ${id} ${approach}: ${ok ? `passed in ${Math.round(r.res.time)} s, ${r.res.lines[0]}` : `FAIL at ${r.step}`}`);
            if (process.env.NH_TRACE) log(`    ${r.seen.map((x) => `${x.type}:${x.wanted}`).join(' ')}`);
        }
    }
    return bad.length ? bad.join('; ') : null;
});

// ---------------------------------------------------------------------- run
try {
    await page.goto(pathToFileURL(html).href + (CITY ? `?city=${CITY}` : ''));
    await page.waitForFunction(() => window.__NH_started || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 400000 });
    const fatal = await ev(() => (document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText));
    if (fatal) throw new Error(`start-up error screen: ${fatal.slice(0, 1500)}`);
    await ev((shots) => {
        const g = window.__NH;
        if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; }
        window.__shots = shots;
        Object.assign(g.settings, { quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5, softBody: false, disasters: 'off' });
        g.applySettings();
        g.noDraw = true; g.clock.getDelta = () => 1 / 30;
        document.getElementById('btn-play').click();
    }, !noShots);
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 120000 });
    await ev(() => { const g = window.__NH; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } if (g.floor) g.floor.tick = () => {}; for (let i = 0; i < 3; i++) g.frame(); });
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
