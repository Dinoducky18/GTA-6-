// The Guide (ui/guide.js): opened from the title screen and from the pause menu, every page stepped
// through with the keyboard, each page's heading, text and labelled picture checked, the keys page checked
// against a key moved with game.input.bindKey, the controller's d-pad and B button, the way back to the
// menu it was opened from, a phone-wide window, and no page error anywhere.
//
//   node web/build.mjs --lite
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 2400 node web/test/guide.mjs
//   (the Mini edition: node web/build.mjs --mini, NH_HTML=web/dist/SBS-SandboxSimulator-Mini.html)
//
// Pictures of every page (1280 x 720, and one phone-wide) go to web/test/shots/r22/guide/
// (NH_SHOTS names another folder). Exit code 1 on a failure.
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
const shots = path.resolve(process.env.NH_SHOTS || path.join(here, 'shots', 'r22', 'guide'));
fs.mkdirSync(shots, { recursive: true });

const problems = [];
const log = (...a) => console.log('[guide]', ...a);
const check = (ok, what) => { if (!ok) { problems.push(what); log(`FAIL: ${what}`); } return ok; };

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
await page.addInitScript(SEED, seedFor('verylow'));

// What the Guide shows now.
const look = () => page.evaluate(() => {
    const g = window.__NH, r = document.getElementById('guide');
    if (!r) return { there: false, current: g.ui.current };
    const svg = r.querySelector('.gart svg'), box = svg ? svg.getBoundingClientRect() : null, panel = r.querySelector('.panelbox').getBoundingClientRect();
    return {
        there: true, shown: !r.classList.contains('hidden'), current: g.ui.current, at: g.guide.at, n: g.guide.pages.length, id: g.guide.pages[g.guide.at].id,
        h2: r.querySelector('h2').textContent, title: r.querySelector('#guidetitle').textContent, count: r.querySelector('.gcount').textContent,
        paras: Array.from(r.querySelectorAll('.gbody p')).map((p) => p.textContent), text: r.querySelector('.gbody').innerText,
        svgs: r.querySelectorAll('.gart svg').length, role: svg && svg.getAttribute('role'), label: (svg && svg.getAttribute('aria-label')) || '', shapes: svg ? svg.querySelectorAll('path, rect, circle, text').length : 0,
        svgW: box ? Math.round(box.width) : 0, svgH: box ? Math.round(box.height) : 0,
        panel: [Math.round(panel.left), Math.round(panel.top), Math.round(panel.right), Math.round(panel.bottom)], win: [window.innerWidth, window.innerHeight],
        dots: r.querySelectorAll('.gdots button').length, dotOn: Array.from(r.querySelectorAll('.gdots button')).findIndex((d) => d.classList.contains('on')),
        prevOff: r.querySelector('[data-guide="prev"]').disabled, nextOff: r.querySelector('[data-guide="next"]').disabled,
        focus: document.activeElement ? (document.activeElement.dataset.guide || document.activeElement.dataset.act || document.activeElement.dataset.page || document.activeElement.tagName) : '',
        keys: Object.fromEntries(Array.from(r.querySelectorAll('.gkeys tr[data-key]')).map((tr) => [tr.dataset.key, [tr.children[1].innerText.trim(), tr.children[2].innerText.trim()]])),
        scroll: [r.querySelector('.gpage').scrollHeight, r.querySelector('.gpage').clientHeight],
        external: r.querySelectorAll('img, image, [href^="http"], [src]').length,
    };
});
const waitCurrent = (id) => page.waitForFunction((want) => window.__NH.ui.current === want, id, { timeout: 120000, polling: 100 });
// One page as it should be: a heading, sentences, one labelled picture, inside the window.
function checkPage(s, where) {
    check(s.shown && s.current === 'guide', `${where}: the guide is not the screen shown (${s.current})`);
    check(s.h2 === 'Guide' && s.title.length > 5, `${where}: no heading ("${s.title}")`);
    check(s.paras.length >= 1 && s.paras.every((p) => p.length > 30), `${where}: page ${s.id} has no sentences (${JSON.stringify(s.paras.map((p) => p.length))})`);
    check(s.svgs === 1 && s.role === 'img' && s.label.length > 40 && s.shapes >= 12, `${where}: page ${s.id} has no labelled picture (${s.svgs} svg, role ${s.role}, label ${s.label.length} letters, ${s.shapes} shapes)`);
    check(s.svgW > 200 && s.svgH > 100, `${where}: page ${s.id}'s picture is ${s.svgW} x ${s.svgH}`);
    check(s.panel[0] >= 0 && s.panel[1] >= 0 && s.panel[2] <= s.win[0] && s.panel[3] <= s.win[1], `${where}: page ${s.id} does not fit the window (${s.panel} in ${s.win})`);
    check(s.dots === s.n && s.dotOn === s.at && s.count === `Page ${s.at + 1} of ${s.n}`, `${where}: the page dots are wrong (${s.dots} dots, dot ${s.dotOn}, "${s.count}")`);
    check(s.external === 0, `${where}: page ${s.id} uses an outside file`);
}

