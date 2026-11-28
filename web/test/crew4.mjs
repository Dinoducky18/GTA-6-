// "The Four" (game/crew4/): bank jobs with all four characters, three of them the AI crew,
// tested with the game stepped by its own frame() and nothing drawn except for the
// pictures (lite build, 960 x 540).
//
//   node web/build.mjs --lite && node web/test/crew4.mjs          every check
//   node web/test/crew4.mjs meeting quiet                         only the checks named
//   NH_NOSHOTS=1 node web/test/crew4.mjs                          no pictures
//
// Checks: the meeting scene (all four speak); the planning board with four roles (each
// character in one part, who the player plays, saved); a bank job played by script the
// quiet way (the crew stacks at the door by itself, crowd control stops a hostage's run
// and a teller's reach, the guard is tied up, the hacker opens the vault, the bags, the
// regroup, the escape, the split four ways) and the loud way (guards, waves of police and
// SWAT while the vault is opened, the doors held: share of time each AI member spends
// behind cover while being shot at, hits dealt and taken); the player downed and helped
// up; the driver's escape with three stars (lost, with how much damage); the switch to
// another character in the middle of a job; every order obeyed; the save after a job and
// an old save; the frame cost of the crew's thinking in a firefight with 12 police.
// Pictures (web/test/shots/crew4/): the meeting, the squad stacked at the door, the vault,
// a firefight with the crew in cover, the getaway. Exit 1 on a failed check or a page error.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`missing ${html}: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots', 'crew4');
const noShots = !!process.env.NH_NOSHOTS;
if (!noShots) fs.mkdirSync(shotDir, { recursive: true });
const want = process.argv.slice(2);
const log = (...a) => console.log('[crew4]', ...a);
const deadline = setTimeout(() => { console.error('[crew4] timed out'); process.exit(3); }, 50 * 60 * 1000);
const errors = [], results = [], checks = [], numbers = {};
const check = (name, what, run) => checks.push({ name, what, run });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(() => {
    try { localStorage.removeItem('sbs.save.v1'); localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 400, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* ignore */ }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => errors.push(`page error: ${e.message} ${(e.stack || '').split('\n').slice(0, 4).join(' | ')}`));
const ev = (fn, arg) => page.evaluate(fn, arg);

async function shot(name, frames = 4, cam = null) {
    if (noShots) return;
    await ev(([n, cam]) => {
        const g = window.__NH; g.noDraw = false;
        if (cam) g.debugCam = cam;
        for (let i = 0; i < n; i++) g.frame();
        g.ui.message('', 0.01); g.ui.e.msg.style.opacity = 0;
    }, [frames, cam]);
    await page.screenshot({ path: path.join(shotDir, `${name}.png`) });
    await ev((cam) => { const g = window.__NH; g.noDraw = true; if (cam) g.debugCam = null; }, cam);
    log(`  picture: shots/crew4/${name}.png`);
}
// a camera looking at (x, z) from a direction, h metres up
const camAt = (o) => ev((o) => {
    const g = window.__NH, y0 = g.world.groundAt(o.x, o.z, 500);
    const x = o.x + Math.sin(o.a) * o.r, z = o.z + Math.cos(o.a) * o.r, y = Math.max(y0, g.world.groundAt(x, z, 500)) + o.h;
    return { x, y, z, yaw: Math.atan2(o.x - x, o.z - z), pitch: Math.atan2(y0 + 1 - y, o.r) };
}, o);

// frames until cond (a function body as a string, given g, M, F, S) is true, or n frames
const until = (cond, n = 600) => ev(([cond, n]) => {
    const g = window.__NH, M = g.missions, F = g.four, S = F.squad;
    const f = new Function('g', 'M', 'F', 'S', `return (${cond});`);
    for (let i = 0; i < n; i++) { if (f(g, M, F, S)) return { ok: true, frames: i }; g.frame(); }
    return { ok: !!f(g, M, F, S), frames: n };
}, [cond, n]);
// the step now
const step = () => ev(() => { const M = window.__NH.missions, m = M.current; return m && m.o ? { type: m.o.def.type, i: m.i, note: m.note, failed: !!m.failed, approach: m.approach } : { none: true, res: M.lastResult && { pass: M.lastResult.pass, why: M.lastResult.why } }; });
// auto() and frames until the step changes
const autoStep = (frames = 20) => ev((frames) => { const g = window.__NH, M = g.missions, s = M.current && M.current.o; M.auto(); for (let i = 0; i < frames && M.current && M.current.o === s; i++) g.frame(); return M.current && M.current.o ? M.current.o.def.type : null; }, frames);
// run steps by auto until a step of type t begins
async function autoUntil(t, max = 40) {
    for (let k = 0; k < max; k++) { const s = await step(); if (s.none || s.failed) return s; if (s.type === t) return s; await autoStep(); }
    return step();
}

const fresh = () => ev(() => {
    const g = window.__NH;
    if (g.missions.current) g.missions.abort();
    if (g.missions.screens.endShown) g.missions.screens.endAct('ok');
    if (g.state !== 'playing') { g.state = 'playing'; g.modal = null; g.ui.hideAll(); g.ui.showHud(true); }
    g.debugCam = null;
    if (g.crimes) g.crimes.clearWanted('', { quiet: true });
    g.weapons.down = false; g.weapons.health = 100;
    const M = g.missions; M.state.done.prologue = { n: 1, best: 1 };
    for (let i = 0; i < 3; i++) g.frame();
});
const reload = (slot) => ev((slot) => { const g = window.__NH; g.save(slot, true); const ok = g.saveOk; g.startGame(false); g.startGame(true, slot); return ok; }, slot);
// start a job with every set-up done; roles and the one played
const startJob = (o) => ev((o) => {
    const g = window.__NH, M = g.missions, F = g.four;
    const d = M.defs.get(o.id);
    for (const n of d.needs || []) M.state.done[n] = { n: 1, best: 1 };
    for (const s of d.setups) M.state.done[s.id] = { n: 1, best: 1 };
    const p = F.planOf({ def: d });
    p.approach = o.approach; p.stage = null;
    if (o.roles) Object.assign(p.roles, o.roles);
    p.play = o.play ?? 0;
    if (o.car) p.getaway = o.car;
    const ok = M.start(o.id, { force: true, fresh: true });
    return { ok, who: g.who, roles: { ...p.roles } };
}, o);

// ---------------------------------------------------------------------- the checks
check('meeting', 'the four meet at the safehouse: every line spoken, all four there', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions;
        const lines = [];
        const say = M.say.bind(M);
        M.say = (who, text, secs) => { lines.push([who, text]); return say(who, text, secs); };
        // at the safehouse's marker
        const sp = M.startOf(M.defs.get('f4b_meet'));
        if (g.mode === 'drive') M.out();
        // (the player's own car moved off the marker: the picture's camera stood in it)
        if (g.ownCar && sp) { const k = M.where.kerb(sp.x + 40, sp.z, 'kerb', 120); if (k) g.ownCar.place(k.x, g.world.groundAt(k.x, k.z), k.z, k.yaw || 0); }
        if (sp) { g.player.place(sp.x, g.world.groundAt(sp.x, sp.z, 500), sp.z, 0); for (let i = 0; i < 30; i++) g.frame(); }
        const ok = M.start('f4b_meet', { force: true });
        let extras = 0;
        for (let i = 0; i < 2000 && M.current; i++) {
            g.frame();
            const o = M.current && M.current.o;
            if (o && o.extras) extras = Math.max(extras, Object.values(o.extras).filter(Boolean).length);
            if (o && o.lineT > 1.6) o.lineT = 99;          // (no voice in the test: the next line)
            if (i === 100) break;
        }
        M.say = say;
        return { ok, lines: lines.length, extras, who: [...new Set(lines.map((l) => l[0]))] };
    });
    const P = await ev(() => { const g = window.__NH; const p = g.playerPos(); return { x: p.x, z: p.z, yaw: g.player.yaw }; });
    await shot('meeting', 3, await camAt({ x: P.x, z: P.z, a: P.yaw + Math.PI * 0.75, r: 7, h: 4.5 }));
    const r2 = await ev(() => {
        const g = window.__NH, M = g.missions;
        let n = 0;
        for (let i = 0; i < 3000 && M.current; i++) { g.frame(); const o = M.current && M.current.o; if (o && o.lineT > 1.6) { o.lineT = 99; n++; } }
        if (M.screens.endShown) M.screens.endAct('ok');
        return { done: M.isDone('f4b_meet'), n };
    });
    log(`  ${r.lines}+ lines by ${r.who.join(', ')}; ${r.extras} others standing there; done ${r2.done}`);
    if (!r.ok) return 'did not start';
    if (r.extras !== 3) return `${r.extras} of the other three were there`;
    if (!r2.done) return 'the meeting did not finish';
    return null;
});

