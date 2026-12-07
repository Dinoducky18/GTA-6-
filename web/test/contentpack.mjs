// The Content pack (round 24), through the game's own Settings "Packs" area: Choose file -> every file checked -> stored
// -> Restart now -> the realistic people in use and the five other cities offered -> a flight to each city with the
// game's own travel (the page loads again in it, from the pack's map data) -> people switched off -> a damaged pack refused
// and nothing changes -> Remove -> restart -> Miami only again, also when the last city was another one.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-Light.html node web/test/contentpack.mjs [pack] [--cities newyork,houston]
//
// pack: default web/dist/SBS-Content-Pack.sbscontent (node web/build.mjs --content-pack). Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-Light.html'));
const pack = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(here, '..', 'dist', 'SBS-Content-Pack.sbscontent'));
for (const f of [html, pack]) if (!fs.existsSync(f)) { console.error(`${f} is missing`); process.exit(2); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'contentpack-'));
const bad = path.join(tmp, 'SBS-Content-Pack-damaged.sbscontent');
{ const b = fs.readFileSync(pack); b[Math.floor(b.length / 2)] ^= 0x33; fs.writeFileSync(bad, b); }

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
const page = await context.newPage();
page.setDefaultNavigationTimeout(600000);
const errors = [], problems = [];
page.on('pageerror', (e) => errors.push(e.message));
const ok = (cond, what) => { console.log(`[contentpack] ${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) problems.push(what); };
const title = () => page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 250 });
const fatal = () => page.evaluate(() => (document.getElementById('fatal').classList.contains('hidden') ? '' : document.getElementById('fatal').innerText.slice(0, 300)));
const status = () => page.evaluate(() => { const g = (id) => (document.getElementById(id) || {}).textContent || ''; return `${g('contentpack-status')} ${g('packs-note')}`; });
const state = () => page.evaluate(() => { const C = window.__NH_CONTENTPACK, g = window.__NH; return { on: C.on, stored: C.stored, problem: C.problem, cities: C.cities, city: C.city, people: C.people, peopleOn: C.peopleOn, read: !!window.__NH_PACK_PEOPLE_READ, ms: C.startMs, here: g.cities.here.id, travel: g.cities.on, list: (window.__NH_CITIES || []).slice() }; });
async function choose(file) {
    await page.evaluate(() => { const b = document.querySelector('#title button[data-act="settings"]'); if (b) b.click(); });
    const n0 = await page.evaluate(() => window.__NH_LOOKPACK.attempts || 0);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 30000 }), page.evaluate(() => document.getElementById('lookpack-choose').click())]);
    await chooser.setFiles(file);
    await page.waitForFunction((n) => (window.__NH_LOOKPACK.attempts || 0) > n, n0, { timeout: 300000, polling: 200 });
    return status();
}
async function reloadVia(fn, a) {
    const nav = page.waitForNavigation({ timeout: 600000 });
    const r = await page.evaluate(fn, a);
    if (r === false) throw new Error(`the game refused: ${fn.toString().slice(0, 80)} ${a || ''}`);
    await nav;
    await title();
}
const restart = () => reloadVia(() => document.getElementById('lookpack-restart').click());

try {
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await title();
    const before = await state();
    ok(!await fatal() && !before.on && !before.travel && before.here === 'miami', `starts in Miami without the pack, no travel offered (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    let st = await choose(bad);
    ok(/Refused, nothing changed: .*damaged or altered/.test(st) && /Content pack: not installed/.test(st), `a damaged Content pack is refused ("${st.slice(0, 160)}")`);
    const t1 = Date.now();
    st = await choose(pack);
    ok(/Content pack: installed: 5 cities and the people/.test(st) && /next start/.test(st), `the pack is checked and installed in ${((Date.now() - t1) / 1000).toFixed(1)} s ("${st.slice(0, 140)}")`);
    const t2 = Date.now();
    await restart();
    const on = await state();
    console.log(`[contentpack] with the pack: ${JSON.stringify(on)}`);
    ok(!await fatal() && on.on && !on.problem, `restarts with the pack, read and verified at the start in ${on.ms} ms (${((Date.now() - t2) / 1000).toFixed(0)} s to the title screen)`);
    const mini = await page.evaluate(() => window.__NH_EDITION === 'mini');
    // (people: Automatic is on in Light and off in Mini)
    ok(mini ? !on.peopleOn && !on.read : on.peopleOn && on.read, mini ? 'Mini: the people stay off by default (Automatic)' : 'Light: the realistic people are read from the pack');
    ok(on.travel && on.cities.length === 5, `travel is offered: ${on.cities.join(', ')}`);
    // each city with the game's own flight (from the title screen, so the page opens there on its title screen)
    const want = (arg('cities', '') || on.cities.join(',')).split(',').filter(Boolean);
    for (const id of want) {
        const t3 = Date.now();
        await reloadVia((c) => window.__NH.cities.fly(c, { quiet: true, title: true }), id);
        const s = await state();
        const f = await fatal();
        ok(!f && s.here === id && s.city === id, `flew to ${id}: the page plays ${s.here} from the pack's map data (${((Date.now() - t3) / 1000).toFixed(0)} s)${f ? ` FATAL ${f}` : ''}`);
        if (s.here === id) {
            await page.evaluate(() => document.getElementById('btn-play').click());
            const ok2 = await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 }).then(() => true).catch(() => false);
            await page.waitForTimeout(4000);       // (as city_boot.mjs: the player settles first)
            // (within 3 m of what is under the player, a bridge or a raised freeway included (groundAt with a reference height);
            // in a car, also when the car rests on something)
            const p = await page.evaluate(() => { const g = window.__NH, pl = g.playerPos ? g.playerPos() : g.player.pos, v = g.mode === 'drive' && g.vehicle; return { y: +pl.y.toFixed(1), ground: +g.world.groundAt(pl.x, pl.z, pl.y + 1).toFixed(1), mode: g.mode, resting: v ? (v.groundedCount || 0) > 0 && Math.abs(v.vel ? v.vel.y : 0) < 1 : null, roads: g.world.plan.edges.length }; });
            const stands = p.mode === 'drive' ? p.resting === true || Math.abs(p.y - p.ground) < 3 : Math.abs(p.y - p.ground) < 3;
            ok(ok2 && stands && p.roads > 100, `${id}: a game starts (${p.mode}${p.mode === 'drive' ? `, car resting ${p.resting}` : ''}), the player at ${p.y} m, ground ${p.ground} m, ${p.roads} roads`);
            await page.evaluate(() => { const g = window.__NH; if (g.state === 'playing') g.toTitle(true); });
        }
    }
    // back to Miami, then the people switched off
    await reloadVia(() => window.__NH.cities.fly('miami', { quiet: true, title: true }));
    ok((await state()).here === 'miami', 'flew back to Miami');
    const setPeople = async (v) => { await page.evaluate((x) => { const g = window.__NH; g.settings.packPeople = x; localStorage.setItem('sbs.settings.v1', JSON.stringify(g.settings)); }, v); await reloadVia(() => window.location.reload()); return state(); };
    const off = await setPeople('off');
    ok(off.on && !off.peopleOn && !off.read, 'with "Realistic people" Off the pack\'s people are not read');
    const onP = await setPeople('on');
    ok(onP.on && onP.peopleOn && onP.read, 'with "Realistic people" On the pack\'s people are read');
    await setPeople('auto');
    // a damaged pack over the good one changes nothing
    st = await choose(bad);
    ok(/Refused, nothing changed/.test(st) && /Content pack: installed: 5 cities/.test(st), 'a damaged pack offered over a good one is refused and the good one stays');
    // last city New York, then Remove: the next start is Miami, Miami only
    await page.evaluate(() => localStorage.setItem('sbs.city', 'newyork'));
    await page.evaluate(() => document.getElementById('contentpack-remove').click());
    await page.waitForFunction(() => /Content pack: not installed/.test(document.getElementById('contentpack-status').textContent), null, { timeout: 60000 });
    await restart();
    const gone = await state();
    ok(!await fatal() && !gone.on && !gone.stored && gone.here === 'miami' && !gone.travel, `after Remove and a restart: Miami, no travel (${JSON.stringify({ here: gone.here, travel: gone.travel, list: gone.list })})`);
    const url = pathToFileURL(html).href + '?city=houston';
    await page.goto(url);
    await title();
    ok((await state()).here === 'miami', 'asked for Houston in the address without the pack: Miami');
} catch (e) { ok(false, `the test itself: ${String(e.message).split('\n')[0]}`); }
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (errors.length) ok(false, `page errors: ${errors.slice(0, 3).join(' | ')}`);
console.log(problems.length ? `[contentpack] FAILED (${problems.length})` : '[contentpack] passed');
process.exit(problems.length ? 1 : 0);
