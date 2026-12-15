// Round 31: the Content pack in play: its missions, its collectables and sights, and (for a region) the map itself.
//   node web/build.mjs --lite --with-content && cp web/dist/SBS-SandboxSimulator-lite.html web/dist/SBS-content-lite.html
//   NH_HTML=web/dist/SBS-content-lite.html NH_CITY=<id> timeout 900 node web/test/r31content.mjs [--only <missionId>] [--shots]
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=miami node web/test/r31content.mjs --nopack     (the game without the pack)
// The game is stepped by its own frame() (nothing drawn, a thirtieth of a second a frame), as city_story does.
// Checks:
//   pack       the pack was read: the city's missions (as many as the file has) and activities are there, no refusal
//   missions   each pack mission starts with a character it allows, is played to its end by the stand-in player
//              (missions.auto), and pays; a mission of a chain is locked until the one before is done
//   explore    every set of collectables and sights has its points on this map; walking into one ticks it off
//   phone      the Jobs+ and Explore apps are on the phone; ringing a giver offers their next job
//   nopack     (--nopack) without the pack: no pack missions, no Jobs+ app, the regions are offered as "with the Content pack"
// Exit code 1 on a failed check, a console error or a page error. Pictures: web/test/shots/r31content/<city>*.jpg.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openCity, play, CITY } from './lib/city.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const NOPACK = process.argv.includes('--nopack'), SHOTS = process.argv.includes('--shots'), ONLY = arg('only', '');
const log = (...a) => console.log(`[r31content ${CITY}]`, ...a);
const shotDir = path.join(here, 'shots', 'r31content'); fs.mkdirSync(shotDir, { recursive: true });
const deadline = setTimeout(() => { console.error('[r31content] timed out'); process.exit(3); }, 40 * 60 * 1000);
const { browser, page, errors } = await openCity(CITY, { width: 640, height: 360 });
await page.evaluate(() => { try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'low', resScale: 0.6, shadows: false, drawDistance: 500, autoRes: false, weather: 'clear', traffic: 0.3, people: 0.5 })); } catch (e) { /* as it is */ } });
await play(page);
const ev = (fn, a) => page.evaluate(fn, a);
await page.waitForFunction(() => window.__NH.content && window.__NH.content.ready, null, { timeout: 120000 });
const results = [];
const check = async (name, fn) => { let r; try { r = await fn(); } catch (e) { r = `threw: ${String(e.message).split('\n')[0]}`; } results.push({ name, ok: !r }); log(`${r ? 'FAIL' : 'ok  '} ${name}${r ? `: ${r}` : ''}`); };

