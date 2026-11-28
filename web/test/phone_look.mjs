// The phone's two looks (game.phone.look: "iPhone" and "Samsung Galaxy"), a picture of every
// app in each. It starts a game, goes on foot, and for each look opens the phone with T, takes
// a picture of the lock screen as it slides away, the home screen, and every app (Enter from
// the home screen's highlight), each picture cut to the handset and written to
// web/test/shots/phone_look/<look>_<nn>_<app>.png (look at them: a passed check is not a
// picture that looks right). It checks:
//   - the handset's class and its lettering (the Settings app names the model)
//   - the home screen: the grid of four across, the dock of four, every app's icon is our own
//     drawing (an inline SVG, never an <img>), every app opens with its lettered title
//   - the look is changed from the phone's own Settings app (keyboard), and from the game's
//     settings (its select), and it is kept (ui.settings, localStorage)
//   - the handset in the hand takes the look's shape (its geometry's size)
//   - nothing runs while it is put away: no new shader programs, the screen emptied
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/phone_look.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots', 'phone_look');
fs.mkdirSync(shotDir, { recursive: true });
const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } else console.log(`  ok: ${what}`); return ok; };
const log = (s) => console.log(`[phone_look] ${s}`);
const deadline = setTimeout(() => { console.error('[phone_look] timed out'); process.exit(3); }, 14 * 60 * 1000);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|pointer lock|PointerLock/i.test(m.text())) console.log(`  console error: ${m.text().slice(0, 200)}`); });
const ev = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, arg, timeout = 180000) => page.waitForFunction(fn, arg, { timeout });
const frames = async (n = 2) => { const f0 = await ev(() => window.__NH.stats.frames); await until((f) => window.__NH.stats.frames >= f, f0 + n); };
const key = async (code, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(code); };
const settle = () => until(() => { const r = document.getElementById('phone'); return [...r.getAnimations({ subtree: true })].every((a) => a.playState !== 'running' || a.effect.target.id === 'ph-banner'); }, null, 20000).catch(() => {});
const snap = async (name) => { await settle(); const el = await page.$('#ph-body'); await el.screenshot({ path: path.join(shotDir, `${name}.png`) }); };

