// Saves in and out (web/src/game/saveport.js). Lite build, opened from a file:
//
//   node web/build.mjs --lite && node web/test/saves_port.mjs
//
// Part 1, the browser: Settings, Game has "Export save to a file" and "Import save from a file". With nothing saved
// the export says so. A game is played and saved; the export downloads a file that holds it; a wrong file is
// refused with a reason; the exported file imports into the first free slot (the autosave is not written over),
// the settings screen stays up, and loading that slot gives the game back.
// Part 2, the desktop app's offer, with a stand-in for the app's two calls (window.sbsDesktop.oldSaves; the real
// ones are tested in the packaged app by desktop/test/run-tests.mjs): the first title screen offers the newest
// save of an older edition; "Not now" asks again next time, "Do not ask again" never; nothing is offered when
// there is none, when the app refuses, when the save is damaged or older than this edition's own, or for another
// city; with every slot in use, or the storage full, nothing is written over and the dialog says why; "Bring it
// over" puts it into a free slot and the title shows Continue.
// Exit code 1 on a failure.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEED, seedFor } from './lib/frames.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(process.env.NH_HTML || path.join(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html'));
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }

const problems = [];
const need = (cond, what) => { if (!cond) problems.push(what); return !!cond; };
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const title = (page) => page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 250 });
const MONEY = 13579;