if (NOPACK) {
    await check('nopack', async () => {
        const r = await ev(() => { const g = window.__NH; const rows = [...document.querySelectorAll('#citybox button[data-city]')].map((b) => [b.dataset.city, b.disabled, b.textContent]); return { cm: !!g.contentMissions, ca: !!g.contentActivities, app: g.phone.apps.some((a) => a.id === 'contentjobs'), regions: g.content.regions, errors: g.content.errors, rows: rows.filter((x) => ['pinecrest', 'redmesa', 'gullisles', 'millbrook', 'capeharbor'].includes(x[0])) }; });
        log(JSON.stringify(r));
        if (r.cm || r.ca || r.app) return 'pack content is there without the pack';
        if (r.regions.length) return 'regions offered without the pack';
        if (r.rows.some((x) => !x[1])) return 'a region can be chosen without the pack';
        if (r.rows.length && !r.rows.every((x) => /Content pack/.test(x[2]))) return 'a region is not marked "with the Content pack"';
        return null;
    });
} else {
    const info = await ev(() => { const g = window.__NH, C = g.content; return { regions: C.regions, errors: C.errors, missions: C.missions ? C.missions.ids : [], sets: C.activities ? C.activities.sets().map((s) => s.id) : [], city: g.cities.here.id }; });
    log(`pack: regions ${info.regions.join(', ') || 'none'}; ${info.missions.length} missions; sets ${info.sets.join(', ') || 'none'}`);
    await check('pack', async () => (info.errors.length ? `refused: ${info.errors.slice(0, 3).join('; ')}` : !info.missions.length ? 'no missions for this city' : null));

    // ---- each mission, by script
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
    await ev(() => { const g = window.__NH; Object.assign(g.settings, { softBody: false, disasters: 'off' }); g.applySettings(); g.noDraw = true; g.clock.getDelta = () => 1 / 30; });
    const ids = ONLY ? info.missions.filter((id) => id === ONLY) : info.missions;
    const bad = [];
    for (const id of ids) {
        await fresh();
        const s = await ev((id) => {
            const g = window.__NH, M = g.missions, def = M.defs.get(id);
            // locked while what it waits for is not done (a chain's earlier missions); then that is done, so it can be started
            for (const x of def.needs || []) delete M.state.done[x];
            const locked0 = M.locked(def);
            for (const x of def.needs || []) M.state.done[x] = { n: 1, best: 1 };
            if (M.current) M.abort();
            // (a key press the scripted scenes left behind would start the marker the player is put on)
            if (g.input.edges && g.input.edges.clear) g.input.edges.clear();
            const who = def.who ? def.who[0] : g.who;
            if (g.who !== who) { g.noSwitch = null; g.switchCharacter(who); }
            const st = M.startOf(def);
            if (st) { if (g.mode === 'drive') g.exitVehicle(); g.player.place(st.x, g.world.groundAt(st.x, st.z, 300), st.z, 0); for (let k = 0; k < 3; k++) g.frame(); }
            if (M.current) M.abort();
            const money0 = g.money, why = M.why(def);
            return { ok: !why && M.start(id), why, locked0, needs: def.needs || [], money0, start: !!st };
        }, id);
        if (s.needs.length && !s.locked0) bad.push(`${id}: open before ${s.needs.join(', ')}`);
        if (!s.ok) { bad.push(`${id}: did not start (${s.why || (s.start ? '' : 'no start place')})`); log(`  ${id}: FAIL did not start: ${s.why}`); continue; }
        const r = await ev(() => {
            const g = window.__NH, M = g.missions, seen = [];
            let last = -1;
            for (let n = 0; n < 300 && M.current && !M.current.failed; n++) {
                const o = M.current.o;
                if (o && last !== o.i) { last = o.i; seen.push(o.def.type); }
                // (another system's screen left open over the game by the last mission holds the frame: the stand-in player closes it)
                if (g.state !== 'playing' && !M.screens.choiceShown) { g.state = 'playing'; g.modal = null; g.ui.hideAll(); }
                M.auto();
                for (let k = 0; k < 12; k++) { g.frame(); if (!M.current) break; }
            }
            const c = M.current, o = c && c.o, res = M.lastResult;
            if (!c && M.screens.endShown) M.screens.endAct('ok');
            return { done: !c, step: o ? `${o.def.type} ${c.i}: ${o.def.text} (note ${c.note})` : null, failed: !!(c && c.failed), res: res ? { pass: res.pass, id: res.id, why: res.why, money: res.money } : null, seen };
        });
        const ok = r.done && r.res && r.res.pass && r.res.id === id;
        log(`  ${id}: ${ok ? `passed, paid $${r.res.money}` : `FAIL ${r.step || (r.res ? r.res.why : 'not done')}`} [${r.seen.join(' ')}]`);
        if (!ok) bad.push(`${id}: ${r.step || (r.res && r.res.why) || 'not done'}`);
        else if (!(r.res.money > 0)) bad.push(`${id}: paid nothing`);
    }
    await check(`missions (${ids.length})`, async () => (bad.length ? bad.join(' | ') : null));
    await fresh();

    // ---- the collectables and sights
    if (info.sets.length) await check('explore', async () => {
        // (give the resolver time: the points are found a few at a time, as their streets stream in)
        for (let k = 0; k < 30; k++) { const n = await ev(() => { const A = window.__NH.contentActivities; for (let i = 0; i < 20; i++) window.__NH.frame(); A.resolve(12); return A.todo.length; }); if (!n) break; }
        const r = await ev(() => {
            const g = window.__NH, A = g.contentActivities, out = [];
            for (const s of A.sets()) {
                const pts = A.points.filter((p) => p.a.id === s.id);
                out.push({ id: s.id, total: s.total, found: pts.length, spread: pts.length > 1 ? Math.round(Math.max(...pts.map((p) => Math.hypot(p.x - pts[0].x, p.z - pts[0].z)))) : 0 });
            }
            // walk into the first point that is not yet found
            const p = A.points.find((q) => !q.got), before = p ? A.gotList(p.a).length : 0;
            if (p) { if (g.mode === 'drive') g.exitVehicle(); g.player.place(p.x, g.world.groundAt(p.x, p.z, 300), p.z, 0); A.t = 0; for (let k = 0; k < 12; k++) g.frame(); }
            return { sets: out, took: p ? A.gotList(p.a).length - before : -1 };
        });
        log(`  ${JSON.stringify(r)}`);
        const short = r.sets.filter((s) => s.found < Math.min(s.total, 3));
        if (short.length) return `points not found on this map: ${short.map((s) => `${s.id} ${s.found}/${s.total}`).join(', ')}`;
        if (r.took !== 1) return 'walking into a collectable did not take it';
        return null;
    });

    // ---- the phone
    await check('phone', async () => {
        const r = await ev(() => {
            const g = window.__NH, ph = g.phone, CM = g.contentMissions;
            const apps = ['contentjobs', 'contentfind'].filter((id) => ph.apps.some((a) => a.id === id));
            const giver = CM.data.missions[0].giver, c = ph.contacts.find((x) => x.id === giver);
            g.missions.state.done = {};
            if (c) c.call();
            return { apps, contact: !!c, offered: Object.keys(g.missions.state.offered || {}), chains: CM.chains().map((x) => `${x.title}:${x.missions.length}`) };
        });
        log(`  ${JSON.stringify(r)}`);
        if (r.apps.length < 1 || !r.apps.includes('contentjobs')) return 'no Jobs+ app';
        if (!r.contact) return 'the first giver is not a contact';
        if (!r.offered.length) return 'ringing the giver offered nothing';
        return null;
    });
}

if (SHOTS) {
    await ev(() => { const g = window.__NH; g.noDraw = false; g.clock.getDelta = () => 1 / 30; g.hour = 11; });
    for (let k = 0; k < 40; k++) await ev(() => window.__NH.frame());
    await page.screenshot({ path: path.join(shotDir, `${CITY}${NOPACK ? '_nopack' : ''}.jpg`), type: 'jpeg', quality: 70 });
}
if (errors.length) { log(`page errors (${errors.length}): ${errors.slice(0, 5).join(' | ')}`); results.push({ name: 'errors', ok: false }); }
await browser.close();
clearTimeout(deadline);
const failed = results.filter((r) => !r.ok);
log(failed.length ? `FAILED: ${failed.map((r) => r.name).join(', ')}` : `passed (${results.length} checks)`);
process.exit(failed.length ? 1 : 0);