try {
    await page.goto(pathToFileURL(html).href);
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing');
    await ev(() => { const g = window.__NH; g.settings.autosave = 0; if (g.police) g.police.wanted = 0; g.hour = 10.5; if (g.tuner) { g.tuner.bench = null; g.tuner.tick = () => {}; } });
    await frames(3);
    // on foot (F), so that Uber and Eats offer what they offer on foot
    await ev(() => { const v = window.__NH.vehicle; if (v) { v.vel.set(0, 0, 0); v.controls.handbrake = 1; } });
    await key('KeyF');
    await until(() => window.__NH.mode === 'foot' && !window.__NH.people.seq.active, null, 240000).catch(() => {});
    const base = await ev(() => window.__NH.renderer.info.programs.length);
    // a photograph in the gallery and a post, so that Photos and Instagram show something
    await ev(() => {
        const g = window.__NH, c = document.createElement('canvas'); c.width = 256; c.height = 144;
        const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 144); gr.addColorStop(0, '#ff9a6b'); gr.addColorStop(1, '#3a1f6e'); x.fillStyle = gr; x.fillRect(0, 0, 256, 144);
        x.fillStyle = '#ffd27a'; x.beginPath(); x.arc(180, 60, 22, 0, 7); x.fill(); x.fillStyle = '#10142a'; x.fillRect(0, 110, 256, 34);
        const u = c.toDataURL('image/jpeg', 0.8);
        g.phone.photos.unshift({ big: u, small: u });
        g.phone.insta.post(g.phone.photos[0], 'Sunset from the pier');
        g.playTime += 200;
        g.phone.notify({ from: 'Dez', text: 'Meet me at the pier when you can.', quiet: true });
    });

    const looks = ['iphone', 'galaxy'];
    for (const look of looks) {
        await ev((l) => { const g = window.__NH; g.settings.phoneLook = l; g.phone.look.apply(); }, look);
        // the lock screen: its slide held for the picture (software rendering is slower than the slide)
        await ev(() => { const st = document.createElement('style'); st.id = 'hold-lock'; st.textContent = '#phone.ph2 #ph-lock.go { animation-play-state: paused !important; }'; document.head.appendChild(st); });
        await key('KeyT');
        await until(() => window.__NH.phone.isOpen);
        const lockEl = await page.$('#ph-body'); await lockEl.screenshot({ path: path.join(shotDir, `${look}_00_lock.png`) });
        await ev(() => document.getElementById('hold-lock').remove());
        await snap(`${look}_01_home`);
        const home = await ev(() => {
            const ph = window.__NH.phone, root = document.getElementById('phone');
            const grid = document.querySelectorAll('.ph-grid .ph-tile'), dock = document.querySelectorAll('.ph-dock .ph-tile');
            const cols = getComputedStyle(document.querySelector('.ph-grid')).gridTemplateColumns.split(' ').length;
            const icons = [...document.querySelectorAll('.ph-tile .ph-appico')].map((i) => ({ svg: !!i.querySelector('svg'), img: !!i.querySelector('img') }));
            return { cls: root.className, look: ph.look.id, grid: grid.length, dock: dock.length, cols, icons: icons.length, svg: icons.filter((i) => i.svg).length, img: icons.filter((i) => i.img).length, names: [...document.querySelectorAll('.ph-tile .ph-name')].map((n) => n.textContent), lockGone: document.getElementById('ph-lock').classList.contains('gone') };
        });
        log(`${look} home: ${JSON.stringify(home)}`);
        check(home.cls.includes(`look-${look}`) && home.look === look, `${look}: the handset has the look's class (${home.cls})`);
        check(home.cols === 4 && home.dock === 4 && home.grid >= 14, `${look}: a grid four across (${home.cols}), a dock of four (${home.dock}), ${home.grid} apps in the grid`);
        check(home.icons === home.svg && home.img === 0, `${look}: every icon is our own line drawing (${home.svg} of ${home.icons} inline SVG, ${home.img} pictures)`);
        for (const n of ['Phone', 'Messages', 'Maps', 'Uber', 'Uber Eats', 'Instagram', 'Camera', 'Photos', 'Spotify', 'Cash App', 'Zillow', 'Carvana', 'Find My', 'Weather', 'Clock', 'Settings', 'Stats']) check(home.names.includes(n), `${look}: "${n}" on the home screen`);
        check(home.lockGone, `${look}: the lock screen slid away`);
        // every app, from the home screen's items
        const ids = await ev(() => window.__NH.phone.items.map((t) => t.dataset.app));
        let n = 2;
        for (const id of ids) {
            if (id === 'wardrobe') continue;          // (the clothing piece's screen, not the phone's)
            await ev((x) => { const ph = window.__NH.phone; while (ph.stack.length > 1) ph.back(); const i = ph.items.findIndex((t) => t.dataset.app === x); ph.focus(i, true); }, id);
            await key('Enter');
            const st = await ev(() => { const ph = window.__NH.phone; return { app: ph.view && ph.view.app, depth: ph.stack.length, title: document.getElementById('ph-title').textContent, text: document.getElementById('ph-screen').textContent.length, items: ph.items.length }; });
            check(st.depth === 2 && st.app === id && st.title && st.text > 15, `${look}: ${id} opens with its title "${st.title}" (${st.text} characters, ${st.items} items)`);
            await snap(`${look}_${String(n++).padStart(2, '0')}_${id}`);
            await key('Backspace');
        }
        // a screen on top of an app (Settings > Wallpaper) and the banner
        await ev(() => window.__NH.phone.openApp('settings'));
        await ev(() => { const ph = window.__NH.phone; const i = ph.items.findIndex((t) => t.dataset.act === 'wall'); ph.focus(i, true); });
        await key('Enter');
        await ev(() => window.__NH.phone.notify({ from: 'Lena', text: 'Are you coming tonight? The club opens at ten.' }));
        await page.waitForTimeout(500);
        const b = await page.$('#ph-body'); await b.screenshot({ path: path.join(shotDir, `${look}_${String(n++).padStart(2, '0')}_wallpaper_banner.png`) });
        const ban = await ev(() => ({ on: document.getElementById('ph-banner').classList.contains('go'), text: document.getElementById('ph-banner').textContent, banners: window.__NH.phone.look.banners }));
        check(ban.banners >= 1 && /Lena/.test(ban.text), `${look}: a message while the phone is out drops a banner (it may have slid away already under software rendering: ${JSON.stringify(ban)})`);
        await key('Backspace'); await key('Backspace'); await key('Backspace');
        await until(() => !window.__NH.phone.isOpen).catch(() => {});
        if (await ev(() => window.__NH.phone.isOpen)) await key('KeyT');
        await until(() => !window.__NH.phone.isOpen);
    }

    // the look from the phone's own Settings app, with the keyboard
    await ev(() => { const g = window.__NH; g.settings.phoneLook = 'iphone'; g.phone.look.apply(); });
    await key('KeyT'); await until(() => window.__NH.phone.isOpen);
    await ev(() => window.__NH.phone.openApp('settings'));
    await ev(() => { const ph = window.__NH.phone; const i = ph.items.findIndex((t) => t.dataset.look === 'galaxy'); ph.focus(i, true); });
    await key('Enter');
    const viaApp = await ev(() => { const g = window.__NH; let saved = null; try { saved = JSON.parse(localStorage.getItem('sbs.settings.v1') || localStorage.getItem(Object.keys(localStorage).find((k) => /settings/.test(k)) || '') || '{}').phoneLook; } catch (e) { saved = null; } return { look: g.settings.phoneLook, cls: document.getElementById('phone').className, model: document.querySelector('.ph-card .ph-big') ? document.querySelector('.ph-card .ph-big').textContent : '', saved, w: (() => { const p = g.phone.mesh.geometry.attributes.position; let lo = 1e9, hi = -1e9; for (let i = 0; i < p.count; i++) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)); } return +(hi - lo).toFixed(3); })() }; });
    log(`settings app: ${JSON.stringify(viaApp)}`);
    check(viaApp.look === 'galaxy' && viaApp.cls.includes('look-galaxy') && viaApp.model === 'Galaxy S25', `the phone's Settings app changes the look to Galaxy S25 (${JSON.stringify(viaApp)})`);
    check(viaApp.saved === 'galaxy', `the look is kept with the game's settings (${viaApp.saved})`);
    check(viaApp.w >= 0.157, `the handset in the hand takes the Galaxy's taller shape (${viaApp.w} m)`);
    await key('KeyT'); await until(() => !window.__NH.phone.isOpen);
    // and from the game's settings (the select in Interface)
    const viaGame = await ev(() => {
        const g = window.__NH, sel = [...document.querySelectorAll('#settingsform select')].find((s) => [...s.options].some((o) => o.value === 'iphone'));
        if (!sel) return { found: false };
        sel.value = 'iphone'; sel.dispatchEvent(new Event('change'));
        return { found: true, look: g.settings.phoneLook, cls: document.getElementById('phone').className, label: sel.previousElementSibling ? sel.previousElementSibling.textContent : '' };
    });
    check(viaGame.found && viaGame.look === 'iphone' && viaGame.cls.includes('look-iphone'), `the game's settings change the look back to iPhone (${JSON.stringify(viaGame)})`);
    // put away: the screen is empty, no new shader program
    await frames(3);
    const away = await ev(() => ({ html: document.getElementById('ph-screen').textContent.length, hidden: document.getElementById('phone').classList.contains('hidden'), programs: window.__NH.renderer.info.programs.length }));
    check(away.hidden && away.html === 0, `put away, the phone is hidden and its screen emptied (${JSON.stringify(away)})`);
    check(away.programs <= base, `no new shader programs from the phone (${base} before, ${away.programs} after)`);
} catch (e) {
    problems.push(`test error: ${e.stack || e}`);
} finally {
    await browser.close();
    clearTimeout(deadline);
}
console.log(problems.length ? `\n[phone_look] ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}` : '\n[phone_look] all checks passed');
process.exit(problems.length ? 1 : 0);