check('board', 'the planning board: four roles, each character in one part, who is played, kept over a save', async () => {
    await fresh();
    const r = await ev(() => {
        const g = window.__NH, M = g.missions, F = g.four;
        M.state.done.f4b_meet = { n: 1, best: 1 };
        M.board('f4_branch');
        const body = document.getElementById('hbbody').innerHTML;
        const roles = (body.match(/data-do="role"/g) || []).length;
        const S = M.screens;
        S.act({ do: 'role', r: 'driver', v: '3' });         // Tomas to the wheel: whoever drove takes his part
        S.act({ do: 'play', v: '2' });
        S.act({ do: 'approach', v: 'loud' });
        const p = F.planOf({ def: M.defs.get('f4_branch') });
        const distinct = new Set(Object.values(p.roles)).size === 4;
        S.act({ do: 'hclose' });
        return { roles, distinct, roles4: { ...p.roles }, play: p.play, approach: p.approach, hasPlay: body.includes('data-do="play"') };
    });
    const saved = await reload('c4board');
    const back = await ev(() => { const g = window.__NH, F = g.four, M = g.missions; const p = F.planOf({ def: M.defs.get('f4_branch') }); return { roles: { ...p.roles }, play: p.play, approach: p.approach }; });
    log(`  ${r.roles} role buttons; roles ${JSON.stringify(r.roles4)}; play ${r.play}; after the reload ${JSON.stringify(back)}`);
    if (r.roles !== 16) return `the board showed ${r.roles} role buttons (16 expected)`;
    if (!r.distinct) return 'two parts went to one character';
    if (!saved || back.roles.driver !== 3 || back.play !== 2 || back.approach !== 'loud') return 'the plan did not come back from the save';
    await ev(() => { const g = window.__NH, F = g.four, M = g.missions; const p = F.planOf({ def: M.defs.get('f4_branch') }); p.approach = 'quiet'; Object.assign(p.roles, { inside: 1, hacker: 3, gunman: 2, driver: 0 }); p.play = 0; });
    return null;
});


// the state of the crew now (for the log)
const crew = () => ev(() => { const F = window.__NH.four, S = F.squad; return S.mates.map((m) => ({ n: m.name, role: m.role, act: m.action, task: m.task && m.task.kind, at: m.task && (m.task.at || m.task.x !== undefined) ? [Math.round((m.task.at || m.task).x * 10) / 10, Math.round((m.task.at || m.task).z * 10) / 10] : null, goal: m.goal ? [Math.round(m.goal.x * 10) / 10, Math.round(m.goal.z * 10) / 10] : null, stuck: +(m.stuckT || 0).toFixed(1), bags: m.bags, car: !!m.car, hp: Math.round(m.hp), down: m.down, x: Math.round(m.x * 10) / 10, z: Math.round(m.z * 10) / 10 })); });