let code = 0;
try {
    const t0 = Date.now();
    await page.goto(pathToFileURL(html).href);
    await page.waitForFunction(() => (window.__NH_started && window.__NH && window.__NH.state === 'title') || !document.getElementById('fatal').classList.contains('hidden'), null, { timeout: 900000, polling: 250 });
    const start = await page.evaluate(() => ({ fatal: document.getElementById('fatal').classList.contains('hidden') ? null : document.getElementById('fatal').innerText.slice(0, 300), ed: window.__NH_EDITION, built: !!document.getElementById('guide'), css: !!document.getElementById('guide-css'),
        title: !!document.querySelector('#titlemenu button[data-act="guide"]'), pause: !!document.querySelector('#pausemenu button[data-act="guide"]'), city: window.__NH.cities && window.__NH.cities.here.name, flights: !!(window.__NH.cities && window.__NH.cities.on) }));
    if (start.fatal) throw new Error(`start-up error screen: ${start.fatal}`);
    const mini = start.ed === 'mini', tag = mini ? 'mini-' : '';
    log(`${path.basename(html)}: edition ${start.ed}, city ${start.city}, flights ${start.flights}, title screen in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    check(start.title && start.pause, 'the title screen or the pause menu has no Guide button');
    check(!start.built && !start.css, 'the guide was built before it was opened (it should cost nothing while closed)');
    // (the title screen's slow flight is not drawn from here on: the menus are what is tested)
    await page.evaluate(() => { const g = window.__NH; g.noDraw = true; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });

    // ---- from the title screen: every page, with the keyboard
    await page.click('#titlemenu button[data-act="guide"]');
    await waitCurrent('guide');
    let s = await look();
    check(s.at === 0 && s.prevOff && !s.nextOff && s.focus === 'next', `the guide does not open on its first page with Next in hand (page ${s.at}, focus ${s.focus})`);
    const ids = [], texts = {};
    for (let i = 0; i < s.n; i++) {
        s = await look();
        checkPage(s, 'title');
        check(s.at === i, `Right did not turn to page ${i + 1} (at ${s.at + 1})`);
        check(s.scroll[0] <= s.scroll[1] + 2, `at 1280 x 720 page ${s.id} is longer than its box and has to be scrolled (${s.scroll})`);
        ids.push(s.id); texts[s.id] = { title: s.title, text: s.text, label: s.label };
        log(`page ${i + 1} of ${s.n} (${s.id}): "${s.title}", ${s.paras.length} paragraphs, picture ${s.svgW} x ${s.svgH} with ${s.shapes} shapes, label "${s.label.slice(0, 70)}..."`);
        await page.screenshot({ path: path.join(shots, `${tag}${i + 1}-${s.id}.png`) });
        await page.keyboard.press('ArrowRight');
    }
    s = await look();
    check(s.at === s.n - 1 && s.nextOff && !s.prevOff, `Right on the last page moved off it (page ${s.at + 1} of ${s.n})`);
    const phoneOff = await page.evaluate(() => window.__NH.guide.phoneOff());
    if (phoneOff) log('this edition never lets the phone out: the guide leaves its page out');
    check(ids.join() === (phoneOff ? 'cities,characters,saving,settings,keys' : 'cities,characters,phone,saving,settings,keys'), `the pages are not the ones expected, in order (${ids.join()})`);
    fs.writeFileSync(path.join(shots, `${tag}pages.json`), JSON.stringify(texts, null, 1));
    // what each page must say, from the game itself
    const facts = await page.evaluate(() => {
        const g = window.__NH;
        return { cities: g.cities ? g.cities.list.map((c) => c.name) : [], here: g.cities ? g.cities.here.name : '', chars: g.roster.chars.map((c) => c.name), who: g.roster.chars[g.who].name, apps: g.phone.apps.map((a) => a.name), autosave: g.settings.autosave };
    });
    if (start.flights) check(facts.cities.every((n) => texts.cities.text.includes(n)) && texts.cities.text.includes('Flights') && facts.cities.every((n) => texts.cities.label.includes(n)), `the cities page does not name every city and the Flights app (${facts.cities.join(', ')})`);
    else check(texts.cities.text.includes('Miami') && !/Flights/.test(texts.cities.text), 'the one-city page is wrong');
    if (mini) check(texts.characters.text.includes(facts.who) && /one person/.test(texts.characters.text) && !/hold/i.test(texts.characters.text), 'the Mini edition\'s character page is wrong');
    else check(facts.chars.every((n) => texts.characters.text.includes(n)) && /hold Z/i.test(texts.characters.text.replace(/\s+/g, ' ')), `the characters page does not name the four and the key (${facts.chars.join(', ')})`);
    if (!phoneOff) check(/Press\s+T\b/.test(texts.phone.text) && texts.phone.text.includes(`${facts.apps.length} apps`) && (!start.flights || texts.phone.text.includes('Flights')), 'the phone page does not give the key and the apps');
    check(/Autosave/.test(texts.saving.text) && /Export/.test(texts.saving.text) && /Import from a file/.test(texts.saving.text) && /Slot 1, 2 or 3/.test(texts.saving.text) && (facts.autosave !== 1 || /every minute/.test(texts.saving.text)), 'the saving page misses the autosave, the slots or the file');
    if (mini) check(/Mini edition/.test(texts.settings.text) && !/Max quality/.test(texts.settings.text), 'the Mini edition\'s settings page is wrong');
    else check(['Recommended', 'Max quality, locked 30', 'Potato', 'Smoothness first'].every((n) => texts.settings.text.includes(n)), 'the settings page misses one of the four buttons');
    // (the buttons the settings page names are really there, under those names)
    const named = await page.evaluate(() => ['btn-recommended', 'btn-maxlocked', 'btn-potato', 'btn-smooth'].map((id) => { const b = document.getElementById(id); return b ? b.textContent : null; }));
    check(named[0] === 'Recommended' && named[1] === 'Max quality, locked 30' && /^Potato/.test(named[2] || '') && named[3] === 'Smoothness first', `the settings screen's buttons are not the ones the guide names (${JSON.stringify(named)})`);

    // ---- the keys page shows the keys as they are bound now
    const row = phoneOff ? 'Get in or out of a car' : 'Phone', act = phoneOff ? 'enter' : 'phone', was = phoneOff ? 'F' : 'T', own = phoneOff ? 'KeyF' : 'KeyT', group = phoneOff ? 'act' : 'menu';
    check(s.id === 'keys' && s.keys[row] && s.keys[row][0] === was && s.keys['Pause menu'][0] === 'Esc' && /W\s*A\s*S\s*D/.test(s.keys['Walk, or drive'][0]), `the keys page does not show the standard keys (${JSON.stringify(s.keys)})`);
    check(mini ? !s.keys.Map && !s.keys['Switch character'] : s.keys.Map[0] === 'M' && /Z/.test(s.keys['Switch character'][0]), `the keys page's map and character rows are wrong for this edition (${JSON.stringify(s.keys)})`);
    const lit0 = await page.evaluate(() => window.__NH.guide.litKeys());
    const bound = await page.evaluate((a) => { const g = window.__NH; const ok = g.input.bindKey(a, 'KeyY'); g.guide.show(); return ok; }, act);
    s = await look();
    const lit1 = await page.evaluate(() => window.__NH.guide.litKeys());
    log(`keys: "${row}" was ${was}, after bindKey('${act}', 'KeyY') the page says "${s.keys[row][0]}"; the keyboard picture colours ${Object.keys(lit1).join(' ')}`);
    check(bound && s.keys[row][0] === 'Y' && lit0[own] === group && lit1.KeyY === group && !lit1[own], `the keys page does not follow a moved key (${JSON.stringify(s.keys[row])}, ${JSON.stringify(lit1)})`);
    await page.screenshot({ path: path.join(shots, `${tag}keys-rebound.png`) });
    if (!phoneOff) {
        await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
        s = await look();
        check(s.id === 'phone' && /Press\s+Y\b/.test(s.text) && /Y takes it out/.test(s.label), `Left did not go back three pages, or the phone page does not follow the moved key (page ${s.id})`);
    } else {
        await page.keyboard.press('ArrowLeft');
        s = await look();
        check(s.id === 'settings', `Left did not go back a page (page ${s.id})`);
    }
    await page.evaluate(() => { const g = window.__NH; g.input.resetBinds('keys'); g.guide.show(); });
    s = await look();
    if (!phoneOff) check(/Press\s+T\b/.test(s.text), 'the phone page did not go back to T after the keys were reset');

    // ---- Enter on Next, a click on a dot, the full list of controls and back
    await page.evaluate(() => document.querySelector('#guide [data-guide="next"]').focus());
    await page.keyboard.press('Enter');
    s = await look();
    check(s.id === (phoneOff ? 'keys' : 'saving'), `Enter on Next did not turn the page (${s.id})`);
    await page.click(`#guide .gdots button[data-page="${ids.length - 1}"]`);
    s = await look();
    check(s.id === 'keys', `a click on the last dot did not open the keys page (${s.id})`);
    await page.click('#guide-controls');
    await waitCurrent('controls');
    await page.keyboard.press('Escape');
    await waitCurrent('guide');
    s = await look();
    check(s.id === 'keys', 'back from the full list of controls the guide is not on its keys page');

    // ---- a controller: d-pad left and right turn the page, B goes back to the title screen
    const pad = await page.evaluate(() => {
        const g = window.__NH, u = g.ui, out = [];
        const gp = (down) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })), axes: [0, 0, 0, 0] });
        u.padPrev = null;
        u.padMenu(gp([]), 0.016);                 // (the first look only notes what is held)
        u.padMenu(gp([14]), 0.016); out.push(g.guide.at); u.padMenu(gp([]), 0.016);
        u.padMenu(gp([15]), 0.016); out.push(g.guide.at); u.padMenu(gp([]), 0.016);
        u.padMenu(gp([4]), 0.016); out.push(g.guide.at); u.padMenu(gp([]), 0.016);      // LB: the page before
        u.padMenu(gp([1]), 0.016); out.push(u.current);
        u.padPrev = null;
        return out;
    });
    log(`controller: d-pad left, right, LB, B -> ${JSON.stringify(pad)}`);
    check(pad[0] === ids.length - 2 && pad[1] === ids.length - 1 && pad[2] === ids.length - 2 && pad[3] === 'title', `the controller does not work the guide (${JSON.stringify(pad)})`);

    // ---- Esc goes back to the title screen; a phone-wide window
    await page.click('#titlemenu button[data-act="guide"]');
    await waitCurrent('guide');
    await page.setViewportSize({ width: 400, height: 800 });
    await page.waitForTimeout(300);
    for (let i = 0; i < ids.length; i++) {
        await page.evaluate((k) => window.__NH.guide.go(k), i);
        const p = await page.evaluate(() => { const r = document.getElementById('guide'), b = r.querySelector('.gpage'), svg = r.querySelector('.gart svg').getBoundingClientRect(), t = r.querySelector('.gtext').getBoundingClientRect(), bb = b.getBoundingClientRect();
            return { id: window.__NH.guide.pages[window.__NH.guide.at].id, sw: b.scrollWidth, cw: b.clientWidth, left: Math.round(bb.left), right: Math.round(bb.right), svg: Math.round(svg.width), stacked: t.top >= svg.bottom - 1, w: window.innerWidth }; });
        check(p.sw <= p.cw + 1 && p.left >= 0 && p.right <= p.w && p.svg > 200 && p.stacked, `at phone width page ${p.id} does not fit (${JSON.stringify(p)})`);
        if (i === 0 || i === ids.length - 1) await page.screenshot({ path: path.join(shots, `${tag}phone-${i + 1}-${p.id}.png`) });
    }
    log('phone width (400 x 800): every page fits, the picture above the text');
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await waitCurrent('title');
    log('Esc: back on the title screen');

    // ---- from the pause menu, and back to it
    await page.evaluate(() => document.querySelector('#btn-play').click());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 600000, polling: 250 });
    await page.evaluate(() => { const g = window.__NH; g.input.wantLock = false; });
    const phoneOk = await page.evaluate(() => { const g = window.__NH; return g.phone && g.phone.refusal ? g.phone.refusal() : 'no phone'; });
    log(`in play: the phone ${phoneOk ? `is refused ("${phoneOk}")` : 'can be taken out'}`);
    check(!!phoneOk === phoneOff || (!!phoneOk && !mini), `the guide ${phoneOff ? 'leaves the phone out' : 'has a phone page'} but in play the phone ${phoneOk ? `is refused ("${phoneOk}")` : 'comes out'}`);
    if (!phoneOk) {
        // the phone page's first sentence, tried: T takes it out, T puts it away
        await page.keyboard.press('KeyT');
        await page.waitForFunction(() => window.__NH.phone.isOpen, null, { timeout: 60000, polling: 100 });
        await page.keyboard.press('KeyT');
        await page.waitForFunction(() => !window.__NH.phone.isOpen, null, { timeout: 60000, polling: 100 });
        log('in play: T took the phone out and put it away');
    }
    await page.evaluate(() => window.__NH.pause());
    await waitCurrent('pause');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(shots, `${tag}pause-menu.png`) });
    // (the pause menu's column is long with the skills and the forecast under it: its buttons are what must be in the window)
    const pm = await page.evaluate(() => { const r = (a) => document.querySelector(`#pausemenu button[data-act="${a}"]`).getBoundingClientRect(); return { guide: Math.round(r('guide').bottom), last: Math.round(r('title').bottom), h: window.innerHeight }; });
    check(pm.guide <= pm.h && pm.last <= pm.h, `the pause menu's buttons, with Guide among them, do not fit the window (Guide ends at ${pm.guide}, the last at ${pm.last}, of ${pm.h})`);
    await page.click('#pausemenu button[data-act="guide"]');
    await waitCurrent('guide');
    s = await look();
    checkPage(s, 'pause');
    await page.keyboard.press('ArrowRight');
    s = await look();
    checkPage(s, 'pause');
    await page.screenshot({ path: path.join(shots, `${tag}pause-${s.at + 1}-${s.id}.png`) });
    await page.keyboard.press('Escape');
    await waitCurrent('pause');
    let st = await page.evaluate(() => window.__NH.state);
    check(st === 'paused', `after Esc in the guide the game is ${st}, not paused`);
    await page.click('#pausemenu button[data-act="guide"]');
    await waitCurrent('guide');
    await page.click('#guide button[data-act="back"]');
    await waitCurrent('pause');
    st = await page.evaluate(() => ({ state: window.__NH.state, hidden: document.getElementById('guide').classList.contains('hidden') }));
    check(st.state === 'paused' && st.hidden, `Back in the guide did not return to the pause menu (${JSON.stringify(st)})`);
    log('pause menu: opened, a page turned, Esc and Back both return to the pause menu');
    await page.evaluate(() => window.__NH.resume());
    await page.waitForFunction(() => window.__NH.state === 'playing', null, { timeout: 60000 });
} catch (e) { log(String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); code = 1; }
await browser.close();
if (problems.length) { code = 1; for (const p of problems.slice(0, 12)) log(`problem: ${p}`); }
log(code ? 'FAILED' : 'passed');
process.exit(code);