const browser = await playwright.chromium.launch({ args: ARGS });
try {
    // ================================================================ part 1: export and import in the settings
    {
        const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
        const page = await context.newPage();
        page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
        await page.addInitScript(SEED, seedFor('low', { weather: 'clear' }));
        await page.goto(pathToFileURL(html).href);
        await title(page);
        const note = () => page.textContent('#saveportnote');
        const openGame = async () => { await page.click('#settingstabs button[data-tab="Game"]', { force: true }); };

        // at the title screen with nothing saved
        await page.click('#titlemenu button[data-act="settings"]', { force: true });
        await openGame();
        need((await page.textContent('#btn-save-export')) === 'Export save to a file', 'Settings has no "Export save to a file"');
        need((await page.textContent('#btn-save-import')) === 'Import save from a file', 'Settings has no "Import save from a file"');
        await page.click('#btn-save-export', { force: true });
        need(/no saved game to export/i.test(await note()), `with nothing saved the export says "${await note()}"`);
        await page.click('#settings button[data-act="back"]', { force: true });

        // a game, with a telling amount of money
        await page.click('#btn-play', { force: true, timeout: 120000 });
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
        await page.evaluate((m) => { window.__NH.money = m; }, MONEY);
        await page.waitForTimeout(1500);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => window.__NH.state === 'paused', null, { timeout: 60000 });
        await page.click('#pausemenu button[data-act="settings"]', { force: true });
        await openGame();
        const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#btn-save-export', { force: true })]);
        const name = download.suggestedFilename();
        const file = path.join(path.dirname(await download.path()), name);
        await download.saveAs(file);
        const exported = fs.readFileSync(file, 'utf8');
        let o = null;
        try { o = JSON.parse(exported); } catch (e) { o = null; }
        need(/^SBS-save-auto-\d{4}-\d\d-\d\d\.json$/.test(name), `the exported file is called "${name}"`);
        need(o && o.format === 'sbs-save' && o.save && o.save.version === 1 && Math.round(o.save.money) === MONEY, 'the exported file does not hold the game as it was when exported (the money)');
        need(/exported/i.test(await note()), `after the export the settings say "${await note()}"`);
        console.log(`[saves_port] exported ${name}: ${exported.length} characters, money $${o && o.save ? Math.round(o.save.money) : '?'}`);

        // a wrong file
        const wrong = path.join(path.dirname(file), 'holiday.json');
        fs.writeFileSync(wrong, '{"photos": ["beach.jpg"]}');
        const pick = async (f) => { const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 30000 }), page.click('#btn-save-import', { force: true })]); await chooser.setFiles(f); };
        await pick(wrong);
        await page.waitForFunction(() => /not a save/i.test(document.getElementById('saveportnote').textContent), null, { timeout: 20000 }).catch(() => {});
        need(/not a save of this game/i.test(await note()), `a wrong file is answered with "${await note()}"`);
        need(await page.evaluate(() => localStorage.getItem('sbs.save.v1.slot1') === null), 'a wrong file was stored');

        // the exported file back in
        const autoBefore = await page.evaluate(() => localStorage.getItem('sbs.save.v1'));
        await pick(file);
        await page.waitForFunction(() => /imported into/i.test(document.getElementById('saveportnote').textContent), null, { timeout: 20000 }).catch(() => {});
        need(/Imported into Slot 1/i.test(await note()), `the import says "${await note()}"`);
        const st = await page.evaluate(() => ({ slot1: JSON.parse(localStorage.getItem('sbs.save.v1.slot1') || 'null'), auto: localStorage.getItem('sbs.save.v1'), screen: window.__NH.ui.current, state: window.__NH.state }));
        need(st.slot1 && Math.round(st.slot1.money) === MONEY && st.slot1.version === 1, 'the imported save is not in slot 1');
        need(st.auto === autoBefore, 'the import wrote over the autosave');
        need(st.screen === 'settings' && st.state === 'paused', `after the import the screen is "${st.screen}" (state ${st.state})`);
        // and it loads: the money is changed first, then slot 1 loaded
        await page.evaluate(() => { window.__NH.money = 1; window.__NH.startGame(true, 'slot1'); });
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
        const back = await page.evaluate(() => Math.round(window.__NH.money));
        need(back === MONEY, `loading the imported slot gave $${back}, not $${MONEY}`);
        console.log(`[saves_port] imported into slot 1 and loaded: $${back}`);

        // from the title screen: the settings stay up, and the title then offers Continue
        await page.evaluate(() => { for (const k of ['sbs.save.v1', 'sbs.save.v1.slot1', 'sbs.save.v1.slot2', 'sbs.save.v1.slot3']) localStorage.removeItem(k); window.__NH.settings.autosave = 0; window.__NH.toTitle(false); });
        await page.click('#titlemenu button[data-act="settings"]', { force: true });
        await openGame();
        await pick(file);
        await page.waitForFunction(() => /imported into/i.test(document.getElementById('saveportnote').textContent), null, { timeout: 20000 }).catch(() => {});
        const t = await page.evaluate(() => ({ screen: window.__NH.ui.current, note: document.getElementById('saveportnote').textContent, cont: !document.getElementById('btn-continue').classList.contains('hidden') }));
        need(t.screen === 'settings' && /Continue on the title screen/i.test(t.note), `import at the title screen: screen "${t.screen}", note "${t.note}"`);
        need(t.cont, 'after an import at the title screen there is no Continue');
        console.log(`[saves_port] import at the title screen: "${t.note}"`);
        await context.close();
    }

    // ================================================================ part 2: the desktop app's offer (stand-in calls)
    {
        const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
        const page = await context.newPage();
        page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
        await page.addInitScript(SEED, seedFor('low', { weather: 'clear', autosave: 0 }));
        await page.addInitScript(() => {
            const save = (money, savedAt) => JSON.stringify({ version: 1, savedAt, money, hour: 12, playTime: 754, summary: { who: 'Player', place: 'Downtown', money, playTime: 754 } });
            const now = Date.now();
            const O = window.__OLD = { calls: [], refuse: false, list: [{ edition: 'light', city: 'miami', slot: 'slot1', savedAt: now - 5000, bytes: 100 }, { edition: 'full', city: 'miami', slot: 'auto', savedAt: now - 1000, bytes: 100 }, { edition: 'full', city: 'newyork', slot: 'auto', savedAt: now, bytes: 100 }],
                texts: { 'light/slot1/miami': save(777, now - 5000), 'full/auto/miami': save(424242, now - 1000), 'full/auto/newyork': save(31337, now) }, save };
            window.sbsDesktop = { app: 'stand-in', oldSaves: {
                list: async () => { O.calls.push('list'); return O.refuse ? null : O.list.map((e) => ({ ...e })); },
                get: async (edition, slot, city) => { O.calls.push(`get ${edition}/${slot}/${city}`); return O.refuse ? null : (O.texts[`${edition}/${slot}/${city}`] || null); },
            } };
        });
        await page.goto(pathToFileURL(html).href);
        await title(page);
        const box = () => page.evaluate(() => { const b = document.getElementById('oldsavebox'); return b ? { text: b.innerText.replace(/\s+/g, ' '), buttons: [...b.querySelectorAll('button')].map((x) => x.textContent), rows: [...b.querySelectorAll('.oldsave')].map((r) => `${r.dataset.edition}/${r.dataset.slot}`) } : null; });
        const again = () => page.evaluate(async () => { const sp = window.__NH.savePort; sp.close(); return sp.autoOffer(); });
        const setting = () => page.evaluate(() => (window.__NH.settings.oldSaves === undefined ? 'unset' : window.__NH.settings.oldSaves));
        const unset = () => page.evaluate(() => { delete window.__NH.settings.oldSaves; window.__NH.savePort.close(); });

        // 1: the first title screen offers the newest of this city
        await page.waitForFunction(() => !!document.getElementById('oldsavebox'), null, { timeout: 60000 }).catch(() => {});
        let b = await box();
        need(b && /saved game from the Full edition/i.test(b.text) && /\$424,242/.test(b.text) && /12 min played/.test(b.text), `the first title screen does not offer the Full edition's save: ${b ? b.text.slice(0, 200) : 'no dialog'}`);
        need(b && ['Bring it over', 'Not now', 'Do not ask again'].every((x) => b.buttons.includes(x)) && b.rows.length === 1, `the offer's buttons are ${b ? b.buttons.join(' / ') : 'missing'}`);
        need(b && /nothing is changed where it was saved/i.test(b.text), 'the offer does not say that the old save stays');
        console.log(`[saves_port] offered: ${b ? b.text.slice(0, 150) : 'nothing'}`);
        // 2: Not now: closed, asked again next time
        await page.click('#btn-oldsave-later', { force: true });
        need((await box()) === null && (await setting()) === 'unset', '"Not now" did not just close the offer');
        need((await again()) === 'offered', '"Not now": the next start does not ask again');
        // 3: Do not ask again
        await page.click('#btn-oldsave-never', { force: true });
        need((await box()) === null && (await setting()) === 'never', '"Do not ask again" was not remembered');
        need(await page.evaluate(() => JSON.parse(localStorage.getItem('sbs.settings.v1')).oldSaves === 'never'), '"Do not ask again" was not stored with the settings');
        need((await again()) === 'skipped' && (await box()) === null, '"Do not ask again": asked again');
        // ... but the Saved games screen still has it, with every save of this city
        await page.click('#btn-load', { force: true }).catch(() => {});
        await page.evaluate(() => { if (window.__NH.ui.current !== 'saves') window.__NH.saves.open(); });
        need((await page.textContent('#btn-oldsaves')) === 'Bring a save over from the Full or Light edition', 'the Saved games screen has no "Bring a save over from the Full or Light edition"');
        await page.click('#btn-oldsaves', { force: true });
        await page.waitForFunction(() => !!document.getElementById('oldsavebox'), null, { timeout: 20000 }).catch(() => {});
        b = await box();
        need(b && b.rows.join(',') === 'full/auto,light/slot1' && !b.buttons.includes('Do not ask again'), `the Saved games screen lists ${b ? b.rows.join(',') : 'nothing'}`);
        await page.click('#btn-oldsave-later', { force: true });
        await page.evaluate(() => { window.__NH.toTitle(false); });
        // 4: nothing there
        await unset();
        await page.evaluate(() => { window.__OLD.keep = window.__OLD.list; window.__OLD.list = []; });
        need((await again()) === 'none' && (await box()) === null && (await setting()) === 'none', 'with no older save something was offered, or it was not remembered');
        await page.evaluate(() => { window.__NH.saves.open(); });
        await page.click('#btn-oldsaves', { force: true });
        await page.waitForFunction(() => /No saved game/i.test(document.getElementById('savesnote').textContent), null, { timeout: 20000 }).catch(() => {});
        need(/No saved game of the Full, Light or Mini edition was found/i.test(await page.textContent('#savesnote')), `with no older save the Saved games screen says "${await page.textContent('#savesnote')}"`);
        await page.evaluate(() => { window.__NH.toTitle(false); });
        // 5: only another city's
        await unset();
        await page.evaluate(() => { window.__OLD.list = window.__OLD.keep.filter((e) => e.city === 'newyork'); });
        need((await again()) === 'none' && (await box()) === null, 'another city\'s save was offered');
        // 6: the app refuses (not the edition that may ask): nothing offered, nothing remembered
        await unset();
        await page.evaluate(() => { window.__OLD.list = window.__OLD.keep; window.__OLD.refuse = true; });
        need((await again()) === 'not asked' && (await box()) === null && (await setting()) === 'unset', 'a refused call was taken for an answer');
        await page.evaluate(() => { window.__OLD.refuse = false; });
        // 7: the newest is damaged
        await unset();
        await page.evaluate(() => { window.__OLD.good = window.__OLD.texts['full/auto/miami']; window.__OLD.texts['full/auto/miami'] = '{"version":1,"money":'; });
        need((await again()) === 'unreadable' && (await box()) === null, 'a damaged save was offered');
        await page.evaluate(() => { window.__OLD.texts['full/auto/miami'] = window.__OLD.good; });
        // 8: this edition's own save is newer
        await unset();
        await page.evaluate(() => { localStorage.setItem('sbs.save.v1', window.__OLD.save(5, Date.now() + 60000)); });
        need((await again()) === 'older' && (await box()) === null && (await setting()) === 'none', 'an older save was offered over a newer one of this edition');
        // 9: every slot in use: nothing is written over
        await unset();
        const full = await page.evaluate(() => { const O = window.__OLD, t = Date.now() - 86400000; localStorage.setItem('sbs.save.v1', O.save(5, t)); for (const s of ['slot1', 'slot2', 'slot3']) localStorage.setItem(`sbs.save.v1.${s}`, O.save(6, t)); return ['', '.slot1', '.slot2', '.slot3'].map((s) => localStorage.getItem('sbs.save.v1' + s)).join('|'); });
        need((await again()) === 'offered', 'with every slot in use (and the old save newer) nothing was offered');
        await page.click('#btn-oldsave-yes', { force: true });
        const n9 = await page.textContent('#oldsavenote');
        need(/All three save slots of this edition are in use/i.test(n9), `with every slot in use the dialog says "${n9}"`);
        need(await page.evaluate((f) => ['', '.slot1', '.slot2', '.slot3'].map((s) => localStorage.getItem('sbs.save.v1' + s)).join('|') === f, full), 'a slot in use was written over');
        need((await setting()) === 'unset', 'a refused bring-over was remembered as done');
        console.log(`[saves_port] every slot in use: "${n9}"`);
        // 10: the storage is full
        await page.evaluate(() => { for (const s of ['slot1', 'slot2', 'slot3']) localStorage.removeItem(`sbs.save.v1.${s}`); });
        const n10 = await page.evaluate(() => {
            const real = Storage.prototype.setItem;
            Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
            document.getElementById('btn-oldsave-yes').click();
            Storage.prototype.setItem = real;
            return { note: document.getElementById('oldsavenote').textContent, slot1: localStorage.getItem('sbs.save.v1.slot1'), done: !!document.getElementById('oldsavedone') };
        });
        need(/storage.*full/i.test(n10.note) && n10.slot1 === null && !n10.done, `with the storage full the dialog says "${n10.note}"`);
        console.log(`[saves_port] storage full: "${n10.note.slice(0, 90)}"`);
        // 11: bring it over
        await page.click('#btn-oldsave-yes', { force: true });
        await page.waitForFunction(() => !!document.getElementById('oldsavedone'), null, { timeout: 20000 }).catch(() => {});
        const d = await page.evaluate(() => ({ done: (document.getElementById('oldsavedone') || {}).innerText || '', slot1: JSON.parse(localStorage.getItem('sbs.save.v1.slot1') || 'null'), auto: JSON.parse(localStorage.getItem('sbs.save.v1')).money, setting: window.__NH.settings.oldSaves,
            cont: !document.getElementById('btn-continue').classList.contains('hidden'), state: window.__NH.state, screen: window.__NH.ui.current, calls: window.__OLD.calls.length }));
        need(/Brought over/i.test(d.done) && d.slot1 && d.slot1.money === 424242, 'the save was not brought over into slot 1');
        need(d.auto === 5, 'this edition\'s own save was changed');
        need(d.setting === 'done' && d.cont && d.state === 'title' && d.screen === 'title', `after bringing over: setting ${d.setting}, Continue ${d.cont}, screen ${d.screen}`);
        await page.click('#btn-oldsave-ok', { force: true });
        need((await box()) === null && (await again()) === 'skipped', 'after bringing over the offer came again');
        // Continue plays the newest save: the one brought over
        await page.click('#btn-continue', { force: true });
        await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 300000 });
        const m = await page.evaluate(() => Math.round(window.__NH.money));
        need(m === 424242, `Continue started a game with $${m}, not the save brought over`);
        console.log(`[saves_port] brought over into slot 1; Continue plays it ($${m}); ${d.calls} calls to the app in all`);
        await context.close();
    }
} catch (e) {
    problems.push(`the test itself failed: ${String(e.message).split('\n')[0]}`);
} finally {
    await browser.close();
}
if (problems.length) {
    console.log('[saves_port] FAILED');
    for (const p of problems) console.log('  - ' + p);
    process.exit(1);
}
console.log('[saves_port] passed');