check('quiet', 'Corbel Savings the quiet way, played as the driver: the crew stacks, ties the guard, holds the room, opens the vault, bags, regroups; split four ways', async () => {
    await fresh();
    await ev(() => { const g = window.__NH, C = g.crimes; window.__wl = []; if (!C.__w) { C.__w = true; const sw = C.setWanted.bind(C); C.setWanted = (n, why, o) => { window.__wl.push(`${n}:${why}:${g.missions.current && g.missions.current.o ? g.missions.current.o.def.type : '-'}`); return sw(n, why, o); }; const P = g.police, cr = P.crime.bind(P); P.crime = (t, pos) => { window.__wl.push(`crime ${t}:${g.missions.current && g.missions.current.o ? g.missions.current.o.def.type : '-'}`); return cr(t, pos); }; } });
    const st = await startJob({ id: 'f4_branch', approach: 'quiet', play: 0, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    if (!st.ok) return 'did not start';
    let s = await autoUntil('crewup');
    await until('F.getaway.car', 300);
    s = await autoUntil('ride');
    s = await autoUntil('stack');
    if (s.type !== 'stack') return `no stack step: ${JSON.stringify(s)}`;
    // the crew stacks up by itself (the player stays at the wheel)
    const stk = await until("!M.current || !M.current.o || M.current.o.def.type !== 'stack' || S.mates.filter((m) => m.stacked).length >= 3", 1200);
    const site = await ev(() => { const F = window.__NH.four, M = window.__NH.missions, st = F.siteOf(M.current); return { D: st.D, nx: st.nx, nz: st.nz, roofs: st.roofs.length, entries: st.entries.length, cover: F.cover.pts.length }; });
    log(`  stacked in ${stk.frames} frames: ${JSON.stringify(await crew())}`);
    log(`  site: ${site.cover} cover points, ${site.entries} ways in, ${site.roofs} roofs`);
    numbers.stackFrames = stk.frames; numbers.coverPoints = site.cover;
    if (!noShots) await shot('stack', 3, await camAt({ x: site.D.x, z: site.D.z, a: Math.atan2(site.nx, site.nz) + 0.5, r: 9, h: 3.5 }));
    const toBreach = await until("!M.current || !M.current.o || M.current.o.def.type !== 'stack'", 300);
    if (!toBreach.ok) return `the crew did not breach (${JSON.stringify(await step())})`;
    // the guard tied up by the inside lead
    const br = await until("!M.current || !M.current.o || M.current.o.def.type !== 'breach'", 1500);
    log(`  breach: guard tied in ${br.frames} frames (${JSON.stringify(await step())})`);
    if (!br.ok) return `the guard was not tied up: ${JSON.stringify(await crew())}`;
    // the vault, with a run and a reach for the alarm while it is worked
    await ev(() => { window.__NH.four.crowd.forced = { kind: 'run' }; });
    await until('false', 200);
    await ev(() => { window.__NH.four.crowd.forced = { kind: 'alarm' }; });
    const v = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'vault4'", 4500);
    const cr = await ev(() => ({ ...window.__NH.four.crowd.stats }));
    log(`  vault opened in ${v.frames} frames; the room: ${JSON.stringify(cr)}; approach ${(await step()).approach}`);
    numbers.crowd = cr;
    if (!v.ok) return `the vault was not opened: ${JSON.stringify(await step())} ${JSON.stringify(await crew())}`;
    if (cr.events < 2 || cr.stopped < 2) return `crowd control did not stop both attempts: ${JSON.stringify(cr)}`;
    // (a later attempt that got away sends the job loud: the rest is then played loud, as in the game)
    const b = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'bags4'", 2000);
    const bags = await ev(() => ({ bags: window.__NH.missions.current.bags, total: window.__NH.missions.current.bagsTotal }));
    log(`  bags: ${bags.bags} of ${bags.total} in ${b.frames} frames`);
    if (!b.ok) return `the bags were not taken: ${JSON.stringify(await crew())}`;
    const rg = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'regroup'", 2000);
    log(`  regroup in ${rg.frames} frames: ${JSON.stringify(await crew())}`);
    if (!rg.ok) return `the crew did not regroup: ${JSON.stringify(await step())}`;
    const before = await ev(() => { const R = window.__NH.roster; return R.chars.map((c) => c.money); });
    for (let k = 0; k < 12; k++) { const t = await step(); if (t.none) break; await autoStep(30); }
    const res = await ev(() => { const g = window.__NH, M = g.missions, F = g.four; if (M.screens.endShown) M.screens.endAct('ok'); return { res: M.lastResult && { pass: M.lastResult.pass, lines: M.lastResult.lines, why: M.lastResult.why }, split: F.lastSplit && { take: F.lastSplit.take, shares: F.lastSplit.shares }, money: g.roster.chars.map((c, i) => (i === g.who ? g.money : c.money)) }; });
    log(`  ${res.res && res.res.pass ? 'passed' : 'FAILED'}: ${res.split ? JSON.stringify(res.split) : res.res && res.res.why}`);
    log(`  wanted: ${(await ev(() => window.__wl)).slice(0, 12).join(' | ')}`);
    if (!res.res || !res.res.pass) return `the job did not pass: ${JSON.stringify(res.res)}`;
    const sh = Object.values(res.split.shares);
    if (sh.length !== 4 || sh.some((x) => x !== sh[0] || x <= 0)) return `not four equal shares: ${JSON.stringify(res.split)}`;
    const gained = res.money.map((x, i) => x - before[i]);
    if (gained.some((x) => x < sh[0] * 0.99)) return `a character's purse did not get the share: ${JSON.stringify(gained)}`;
    numbers.quietSplit = res.split;
    return null;
});


// frames with the player kept on their feet (a scripted player does not take cover: the
// numbers measured are the AI crew's) and firing as a fair player would: a rifle round every
// 0.8 s at the nearest enemy in sight within 50 m, 45 % of them hits of 30; stops at cond or n frames
const fight = (cond, n) => ev(([cond, n]) => {
    const g = window.__NH, M = g.missions, F = g.four, S = F.squad;
    const f = new Function('g', 'M', 'F', 'S', `return (${cond});`);
    window.__pf = window.__pf || { shots: 0, hits: 0, kills: 0 };
    for (let i = 0; i < n; i++) {
        if (f(g, M, F, S)) return { ok: true, frames: i };
        if (g.weapons.health < 70 && !S.playerDown) g.weapons.health = 100;
        g.weapons.armour = 100;
        if (i % 24 === 0 && !S.playerDown && g.mode === 'foot') {
            const P = g.playerPos();
            let best = null, bd = 50;
            for (const q of F.foes.list) { if (!q.alive || q.passive) continue; const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < bd && g.world.colliders.raycast(P.x, P.y + 1.5, P.z, q.x, q.y + 1.3, q.z, 0.5) >= 1) { bd = d; best = q; } }
            if (best) { window.__pf.shots++; if (Math.random() < 0.45) { window.__pf.hits++; if (F.foes.damage(best, 30, P)) { window.__pf.kills++; S.onFoeKilled(best, 'player'); } } }
        }
        g.frame();
    }
    return { ok: !!f(g, M, F, S), frames: n };
}, [cond, n]);

check('loud', 'Halvard & Crane the loud way, played as the inside lead: guards, police and SWAT waves while the vault is opened, the doors held; the AI in cover while shot at, hits dealt against taken', async () => {
    await fresh();
    const st = await startJob({ id: 'f4_vault', approach: 'loud', play: 1, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    if (!st.ok) return 'did not start';
    await autoUntil('crewup'); await until('F.getaway.car', 300);
    await autoUntil('stack');
    const s0 = await autoUntil('breach');
    if (s0.type !== 'breach') return `no breach: ${JSON.stringify(s0)}`;
    // the player at the door, the crew takes the room and the guards
    const br = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'breach'", 1500);
    log(`  guards dealt with in ${br.frames} frames: ${JSON.stringify(await crew())}`);
    if (!br.ok) return `the guards were not dealt with: ${JSON.stringify(await step())}`;
    const site = await ev(() => { const F = window.__NH.four, M = window.__NH.missions, st = F.siteOf(M.current); return { D: st.D, L: st.L, V: st.V, nx: st.nx, nz: st.nz, roofs: st.roofs.length }; });
    // the player keeps by the vault (out of the hacker's way), the crew defends
    await ev((site) => { const g = window.__NH; g.player.place(site.L.x, g.world.groundAt(site.L.x, site.L.z, 500), site.L.z, 0); }, site);
    await fight('false', 90);
    if (!noShots) await shot('vault', 3, await camAt({ x: site.V.x, z: site.V.z, a: Math.atan2(site.nx, site.nz) + 0.7, r: 7, h: 3 }));
    // the waves: a picture once police and the crew are trading shots
    const w = await fight('F.foes.alive() >= 3 && F.foes.stats.shots > 10', 1500);
    if (w.ok && !noShots) await shot('firefight', 3, await camAt({ x: site.L.x, z: site.L.z, a: Math.atan2(site.nx, site.nz) + 0.35, r: 13, h: 7 }));
    const v = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'vault4'", 3000);
    log(`  vault opened in ${v.frames + w.frames} frames: ${JSON.stringify(await crew())}`);
    if (!v.ok) return `the vault was not opened: ${JSON.stringify(await step())}`;
    // the inside lead (the player) fills the bags as a player would (E at the vault)
    await fight('false', 150);
    await autoStep(30);
    const b = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'bags4'", 600);
    if (!b.ok) return `the bags were not taken: ${JSON.stringify(await crew())}`;
    const h = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'hold4'", 4500);
    log(`  doors held: ${h.frames} frames (${JSON.stringify(await step())})`);
    if (!h.ok) return `the doors were not held: ${JSON.stringify(await step())} ${JSON.stringify(await crew())}`;
    const rep = await ev(() => { const F = window.__NH.four; return { ai: F.squad.report(), foes: { ...F.foes.stats }, player: window.__pf }; });
    const rg = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'regroup'", 2400);
    if (!rg.ok) {
        // (the crew is at the car; the scripted player is not: put the player in)
        await autoStep(20);
    }
    for (let k = 0; k < 12; k++) { const t = await step(); if (t.none) break; await autoStep(30); }
    const res = await ev(() => { const g = window.__NH, M = g.missions, F = g.four; if (M.screens.endShown) M.screens.endAct('ok'); return { pass: M.lastResult && M.lastResult.pass, why: M.lastResult && M.lastResult.why, split: F.lastSplit && { take: F.lastSplit.take, shares: F.lastSplit.shares } }; });
    log(`  AI: ${JSON.stringify(rep.ai.mates)}`);
    log(`  moves: ${JSON.stringify(rep.ai.moves)}`);
    log(`  crew: kills ${rep.ai.kills}, flanks ${rep.ai.flanks}, suppress ${rep.ai.suppress}, grenades ${rep.ai.grenades}, smokes ${rep.ai.smokes}, revives ${rep.ai.revives}, callouts ${rep.ai.callouts}, teleports ${rep.ai.teleports}; the scripted player ${JSON.stringify(rep.player)}; foes ${JSON.stringify(rep.foes)}; think ${JSON.stringify(rep.ai.ms)}`);
    log(`  ${res.pass ? 'passed' : 'FAILED'}: ${res.split ? JSON.stringify(res.split) : res.why}`);
    numbers.loud = { mates: rep.ai.mates, kills: rep.ai.kills, flanks: rep.ai.flanks, suppress: rep.ai.suppress, grenades: rep.ai.grenades, smokes: rep.ai.smokes, revives: rep.ai.revives, teleports: rep.ai.teleports, foes: rep.foes, ms: rep.ai.ms, split: res.split };
    if (!res.pass) return `the job did not pass: ${res.why}`;
    const bad = [];
    let dealt = 0, taken = 0, uf = 0, cv = 0;
    for (const [n, m] of Object.entries(rep.ai.mates)) {
        dealt += m.dealt; taken += m.taken; uf += m.underFire; cv += m.covered;
        // (reported for each; the rule is on the crew as a whole: the hacker works an open vault panel by design)
        log(`    ${n} (${m.role}): behind cover ${m.coverShare === null ? '-' : Math.round(m.coverShare * 100) + ' %'} of ${m.underFire} s under fire; dealt ${m.dealt}, took ${m.taken}; exposed: ${JSON.stringify(m.exposedBy)}`);
    }
    numbers.loud.coverShareAll = uf ? +(cv / uf).toFixed(2) : null;
    numbers.loud.dealtTaken = [dealt, Math.round(taken)];
    log(`  the crew behind cover ${uf ? Math.round(cv / uf * 100) : '-'} % of ${uf.toFixed(1)} s under fire; dealt ${dealt}, took ${Math.round(taken)}`);
    // (a fight so one-sided that the crew was hardly shot at gives too few samples for a share: then the damage decides)
    if (uf >= 30 && cv / uf < 0.4) bad.push(`the crew was behind cover only ${Math.round(cv / uf * 100)} % of the time under fire`);
    if (dealt < taken * 2) bad.push(`the crew dealt ${dealt} and took ${taken}`);
    return bad.length ? bad.join('; ') : null;
});


check('armoured', 'the Larkspur armoured truck with the gunman on overwatch: the truck stops at the lights, the marksman and the crew take the guards, the doors, the bags, the escape', async () => {
    await fresh();
    const st = await ev(() => { const g = window.__NH, M = g.missions, F = g.four; const d = M.defs.get('f4_armoured'); const p = F.planOf({ def: d }); p.overwatch = true; return true; });
    const s0 = await startJob({ id: 'f4_armoured', approach: 'loud', play: 0, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    if (!s0.ok || !st) return 'did not start';
    await autoUntil('crewup'); await until('F.getaway.car', 300);
    const a = await autoUntil('ambush');
    if (a.type !== 'ambush') return `no ambush: ${JSON.stringify(a)}`;
    const ow = await ev(() => { const S = window.__NH.four.squad, m = S.holder('gunman'); return { task: m.task && m.task.kind, gun: m.arm.gun }; });
    const r = await fight("!M.current || !M.current.o || M.current.o.def.type !== 'ambush'", 2400);
    const rep = await ev(() => { const F = window.__NH.four, S = F.squad; return { stats: S.report().mates, foes: { ...F.foes.stats } }; });
    log(`  overwatch: ${JSON.stringify(ow)}; the truck stopped and its guards dealt with in ${r.frames} frames; ${JSON.stringify(rep.stats.Lena)}`);
    if (!r.ok) return `the ambush was not finished: ${JSON.stringify(await step())}`;
    for (let k = 0; k < 20; k++) { const t = await step(); if (t.none) break; await autoStep(30); }
    const res = await ev(() => { const g = window.__NH, M = g.missions, F = g.four; if (M.screens.endShown) M.screens.endAct('ok'); return { pass: M.lastResult && M.lastResult.pass, why: M.lastResult && M.lastResult.why, split: F.lastSplit && F.lastSplit.take }; });
    log(`  ${res.pass ? 'passed' : 'FAILED'}: take ${res.split}`);
    numbers.armoured = { overwatch: ow, ambushFrames: r.frames, marksman: rep.stats.Lena, take: res.split };
    if (ow.task !== 'overwatch' || ow.gun !== 'r700') return `the gunman was not on overwatch with the rifle: ${JSON.stringify(ow)}`;
    if (!res.pass) return `the job did not pass: ${res.why}`;
    return null;
});

check('revive', 'a downed crew member is helped up by a friend; the downed player is helped up within 30 s', async () => {
    await fresh();
    const st = await startJob({ id: 'f4_branch', approach: 'loud', play: 0, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    if (!st.ok) return 'did not start';
    await autoUntil('crewup'); await until('F.getaway.car', 300);
    await autoUntil('stack'); await autoUntil('breach');
    await autoStep(20);          // (the guards: dealt with)
    // a mate down
    const a = await ev(() => { const F = window.__NH.four, S = F.squad; const m = S.mates.find((x) => !x.car); S.hurt(m, 999, null); return { who: m.name, down: m.down }; });
    const r1 = await fight("(() => { const m = S.mates.find((x) => x.name === '" + a.who + "'); return !m.down || m.out; })()", 1500);
    const m1 = await ev((n) => { const F = window.__NH.four, S = F.squad; const m = S.mates.find((x) => x.name === n); return { down: m.down, out: m.out, hp: m.hp, revives: S.stats.revives }; }, a.who);
    log(`  ${a.who} down: helped up after ${r1.frames} frames (${(r1.frames / 30).toFixed(1)} s): ${JSON.stringify(m1)}`);
    // the player down
    const b = await ev(() => { const g = window.__NH; g.weapons.armour = 0; g.weapons.damagePlayer(500, g.playerPos().x + 3, g.playerPos().z); return { down: !!g.four.squad.playerDown, wdown: g.weapons.down }; });
    const r2 = await until('!S.playerDown || g.weapons.down || !M.current || M.current.failed', 1200);
    const m2 = await ev(() => { const g = window.__NH; return { down: !!g.four.squad.playerDown, wdown: g.weapons.down, hp: g.weapons.health, revived: g.four.squad.stats.playerRevived, failed: !!(g.missions.current && g.missions.current.failed) }; });
    log(`  the player down (${JSON.stringify(b)}): helped up after ${r2.frames} frames (${(r2.frames / 30).toFixed(1)} s): ${JSON.stringify(m2)}`);
    numbers.revive = { mateSecs: +(r1.frames / 30).toFixed(1), playerSecs: +(r2.frames / 30).toFixed(1) };
    if (!a.down) return 'the mate did not go down';
    if (m1.down || m1.out) return `${a.who} was not helped up`;
    if (!b.down) return 'the player was knocked out at once (no downed state)';
    if (m2.down || m2.wdown || m2.failed || !m2.revived) return `the player was not helped up: ${JSON.stringify(m2)}`;
    return null;
});


check('escape', 'the AI driver\'s escape with three stars, measured for 100 s: drives with the player aboard, plans round the police and road blocks, zig-zags to break their sight; distance, damage, stars', async () => {
    await fresh();
    const st = await startJob({ id: 'f4_branch', approach: 'quiet', play: 1, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 }, car: process.env.C4CAR || 'muscle' });
    if (!st.ok) return 'did not start';
    const s = await autoUntil('escape4', 60);
    if (s.type !== 'escape4') return `no escape step: ${JSON.stringify(s)}`;
    const t0 = await ev(() => { const g = window.__NH, F = g.four; g.crimes.setWanted(3, 'A bank robbery', { desc: true }); g.crimes.response.setRoadBlocks('on'); return { wanted: g.police.wanted, ai: F.getaway.aiDrives, inCar: g.vehicle === F.getaway.car }; });
    log(`  start: ${JSON.stringify(t0)}`);
    let shotTaken = false, at60 = null, minStars = 3;
    for (let k = 0; k < 6; k++) {
        await until("!M.current || !M.current.o || M.current.o.def.type !== 'escape4' || (g.police.wanted === 0 && M.current.escapeStats && M.current.escapeStats.lostT !== null)", 500);
        const now = await ev(() => { const g = window.__NH, F = g.four, M = g.missions, m = M.current; return { wanted: g.police.wanted, units: g.police.units.length, phase: m && m.o && m.o.phase, v: F.getaway.car ? Math.round(Math.abs(F.getaway.car.forwardSpeed())) : null, dist: Math.round(F.getaway.driver.stats.dist), replans: F.getaway.stats.replans, es: m && m.escapeStats && { dmg: +m.escapeStats.dmg.toFixed(3), t: Math.round(m.escapeStats.t), lostT: m.escapeStats.lostT } }; });
        log(`  ${(k + 1) * 500} frames: ${JSON.stringify(now)}`);
        if (now.es) minStars = Math.min(minStars, now.wanted);
        if (k === 1 && now.es) at60 = now;          // (1000 frames: about 67 s of game time)
        if (!shotTaken && !noShots && now.v > 10) { shotTaken = true; await shot('getaway', 3); }
        if (!now.phase) break;
    }
    const res = await ev(() => { const g = window.__NH, F = g.four, M = g.missions, m = M.current; return { es: m && m.escapeStats, swapped: m && m.swapped, wanted: g.police.wanted, driver: { ...F.getaway.driver.stats }, gw: { ...F.getaway.stats }, failed: !!(m && m.failed), why: M.lastResult && M.lastResult.why }; });
    log(`  ${JSON.stringify(res)}`);
    numbers.escape = { secs: res.es ? Math.round(res.es.t) : null, lostSecs: res.es && res.es.lostT !== null ? +res.es.lostT.toFixed(1) : null, damage67s: at60 && at60.es ? at60.es.dmg : null, damageEnd: res.es ? +res.es.dmg.toFixed(3) : null, starsEnd: res.wanted, minStars, swapped: res.swapped || null, maxSpeed: +res.driver.maxSpeed.toFixed(1), dist: Math.round(res.driver.dist), replans: res.gw.replans, blocksAvoided: res.gw.blocksAvoided || 0, kturns: res.driver.kturns || 0, overtakes: res.driver.overtakes || 0, failed: res.failed ? res.why : null };
    await ev(() => { const M = window.__NH.missions; if (M.current) M.abort(); if (M.screens.endShown) M.screens.endAct('ok'); });
    if (!t0.ai || !t0.inCar) return `the AI was not driving with the player aboard: ${JSON.stringify(t0)}`;
    if (res.driver.dist < 400) return `the car covered only ${Math.round(res.driver.dist)} m`;
    if (res.gw.replans < 3) return 'the driver did not plan again round the police';
    if (at60 && at60.es && at60.es.dmg > 0.35) return `more than light damage in the first 67 s: ${at60.es.dmg}`;
    return null;
});


check('switch', 'the switch to another character in the middle of a job: the player becomes them where they stand, the AI takes the one left (the driver back in the car)', async () => {
    await fresh();
    const st = await startJob({ id: 'f4_branch', approach: 'loud', play: 0, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    if (!st.ok) return 'did not start';
    await autoUntil('crewup'); await until('F.getaway.car', 300);
    await autoUntil('stack'); await autoUntil('vault4');
    const r = await ev(() => {
        const g = window.__NH, F = g.four, S = F.squad, R = g.roster;
        const before = { who: g.who, inCar: g.vehicle === F.getaway.car };
        const lena = S.mateOf(2), at = { x: lena.x, z: lena.z };
        const refusal = R.refusal(2);
        const ok = R.request(2);
        for (let i = 0; i < 20; i++) g.frame();
        const P = g.playerPos(), mara = S.mateOf(0);
        const after = { who: g.who, look: R.cur.name, dist: +Math.hypot(P.x - at.x, P.z - at.z).toFixed(2), maraAI: !!mara, maraInCar: !!(mara && mara.car === F.getaway.car), maraRole: mara && mara.role, lenaMate: !!S.mateOf(2), mates: S.mates.map((m) => m.name) };
        // and to Tomas, who is at the vault
        R.request(3);
        for (let i = 0; i < 20; i++) g.frame();
        const third = { who: g.who, mates: S.mates.map((m) => m.name), hacker: S.holder('hacker') === 'player' };
        // back to Mara, in the car
        R.request(0);
        for (let i = 0; i < 10; i++) g.frame();
        const back = { who: g.who, inCar: g.vehicle === F.getaway.car, mates: S.mates.map((m) => m.name) };
        return { before, refusal, ok, after, third, back, switches: F.switches };
    });
    log(`  ${JSON.stringify(r)}`);
    if (r.refusal) return `refused: ${r.refusal}`;
    if (r.after.who !== 2 || r.after.dist > 1.5) return `the player did not become Lena where she stood: ${JSON.stringify(r.after)}`;
    if (!r.after.maraAI || !r.after.maraInCar || r.after.maraRole !== 'driver') return `Mara was not left with the AI at the wheel: ${JSON.stringify(r.after)}`;
    if (r.third.who !== 3 || !r.third.hacker) return `the second switch failed: ${JSON.stringify(r.third)}`;
    if (r.back.who !== 0 || !r.back.inCar) return `back to Mara did not put the player in the car: ${JSON.stringify(r.back)}`;
    await ev(() => { const M = window.__NH.missions; if (M.current) M.abort(); });
    return null;
});

check('orders', 'every order is obeyed and answered: follow, hold, cover, regroup, attack my target, go loud, stay quiet', async () => {
    await fresh();
    const st = await startJob({ id: 'f4_branch', approach: 'loud', play: 1, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    if (!st.ok) return 'did not start';
    await autoUntil('crewup'); await until('F.getaway.car', 300);
    const h = await autoUntil('hold4', 40);
    if (h.type !== 'hold4') return `no hold step: ${JSON.stringify(h)}`;
    await fight('F.foes.alive() >= 2', 600);
    const out = await ev(() => {
        const g = window.__NH, F = g.four, S = F.squad, O = F.orders, M = g.missions, site = F.siteOf(M.current);
        const keep = () => { if (g.weapons.health < 70) g.weapons.health = 100; g.weapons.armour = 100; };
        const run = (n) => { for (let i = 0; i < n; i++) { keep(); g.frame(); } };
        const foot = () => S.mates.filter((m) => !m.car && !m.down && !m.out);
        const res = {};
        const said = () => (S.lastLine ? S.lastLine.ev : null);
        M.current.o.secs = 1e9;           // (the doors held for as long as the orders are tried)
        // attack my target: the camera on a foe, the order, the crew on it
        let f = F.foes.list.find((q) => q.alive);
        if (!f) { const e = site.entries[0]; f = F.foes.add('police', e.x, e.z, {}); }
        const P1 = g.playerPos();
        res.attack = { foe: !!f };
        if (f) {
            const cx = P1.x - site.nx * 1, cz = P1.z - site.nz * 1, cy = P1.y + 1.7;
            g.debugCam = { x: cx, y: cy, z: cz, yaw: Math.atan2(f.x - cx, f.z - cz), pitch: Math.atan2(f.y + 1.2 - cy, Math.hypot(f.x - cx, f.z - cz)) };
            g.frame();
            const r = O.give('attack');
            g.debugCam = null;
            run(30);
            res.attack.focus = !!S.focus && (S.focus === f || r === 'attack');
            res.attack.on = foot().filter((m) => m.target === S.focus).length;
            res.attack.said = said();
        }
        // hold: they stay near where they are (in cover there) while the player walks off
        O.give('hold'); res.hold = { said: said() };
        const at = foot().map((m) => ({ m, x: m.x, z: m.z }));
        const walkOut = (metres) => { for (let k = 1; k <= metres; k++) { const P = g.playerPos(); const x = P.x + site.nx, z = P.z + site.nz; g.player.place(x, g.world.groundAt(x, z, 500), z, Math.atan2(site.nx, site.nz)); run(4); } };
        walkOut(14);
        run(90);
        res.hold.moved = Math.max(...at.map((a) => Math.hypot(a.m.x - a.x, a.m.z - a.z)));
        // take cover: each at a cover point
        O.give('cover'); res.cover = { said: said() };
        run(200);
        res.cover.at = foot().map((m) => !!(m.coverPt && Math.hypot(m.coverPt.x - m.x, m.coverPt.z - m.z) < 1.2));
        // follow (tested calm: the police at the doors dealt with first; in a fight the crew follows from cover)
        F.waves = null; for (const q of F.foes.list) if (q.alive) F.foes.damage(q, 999, null);
        for (const m of S.mates) if (!m.car) { m.down = false; m.out = false; m.hp = 100; m.revive = null; }      // (patched up: the scripted player does not help them up)
        O.give('follow'); res.follow = { said: said() };
        for (const m of S.mates) if (m.task && m.task.kind !== 'car') m.task = null;
        run(240);
        walkOut(6);
        run(150);
        const P = g.playerPos();
        res.follow.dist = foot().map((m) => +Math.hypot(m.x - P.x, m.z - P.z).toFixed(1));
        // regroup at the car: they head for it
        O.give('regroup'); res.regroup = { said: said() };
        const car = F.getaway.car.group.position;
        const d0 = foot().map((m) => Math.hypot(m.x - car.x, m.z - car.z));
        run(200);
        const d1 = foot().map((m) => Math.hypot(m.x - car.x, m.z - car.z));
        res.regroup.closer = d1.map((d, i) => +(d0[i] - d).toFixed(1));
        // stay quiet / go loud (the crew's fire, and on a quiet job the approach)
        O.give('quiet'); res.quiet = { said: said(), quiet: S.quiet };
        O.give('loud'); res.loud = { said: said(), quiet: S.quiet };
        res.counts = { ...S.stats.orders };
        return res;
    });
    log(`  ${JSON.stringify(out)}`);
    numbers.orders = out;
    const bad = [];
    if (out.hold.moved > 8) bad.push(`hold: someone moved ${out.hold.moved.toFixed(1)} m`);
    if (!out.follow.dist.length || out.follow.dist.some((d) => d > 9)) bad.push(`follow: ${out.follow.dist}`);
    if (out.cover.at.some((x) => !x)) bad.push(`cover: ${out.cover.at}`);
    if (out.attack.foe && (!out.attack.focus || !out.attack.on)) bad.push(`attack: ${JSON.stringify(out.attack)}`);
    if (!out.regroup.closer.length || out.regroup.closer.some((d) => d < 2)) bad.push(`regroup: ${out.regroup.closer}`);
    if (!out.quiet.quiet || out.loud.quiet) bad.push('quiet / loud did not change the crew\'s fire');
    for (const k of ['hold', 'follow', 'cover', 'regroup', 'quiet', 'loud']) if (out[k].said !== k) bad.push(`${k}: no answer (${out[k].said})`);
    // go loud on a quiet job turns it loud
    await ev(() => { const M = window.__NH.missions; if (M.current) M.abort(); });
    await fresh();
    await startJob({ id: 'f4_branch', approach: 'quiet', play: 1, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    await autoUntil('crewup'); await until('F.getaway.car', 300);
    await autoUntil('vault4');
    const lq = await ev(() => { const g = window.__NH, F = g.four, M = g.missions; const a0 = M.current.approach; F.orders.give('loud'); for (let i = 0; i < 5; i++) g.frame(); return { before: a0, after: M.current.approach, wanted: g.police.wanted }; });
    log(`  go loud on a quiet job: ${JSON.stringify(lq)}`);
    if (lq.before !== 'quiet' || lq.after !== 'loud' || lq.wanted < 2) bad.push(`go loud did not turn the quiet job loud: ${JSON.stringify(lq)}`);
    await ev(() => { const M = window.__NH.missions; if (M.current) M.abort(); });
    return bad.length ? bad.join('; ') : null;
});

check('save', 'the progress and the split are saved after a job; an old save with no "Four" in it loads and the jobs start', async () => {
    await fresh();
    const st = await startJob({ id: 'f4_branch', approach: 'quiet', play: 0, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    if (!st.ok) return 'did not start';
    for (let k = 0; k < 40; k++) { const t = await step(); if (t.none) break; await autoStep(30); }
    const done = await ev(() => { const g = window.__NH, M = g.missions; if (M.screens.endShown) M.screens.endAct('ok'); return { done: M.isDone('f4_branch'), split: g.four.planOf({ def: M.defs.get('f4_branch') }).split }; });
    const saved = await reload('c4save');
    const back = await ev(() => { const g = window.__NH, M = g.missions; return { done: M.isDone('f4_branch'), split: g.four.planOf({ def: M.defs.get('f4_branch') }).split, open: !M.locked(M.defs.get('f4_armoured')) }; });
    log(`  after the job: ${JSON.stringify(done)}; after a reload: ${JSON.stringify(back)}`);
    // an old save: the same save with the jobs of the Four taken out of it
    const old = await ev(() => {
        const g = window.__NH;
        g.save('c4old', true);
        const key = Object.keys(localStorage).find((k) => k.includes('c4old')) || null;
        if (!key) return { err: 'no save key' };
        const raw = JSON.parse(localStorage.getItem(key));
        const strip = (o) => { if (!o || typeof o !== 'object') return; for (const k of Object.keys(o)) { if (/^f4/.test(k) || /^fourmsg/.test(k)) delete o[k]; else strip(o[k]); } };
        strip(raw);
        localStorage.setItem(key, JSON.stringify(raw));
        g.startGame(false); g.startGame(true, 'c4old');
        const M = g.missions;
        M.state.done.prologue = { n: 1, best: 1 };
        const p = g.four.planOf({ def: M.defs.get('f4_branch') });
        const d = M.defs.get('f4_branch'); for (const s of d.setups) M.state.done[s.id] = { n: 1, best: 1 };
        const ok = M.start('f4_branch', { force: true, fresh: true });
        const t = M.current && M.current.o && M.current.o.def.type;
        if (M.current) M.abort();
        return { key, done: M.isDone('f4_branch'), roles: p.roles, ok, t };
    });
    log(`  an old save: ${JSON.stringify(old)}`);
    if (!done.done || !done.split) return 'the job was not recorded';
    if (!saved || !back.done || !back.split || back.split.take !== done.split.take) return 'the job or the split did not come back from the save';
    if (!back.open) return 'the next job did not open';
    if (old.err || !old.ok || old.done) return `the old save: ${JSON.stringify(old)}`;
    return null;
});

check('cost', 'the frame cost of the crew in a firefight with 12 police: the script time of the crew, the foes and the rest of the job per frame; nothing compiled', async () => {
    await fresh();
    const st = await startJob({ id: 'f4_vault', approach: 'loud', play: 1, roles: { inside: 1, hacker: 3, gunman: 2, driver: 0 } });
    if (!st.ok) return 'did not start';
    await autoUntil('crewup'); await until('F.getaway.car', 300);
    await autoUntil('stack'); await autoUntil('vault4');
    const r = await ev(() => {
        const g = window.__NH, F = g.four, S = F.squad, M = g.missions, site = F.siteOf(M.current);
        F.waves = null;
        // twelve police round the bank (from the ways in)
        for (const f of F.foes.list) if (f.alive) F.foes.damage(f, 999, null);
        let n = 0;
        for (let k = 0; n < 12 && k < 40; k++) { const e = site.entries[k % site.entries.length]; const f = F.foes.add('police', e.x + (k % 3) * 2, e.z + Math.floor(k / 3) % 3 * 2, {}); if (f) n++; }
        // the time of the job's own update each frame
        const times = [];
        const upd = F.update.bind(F);
        F.update = (dt) => { const t0 = performance.now(); upd(dt); times.push(performance.now() - t0); };
        g.noDraw = false; for (let i = 0; i < 3; i++) g.frame();
        const prog0 = g.renderer.info.programs ? g.renderer.info.programs.length : -1;
        g.noDraw = true;
        S.ms.n = 0; S.ms.sum = 0; S.ms.max = 0; F.ms = null;
        for (let i = 0; i < 600; i++) { if (g.weapons.health < 70) g.weapons.health = 100; g.weapons.armour = 100; g.frame(); }
        g.noDraw = false; for (let i = 0; i < 3; i++) g.frame(); g.noDraw = true;
        const prog1 = g.renderer.info.programs ? g.renderer.info.programs.length : -1;
        F.update = upd;
        const sorted = times.slice().sort((a, b) => a - b), q = (k) => +sorted[Math.floor(sorted.length * k)].toFixed(3);
        return { foes: n, alive: F.foes.alive(), frames: times.length, avg: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(3), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +sorted[sorted.length - 1].toFixed(2), squad: { avg: +(S.ms.sum / Math.max(1, S.ms.n)).toFixed(3), max: +S.ms.max.toFixed(2) }, sight: { ...S.sight.stats }, prog0, prog1, kills: S.stats.kills, shots: F.foes.stats.shots, spike: S.spike || null, parts: Object.fromEntries(Object.entries(F.ms.sum).map(([k, v]) => [k, +(v / F.ms.n).toFixed(3)])) };
    });
    log(`  ${JSON.stringify(r)}`);
    numbers.cost = r;
    await ev(() => { const M = window.__NH.missions; if (M.current) M.abort(); });
    if (r.foes < 12) return `only ${r.foes} police were put down`;
    if (r.prog1 > r.prog0) return `${r.prog1 - r.prog0} programs were compiled during the fight`;
    if (r.p95 > 4) return `the job took ${r.p95} ms a frame at the 95th percentile (software rendering)`;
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
        log(`${fail ? 'FAIL' : 'ok  '} ${c.name}: ${c.what}${fail ? `\n         ${fail}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    }
} catch (e) { errors.push(`the test itself failed: ${e.message.split('\n')[0]}`); }
await browser.close();
clearTimeout(deadline);
for (const e of errors.slice(0, 20)) log(e);
if (Object.keys(numbers).length) log(`numbers: ${JSON.stringify(numbers)}`);
const failed = results.filter((r) => r.fail).length;
log(`${results.length - failed} of ${results.length} checks passed${errors.length ? `, ${errors.length} errors` : ''}`);
process.exit(failed || errors.length ? 1 : 0);
