// SBS r14 ACHIEVEMENTS: statistics count up, an achievement unlocks with a notification,
// the screens show them, everything survives a save and a reload, and a save from before
// this piece (no "achieve" key) still loads.
//
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/achievements.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { usd } from '../src/game/prices.js';          // (round 31: the amounts below in 2026 dollars)

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs first`); process.exit(2); }

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const problems = [];
const check = (ok, why) => { if (!ok) { problems.push(why); console.log(`  FAIL ${why}`); } return ok; };
const log = (t) => console.log(`[achievements] ${t}`);
const title = (page) => page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 400000 });
const playing = (page) => page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 180000 });

try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 640 } });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(pathToFileURL(html).href);
    await title(page);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await playing(page);
    const start = await ev(() => { const g = window.__NH, A = g.achieve; return { has: !!A, n: A ? A.rows().length : 0, stats: A ? A.stats().length : 0, mode: g.mode, button: !!document.querySelector('#pausemenu [data-act="achieve"]') }; });
    log(`start ${JSON.stringify(start)}`);
    // (sbs-hd-activities added fourteen: 46)
    check(start.has && start.n >= 28 && start.n <= 60, `game.achieve missing or wrong count (${start.n})`);
    check(start.stats >= 15, `too few statistics (${start.stats})`);
    check(start.button, 'no Achievements button in the pause menu');

    // ---- driving: hold W (the game starts in the player's car)
    await page.mouse.click(550, 320).catch(() => {});
    const d0 = await ev(() => window.__NH.achieve.s.drive);
    await page.keyboard.down('KeyW');
    await page.waitForFunction((d) => window.__NH.achieve.s.drive > d + 5, d0, { timeout: 240000 }).catch(() => {});
    await page.keyboard.up('KeyW');
    const drv = await ev(() => { const g = window.__NH; return { drive: g.achieve.s.drive, top: g.achieve.s.top, mode: g.mode }; });
    log(`driving ${JSON.stringify(drv)}`);
    check(drv.drive > d0 + 5, `distance driven did not count up (${d0} -> ${drv.drive})`);
    check(drv.top > 0, 'top speed stayed 0');

    // ---- walking: out of the car (F), hold W
    await page.waitForFunction(() => { const v = window.__NH.vehicle; return !v || v.speed < 1; }, null, { timeout: 120000 }).catch(() => {});
    await ev(() => { const v = window.__NH.vehicle; if (v && v.vel) v.vel.set(0, 0, 0); });
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => window.__NH.mode === 'foot', null, { timeout: 60000 }).catch(() => {});
    const w0 = await ev(() => window.__NH.achieve.s.walk);
    await page.keyboard.down('KeyW');
    await page.waitForFunction((w) => window.__NH.achieve.s.walk > w + 2, w0, { timeout: 240000 }).catch(() => {});
    await page.keyboard.up('KeyW');
    const wlk = await ev(() => ({ walk: window.__NH.achieve.s.walk, mode: window.__NH.mode }));
    log(`walking ${JSON.stringify(wlk)}`);
    check(wlk.mode === 'foot', 'F did not get the player out of the car');
    check(wlk.walk > w0 + 2, `distance walked did not count up (${w0} -> ${wlk.walk})`);

    // ---- an achievement unlocks with a notification: earn twice the "Pocket Money" goal
    await ev((n) => { window.__NH.money += n; }, usd('reward', 20000));
    await page.waitForFunction(() => window.__NH.achieve.unlocked('earn10k'), null, { timeout: 60000 }).catch(() => {});
    const un = await ev(() => ({ ok: window.__NH.achieve.unlocked('earn10k'), earned: window.__NH.achieve.s.earned, toast: [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | ') }));
    log(`unlock ${JSON.stringify(un)}`);
    check(un.ok, `earning $${usd('reward', 20000).toLocaleString('en-US')} did not unlock "Pocket Money"`);
    check(/Achievement unlocked: Pocket Money/.test(un.toast), `no notification for the unlock (${un.toast})`);

    // ---- the pause menu's screen
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
    await page.click('#pausemenu button[data-act="achieve"]', { force: true, timeout: 60000 });
    const scr = await ev(() => { const el = document.getElementById('achieve'); return { shown: el && !el.classList.contains('hidden'), cards: document.querySelectorAll('#achbody .ach').length, done: !!document.querySelector('#achbody .ach.done[data-ach="earn10k"]'), locked: document.querySelectorAll('#achbody .ach.locked small').length, lockedText: (document.querySelector('#achbody .ach.locked small') || {}).textContent || '', stats: document.querySelectorAll('#achbody .achstats tr').length, title: document.getElementById('achtitle').textContent }; });
    log(`screen ${JSON.stringify(scr)}`);
    check(scr.shown && scr.cards === start.n, `the Achievements screen did not show every achievement (${JSON.stringify(scr)})`);
    check(scr.done, 'the unlocked achievement is not marked on the screen');
    check(scr.locked > 0 && / \/ /.test(scr.lockedText), `locked achievements do not show progress ("${scr.lockedText}")`);
    check(scr.stats >= 15, 'the statistics table is missing');
    await page.screenshot({ path: path.join(here, 'shots', 'wip-achievements.png') }).catch(() => {});
    await page.click('#achieve button[data-act="back"]', { force: true });

    // ---- the phone's Stats app has the Achievements and Statistics rows
    const ph = await ev(() => {
        const P = window.__NH.phone; if (!P) return { skip: true };
        const a = P.apps.find((x) => x.id === 'stats'), box = document.createElement('div');
        a.open(box);
        const r = box.querySelector('[data-act="achievements"]');
        const sub = document.createElement('div'); window.__NH.achieve.phoneList(sub);
        return { rows: !!r && !!box.querySelector('[data-act="statistics"]'), list: sub.querySelectorAll('.ach-ph').length };
    });
    log(`phone ${JSON.stringify(ph)}`);
    check(ph.skip || (ph.rows && ph.list === start.n), `the phone's Stats app lacks the achievement rows (${JSON.stringify(ph)})`);

    // ---- save from the pause menu, reload, continue
    await page.click('#pausemenu button[data-act="save"]', { force: true, timeout: 60000 });
    await page.waitForFunction(() => /saved/i.test(document.getElementById('pausenote').textContent), null, { timeout: 60000 });
    const before = await ev(() => { const A = window.__NH.achieve; return { walk: A.s.walk, drive: A.s.drive, earned: A.s.earned, n: A.count() }; });
    await page.reload({ timeout: 240000 });
    await title(page);
    await page.click('#btn-continue', { force: true, timeout: 60000 });
    await playing(page);
    const after = await ev(() => { const A = window.__NH.achieve; return { walk: A.s.walk, drive: A.s.drive, earned: A.s.earned, n: A.count(), ok: A.unlocked('earn10k') }; });
    log(`saved ${JSON.stringify(before)} -> loaded ${JSON.stringify(after)}`);
    check(after.ok && after.n === before.n, 'unlocked achievements did not survive the reload');
    check(Math.abs(after.walk - before.walk) < 1 && Math.abs(after.drive - before.drive) < 1, 'distances did not survive the reload');
    check(Math.abs(after.earned - before.earned) < 1, 'money earned did not survive the reload');

    // ---- a save from before this piece: no "achieve" key (an hour played: one quiet unlock)
    await ev(() => {
        const s = JSON.parse(localStorage.getItem('sbs.save.v1'));
        delete s.progress.achieve;
        s.playTime = 4000; s.savedAt = Date.now() + 3600000;     // (newer than the autosave the page writes as it unloads)
        localStorage.setItem('sbs.save.v1.slot1', JSON.stringify(s));
    });
    await page.reload({ timeout: 240000 });
    await title(page);
    await page.click('#btn-continue', { force: true, timeout: 60000 });
    await playing(page);
    await page.waitForFunction(() => window.__NH.achieve.unlocked('hour1'), null, { timeout: 60000 }).catch(() => {});
    const old = await ev(() => { const A = window.__NH.achieve; return { state: window.__NH.state, walk: A.s.walk, n: A.count(), hour: A.unlocked('hour1'), earn: A.unlocked('earn10k'), toast: [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | ') }; });
    log(`old save ${JSON.stringify(old)}`);
    check(old.state === 'playing', 'the old save did not load');
    check(old.walk === 0 && !old.earn, 'the old save did not start the statistics from nothing');
    check(old.hour, 'the old save\'s hour played did not unlock "Settling In"');
    await page.close();
} catch (e) {
    problems.push(`the test itself failed: ${e.message.split('\n')[0]}`);
} finally {
    await browser.close();
}
if (problems.length) {
    console.log('[achievements] FAILED');
    for (const p of problems) console.log('  - ' + p);
    process.exit(1);
}
console.log('[achievements] passed');
