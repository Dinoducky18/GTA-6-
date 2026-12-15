// The phone, worked the way a player works it: real key presses, real clicks, a stand-in
// gamepad. Every screen is photographed (web/test/shots/wip_phone_*.png: look at them).
//
//   node web/build.mjs --lite && NH_HTML=web/dist/SBS-SandboxSimulator-lite.html node web/test/phone.mjs [part ...]
//
// Parts (all of them when none is named): screens, messages, contacts, services, cab,
// camera, radio, close, pad, save, cost.
//
// What it checks: T takes the phone out in a car and on foot and puts it away; arrows,
// WASD, Enter, Backspace, the mouse and the gamepad work it; Esc, Backspace on the home
// screen, being hurt and a refusal behave as the README says; every app shows what it
// should and does what it says (waypoints, calls, the cab from the kerb to the fare and
// the ride, the mechanic, the ambulance, photographs, the radio on foot, Save now);
// messages arrive with a badge, a toast and a buzz; the phone is in the character's hand
// while it is out; the state is saved under `phone` and a save without it loads; nothing
// is compiled and little is drawn or computed because of it.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { usd } from '../src/game/prices.js';     // (round 31: 2026 dollars)

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : path.resolve(here, '..', 'dist', 'SBS-SandboxSimulator-lite.html');
if (!fs.existsSync(html)) { console.error(`${html} is missing: run node web/build.mjs --lite first`); process.exit(2); }
const shotDir = path.resolve(here, 'shots');
fs.mkdirSync(shotDir, { recursive: true });
const ALL = ['screens', 'messages', 'contacts', 'services', 'cab', 'camera', 'radio', 'apps', 'close', 'pad', 'save', 'cost'];
const parts = process.argv.slice(2).filter((a) => ALL.includes(a));
const run = (p) => !parts.length || parts.includes(p);

const problems = [];
const check = (ok, what) => { if (!ok) { problems.push(what); console.log(`  FAILED: ${what}`); } return ok; };
const log = (s) => console.log(`[phone] ${s}`);

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, acceptDownloads: true });
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|pointer lock|PointerLock/i.test(m.text())) console.log(`  console error: ${m.text().slice(0, 200)}`); });
const ev = (fn, arg) => page.evaluate(fn, arg);
// (the game runs without drawing between the pictures: software rendering is a frame or two a
// second, and the checks wait on the game, not on the clock)
let drawing = false;
const draw = async (on) => { if (on === drawing) return; drawing = on; await page.evaluate((v) => { window.__NH.noDraw = !v; }, on); };
const pic = async (name) => {
    const was = drawing;
    await draw(true);
    const f0 = await page.evaluate(() => window.__NH.stats.frames);
    await page.waitForFunction((f) => window.__NH.stats.frames >= f, f0 + 3, { timeout: 180000 });
    await page.screenshot({ path: path.join(shotDir, `wip_phone_${name}.png`) });
    await draw(was);
};
const until = (fn, arg, timeout = 180000) => page.waitForFunction(fn, arg, { timeout });
const frames = async (n = 2) => { const f0 = await ev(() => window.__NH.stats.frames); await until((f) => window.__NH.stats.frames >= f, f0 + n); };
const key = async (code, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(code); } };
const isOpen = () => ev(() => window.__NH.phone.isOpen);
const state = () => ev(() => { const ph = window.__NH.phone, v = ph.view; return { open: ph.isOpen, title: document.getElementById('ph-title').textContent, depth: ph.stack.length, sel: v ? v.sel : -1, items: ph.items.length, hidden: document.getElementById('phone').classList.contains('hidden') }; });
// (out, and slid all the way up: a pointer aimed at a row while the phone is still sliding would miss it)
const settled = () => until(() => window.__NH.phone.isOpen && document.getElementById('phone').getAnimations().every((a) => a.playState !== 'running'), null, 30000).catch(() => {});
const takeOut = async () => { if (await isOpen()) return; await key('KeyT'); await until(() => window.__NH.phone.isOpen); };
const putAway = async () => { if (!(await isOpen())) return; await key('KeyT'); await until(() => !window.__NH.phone.isOpen); };
// from the home screen (highlight on the first app) to app number i with the arrows, then Enter
const openApp = async (id) => {
    await putAway(); await takeOut();
    // (the home screen's own order: four across, the grid then the dock; phone/icons.js)
    const i = await ev((x) => window.__NH.phone.items.findIndex((t) => t.dataset.app === x), id);
    await key('ArrowDown', Math.floor(i / 4)); await key('ArrowRight', i % 4);
    await key('Enter');
    await until((x) => { const ph = window.__NH.phone; return ph.view && ph.view.app === x && ph.stack.length === 2; }, id, 20000);
};
// (tests wait on the game, not the clock: software rendering runs at a few frames a second)
const fast = (on) => draw(!on && wantDraw);
let wantDraw = false;
// on foot, somewhere quiet near where the game began (out of the car the real way: F)
const onFoot = async () => {
    if (await ev(() => window.__NH.mode === 'foot')) return;
    await putAway();
    await ev(() => { const g = window.__NH, v = g.vehicle; if (v) { v.vel.set(0, 0, 0); v.controls.handbrake = 1; } });
    await frames(2);
    await key('KeyF');
    await until(() => window.__NH.mode === 'foot' && !window.__NH.people.seq.active, null, 240000);
};

try {
    await page.goto(pathToFileURL(html).href);
    await until(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, 400000);
    const base = await ev(() => { const g = window.__NH; return { programs: g.renderer.info.programs.length }; });
    await page.click('#btn-play', { force: true, timeout: 120000 });
    await until(() => window.__NH.state === 'playing');
    await ev(() => { const g = window.__NH; g.settings.autosave = 0; if (g.police) g.police.wanted = 0; g.hour = 13; });
    await frames(3);
    drawing = true; await draw(false);
    const start = await ev(() => { const g = window.__NH; return { phone: !!g.phone, apps: g.phone.apps.map((a) => a.id), programs: g.renderer.info.programs.length, mode: g.mode, calls: g.renderer.info.render.calls, hidden: document.getElementById('phone').classList.contains('hidden') }; });
    log(`started: ${JSON.stringify(start)}`);
    // (street: the Street app of the street events, SBS r11)
    // (round 11: the business empire's own app, 'business', may come before or after 'property')
    check(start.phone && /^map,contacts,messages,jobs,weather,bank,camera,radio,stats,uber,ubereats,instagram,photos,zillow,carvana,findmy,clock,settings(,photomode|,crew|,grand|,story|,business|,property|,street|,flights|,sidejobs|,landlord)*(,wardrobe|,style)?$/.test(start.apps.filter((a) => a !== 'feed').join()), `the eighteen apps are not there (${start.apps})`);
    check(start.hidden, 'the phone is on screen before T is pressed');

    // ------------------------------------------------------------------ every screen, in a car
    if (run('screens')) {
        check(start.mode === 'drive', 'the game did not start in the car');
        await key('KeyT');
        await until(() => window.__NH.phone.isOpen);
        await frames(4);
        let s = await state();
        const car = await ev(() => { const g = window.__NH, ph = g.phone; return { k: ph.k, held: g.people.playerFig.held === ph.mesh, vis: ph.mesh.visible, lock: !!document.pointerLockElement, state: g.state }; });
        log(`T in the car: ${JSON.stringify(s)} ${JSON.stringify(car)}`);
        check(s.open && !s.hidden && s.depth === 1 && s.items >= 18 && s.items <= 32, `T did not show the home screen with eighteen apps (${JSON.stringify(s)})`);
        check(car.k > 0.3 && car.state === 'playing', `the world is not running slower under the phone (k ${car.k}, ${car.state})`);
        check(car.held && car.vis, `the driver is not holding the phone (held ${car.held}, drawn ${car.vis})`);
        await pic('01_home_car');
        // the arrows and WASD move the highlight over the grid
        await key('ArrowRight'); await key('ArrowDown'); s = await state();
        check(s.sel === 5, `Right and Down did not move the highlight to the sixth app (${s.sel})`);
        await key('KeyA'); await key('KeyW'); s = await state();
        check(s.sel === 0, `A and W did not move it back (${s.sel})`);
        // every app opens with Enter and shows something; Backspace goes back
        const names = { map: 'Maps', contacts: 'Phone', messages: 'Messages', jobs: 'Jobs', weather: 'Weather', bank: 'Cash App', camera: 'Camera', radio: 'Spotify', stats: 'Stats', uber: 'Uber', ubereats: 'Uber Eats', instagram: 'Instagram', photos: 'Photos', zillow: 'Zillow', carvana: 'Carvana', findmy: 'Find My', clock: 'Clock', settings: 'Settings' };
        let n = 2;
        for (const id of start.apps) {
            if (id === 'property' || id === 'wardrobe' || id === 'style' || id === 'photomode') continue;      // (Zillow covers the properties piece's app; the wardrobe is another piece's screen)
            await openApp(id);
            await frames(2);
            s = await state();
            const text = await ev(() => document.getElementById('ph-screen').textContent.length);
            check((names[id] ? s.title === names[id] : !!s.title) && text > 20,   // (an app another piece added: any title)
                `${id}: the screen is empty or has the wrong title ("${s.title}", ${text} characters)`);
            await pic(`${String(n++).padStart(2, '0')}_${id}`);
            await key('Backspace'); s = await state();
            check(s.open && s.depth === 1, `${id}: Backspace did not go back to the home screen (${JSON.stringify(s)})`);
        }
        // Map: the nearest of each kind; Enter sets the waypoint there
        await openApp('map');
        const mp = await ev(() => { const ph = window.__NH.phone; return { rows: ph.items.length, names: ph.items.map((r) => r.tEl.textContent) }; });   // (all rows: the Keys and the Everglades added kinds)
        log(`map: ${mp.rows} kinds: ${mp.names.join(', ')}`);
        check(mp.rows >= 12 && ['Gun shop', 'Hospital', 'Body shop', 'Garage', 'Car dealer'].every((k) => mp.names.includes(k)), `the map does not list the kinds of place (${mp.names.join(', ')})`);
        // Up from the first row goes round to the last one, and the list scrolls to it
        await key('ArrowUp');
        const last = await ev(() => { const ph = window.__NH.phone, it = ph.items[ph.view.sel].getBoundingClientRect(), sc = document.getElementById('ph-screen').getBoundingClientRect(); return { sel: ph.view.sel, n: ph.items.length, inside: it.top >= sc.top - 1 && it.bottom <= sc.bottom + 1, pageY: window.scrollY, top: document.getElementById('app').getBoundingClientRect().top }; });
        check(last.sel === last.n - 1 && last.inside && last.pageY === 0 && last.top === 0, `the list did not scroll to the highlighted row, or the page moved (${JSON.stringify(last)})`);
        await key('ArrowDown');
        const gi = mp.names.indexOf('Gun shop');
        await key('ArrowDown', gi); await key('Enter');
        const wp = await ev(() => { const g = window.__NH, w = g.nav.waypoint, p = g.phone.picked; return { w: w ? { x: w.x, z: w.z, label: w.label } : null, p }; });
        log(`map: Enter on Gun shop: ${JSON.stringify(wp)}`);
        check(wp.w && wp.p && wp.p.app === 'map' && Math.hypot(wp.w.x - wp.p.x, wp.w.z - wp.p.z) < 1 && /Harbor Arms/.test(wp.w.label), `choosing a place did not set the waypoint there (${JSON.stringify(wp)})`);
        await pic('11_map_set');
        // Jobs: the same with the mouse wheel and a click
        await openApp('jobs');
        const jb = await ev(() => { const ph = window.__NH.phone; return { rows: ph.items.length, names: ph.items.map((r) => r.tEl.textContent), subs: ph.items.slice(0, 3).map((r) => r.sEl.textContent) }; });
        log(`jobs: ${jb.rows} kinds: ${jb.names.join(', ')}`);
        check(jb.rows >= 15 && jb.names.includes('Taxi rank') && jb.names.includes('Street race'), `the jobs list is short (${jb.names.join(', ')})`);
        await until(() => !document.pointerLockElement, null, 20000).catch(() => {});
        check(!(await ev(() => !!document.pointerLockElement)), 'the mouse is still captured while the phone is out');
        await settled();
        const box = await ev(() => { const r = window.__NH.phone.items[2].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        await page.mouse.move(box.x, box.y);
        await page.mouse.click(box.x, box.y);
        const jw = await ev(() => { const g = window.__NH, w = g.nav.waypoint, p = g.phone.picked; return { sel: g.phone.view.sel, w: w ? { x: w.x, z: w.z, label: w.label } : null, p, state: g.state, open: g.phone.isOpen }; });
        log(`jobs: a click on the third row: ${JSON.stringify(jw)}`);
        check(jw.open && jw.state === 'playing' && jw.sel === 2 && jw.p && jw.p.app === 'jobs' && jw.w && Math.hypot(jw.w.x - jw.p.x, jw.w.z - jw.p.z) < 1, `a click on a job did not set the waypoint (${JSON.stringify(jw)})`);
        await page.mouse.wheel(0, 120);
        await frames(3);
        s = await state();
        check(s.sel === 3, `the mouse wheel did not move the highlight (${s.sel})`);
        await pic('12_jobs_click');
        // Weather: three counties, six hours each, one run of the simulation for all of it
        await openApp('weather');
        await frames(6);
        const wx = await ev(() => { const ph = window.__NH.phone; return { runs: ph.wxRuns, blocks: [...document.querySelectorAll('.ph-wx')].map((b) => ({ name: b.querySelector('.ph-head').textContent, now: b.querySelector('.ph-wxnow span').textContent, hours: b.querySelectorAll('.ph-wxrow span').length })) }; });
        log(`weather: ${JSON.stringify(wx)}`);
        check(wx.blocks.length >= 3 &&   /* (the Keys added Monroe County) */ wx.blocks.every((b) => b.hours === 6 && /°C/.test(b.now)) && wx.blocks.some((b) => /you are here/.test(b.name)), `the weather does not show three counties with six hours each (${JSON.stringify(wx.blocks)})`);
        // Bank: a sum in shows up within a second
        await openApp('bank');
        await ev(() => { window.__NH.money += 137; });
        await until(() => /\+\$137/.test(document.getElementById('ph-screen').textContent), null, 60000).catch(() => {});
        const bk = await ev(() => ({ text: document.getElementById('ph-screen').textContent.slice(0, 400), ledger: window.__NH.phone.ledger.slice(0, 2) }));
        log(`bank: ${JSON.stringify(bk)}`);
        check(/\+\$137/.test(bk.text) && bk.ledger[0] && bk.ledger[0].d === 137, `money received is not in the bank's list (${JSON.stringify(bk)})`);
        await pic('13_bank_in');
        // T puts it away; the hand is empty again
        await key('KeyT');
        await until(() => !window.__NH.phone.isOpen);
        await until(() => document.getElementById('phone').classList.contains('hidden'), null, 20000).catch(() => {});
        await frames(6);
        const away = await ev(() => { const g = window.__NH, ph = g.phone; return { hidden: document.getElementById('phone').classList.contains('hidden'), held: g.people.playerFig.held === ph.mesh, vis: ph.mesh.visible, k: ph.k, state: g.state }; });
        log(`T again: ${JSON.stringify(away)}`);
        check(away.hidden && !away.held && !away.vis && away.state === 'playing', `the phone did not go away on T (${JSON.stringify(away)})`);
    }

    // ------------------------------------------------------------------ messages
    if (run('messages')) {
        await putAway();
        const b0 = await ev(() => { const g = window.__NH, ph = g.phone; ph.buzzed = 0; ph.notify({ from: 'Test Desk', text: 'A parcel is waiting for you at the depot on the corner.', wp: { x: 120, z: 480, label: 'The depot' } }); return { unread: ph.unread(), buzzed: ph.buzzed, badge: document.getElementById('phonebadge').textContent, badgeHidden: document.getElementById('phonebadge').classList.contains('hidden'), toast: [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | ') }; });
        log(`a message: ${JSON.stringify(b0)}`);
        check(b0.unread >= 1 && b0.buzzed === 1 && !b0.badgeHidden && /new message/.test(b0.badge) && /Test Desk/.test(b0.toast), `a message did not arrive with a badge, a toast and a buzz (${JSON.stringify(b0)})`);
        await frames(3);
        await pic('20_message_toast');
        await takeOut();
        const tile = await ev(() => { const t = document.querySelector('.ph-tile[data-app="messages"] .ph-badge'); return t ? t.textContent : ''; });
        check(Number(tile) >= 1, `the Messages icon has no unread count ("${tile}")`);
        await pic('21_home_badge');
        await openApp('messages');
        await key('Enter');
        await until(() => window.__NH.phone.stack.length === 3);
        const rd = await ev(() => { const ph = window.__NH.phone; return { title: document.getElementById('ph-title').textContent, text: document.querySelector('.ph-text').textContent, read: ph.messages.find((m) => m.from === 'Test Desk').read, rows: ph.items.map((r) => r.tEl.textContent) }; });
        log(`opened: ${JSON.stringify(rd)}`);
        check(rd.title === 'Test Desk' && /parcel/.test(rd.text) && rd.read && rd.rows[0] === 'Set the waypoint', `opening a message did not show it and mark it read (${JSON.stringify(rd)})`);
        await pic('22_message_open');
        await key('Enter');
        const mw = await ev(() => { const g = window.__NH, w = g.nav.waypoint; return { w: w ? { x: w.x, z: w.z, label: w.label } : null, depth: g.phone.stack.length }; });
        check(mw.w && mw.w.label === 'The depot' && Math.abs(mw.w.x - 120) < 1 && mw.depth === 2, `the message's waypoint was not set (${JSON.stringify(mw)})`);
        await putAway();
        // the first mission writes by itself (a text from whoever gives it, with the way there)
        await fast(true);
        await until(() => window.__NH.phone.messages.some((m) => m.kind === 'job'), null, 240000).catch(() => {});
        await fast(false);
        const job = await ev(() => { const g = window.__NH, m = g.phone.messages.find((x) => x.kind === 'job'), at = g.missions.info('prologue').start; return { m, at, told: Object.keys(g.phone.told) }; });
        log(`the first mission's text: ${JSON.stringify(job)}`);
        check(job.m && /Odile/.test(job.m.from) && /Four Strangers/.test(job.m.text) && job.m.wp && Math.hypot(job.m.wp.x - job.at.x, job.m.wp.z - job.at.z) < 2, `the open mission did not announce itself with a waypoint (${JSON.stringify(job)})`);
        // a tip about something near by
        const tip = await ev(() => { const g = window.__NH, ok = g.phone.feed.tip(), m = g.phone.messages.find((x) => x.kind === 'tip'); return { ok, m }; });
        log(`a tip: ${JSON.stringify(tip)}`);
        check(tip.ok && tip.m && /^(Meridian|Miami) Life$/.test(tip.m.from) && tip.m.wp, `no tip about something to do near by (${JSON.stringify(tip)})`);
        await takeOut(); await openApp('messages'); await frames(2);
        await pic('23_inbox');
        await putAway();
    }

    // ------------------------------------------------------------------ contacts: the other three
    if (run('contacts')) {
        await onFoot();
        await frames(3);
        await openApp('contacts');
        const ct = await ev(() => window.__NH.phone.items.map((r) => r.dataset.contact));
        log(`contacts: ${ct.join(', ')}`);
        check(ct.slice(0, 6).join() === 'dez,lena,tomas,cab,mechanic,ambulance',   // (other pieces may add contacts after these)
              `the contacts are not the other three and the three services (${ct})`);
        await key('Enter');                       // Dez
        await until(() => window.__NH.phone.stack.length === 3);
        await pic('30_contact_dez');
        await key('Enter');                       // Call
        await frames(4);
        const call = await ev(() => { const g = window.__NH, ph = g.phone, sp = g.audio && g.audio.speech; return { said: ph.said, sub: document.getElementById('subs') ? document.getElementById('subs').textContent : '', calls: ph.calls.slice(0, 2), callT: ph.callT, talking: sp ? !!(sp.talking || sp.q.length) : null, upper: g.people.playerAnim.upper ? g.people.playerAnim.upper.name : null, held: g.people.playerFig.held === ph.mesh, vis: ph.mesh.visible }; });
        log(`a call to Dez: ${JSON.stringify(call)}`);
        check(call.said && call.said.length > 8 && call.sub.includes(call.said.slice(0, 12)) && call.calls[0] && /Dez/.test(call.calls[0].name) && call.callT > 1, `calling Dez said nothing or was not logged (${JSON.stringify(call)})`);
        check(call.sub.includes(call.said.slice(0, 20)), `the call has no subtitle ("${call.sub}")`);
        check(call.upper === 'phone' && call.held, `on foot the phone is not at the ear during a call (${call.upper}, held ${call.held})`);
        await pic('31_call');
        await key('ArrowDown'); await key('Enter');     // Set the waypoint to where Dez is
        const dw = await ev(() => { const g = window.__NH, w = g.nav.waypoint, a = g.roster.chars[1].away; return { w: w ? w.label : null, d: w ? Math.hypot(w.x - a.x, w.z - a.z) : -1 }; });
        check(dw.w === 'Dez Okafor' && dw.d < 5, `the way to Dez was not set (${JSON.stringify(dw)})`);
        await key('Backspace'); await frames(2);
        const log2 = await ev(() => document.getElementById('ph-screen').textContent);
        check(/Recent calls/.test(log2) && /Dez Okafor/.test(log2.split('Recent calls')[1] || ''), 'the call is not in the list of recent calls');
        await pic('32_contacts_log');
        // on foot the character holds the phone, and it is drawn
        await ev(() => { window.__NH.phone.callT = 0; });
        await frames(6);
        const hand = await ev(() => { const g = window.__NH, ph = g.phone, fig = g.people.playerFig; const h = fig.handPos('R', new (ph.mesh.position.constructor)()); return { held: fig.held === ph.mesh, vis: ph.mesh.visible, d: h.distanceTo(ph.mesh.position), upper: g.people.playerAnim.upper ? g.people.playerAnim.upper.name : null, armed: g.weapons.armed() }; });
        log(`in the hand on foot: ${JSON.stringify(hand)}`);
        check(hand.held && hand.vis && hand.d < 0.02 && hand.upper === 'text' && !hand.armed, `on foot the phone is not in the hand (${JSON.stringify(hand)})`);
        await putAway();
    }

    // ------------------------------------------------------------------ the mechanic and the ambulance
    if (run('services')) {
        await onFoot();
        // a walk away from the car first (put there: the walk itself is not what is tested)
        const far = await ev(() => {
            const g = window.__NH, c = g.ownCar.group.position, plan = g.world.plan;
            let best = null;
            for (let a = 0; a < 6.28 && !best; a += 0.5) { const nr = plan.nearestRoad(c.x + Math.sin(a) * 160, c.z + Math.cos(a) * 160, 80); if (nr && Math.hypot(nr.x - c.x, nr.z - c.z) > 100) best = g.activities.kerbSpot(nr.x, nr.z); }
            const x = best.x - Math.cos(best.yaw) * 2.5, z = best.z + Math.sin(best.yaw) * 2.5;
            g.player.place(x, g.world.groundAt(x, z, 500), z, best.yaw);
            g.money = 1000; g.weapons.health = 40;
            return { d: Math.hypot(c.x - x, c.z - z) };
        });
        await frames(4);
        // (money is compared with what it was: something found on the way pays too)
        const sum = () => ev(() => { const g = window.__NH; return { money: g.money, n: g.phone.ledger.length, health: g.weapons.health }; });
        const paid = (a, b, d) => b.money - a.money === d || b.money - a.money === d + 100 || b.money - a.money === d + 250;
        const s0 = await sum();
        await openApp('contacts');
        await key('ArrowDown', 4); await key('Enter');      // Kerbside Recovery
        await until(() => !window.__NH.phone.isOpen, null, 30000).catch(() => {});
        const m0 = await ev(() => ({ why: window.__NH.phone.refusedService, jobs: window.__NH.phone.svc.jobs.length, toast: [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | ') }));
        log(`the mechanic, ${Math.round(far.d)} m from the car: ${JSON.stringify(m0)}`);
        check(!m0.why && m0.jobs === 1 && /Kerbside Recovery/.test(m0.toast), `the mechanic did not take the call (${JSON.stringify(m0)})`);
        await fast(true);
        await until(() => window.__NH.phone.svc.brought === 1, null, 240000).catch(() => {});
        await fast(false);
        await frames(4);
        const m1 = await ev(() => { const g = window.__NH, c = g.ownCar.group.position, p = g.player.pos, ph = g.phone; return { d: Math.hypot(c.x - p.x, c.z - p.z), money: g.money, msg: ph.messages[0], led: ph.ledger[0] }; });
        log(`the car was brought: ${JSON.stringify(m1)}`);
        check(m1.d < 25 && paid(s0, m1, -115) && /Kerbside/.test(m1.msg.from) && m1.msg.kind === 'receipt' && m1.led.d === -115 && /Kerbside/.test(m1.led.why), `the mechanic did not bring the car for $115 (round 31: 2026 dollars) with a receipt (${JSON.stringify(m1)})`);
        await pic('40_mechanic');
        // the ambulance: hurt, not wanted
        const s1 = await sum();
        await ev(() => { window.__NH.weapons.health = 40; window.__NH.weapons.lastHurt = window.__NH.realTime; });
        await openApp('contacts');
        await key('ArrowDown', 5); await key('Enter');
        await until(() => !window.__NH.phone.isOpen, null, 30000).catch(() => {});
        await fast(true);
        await until(() => window.__NH.phone.svc.healed === 1, null, 240000).catch(() => {});
        await fast(false);
        const a1 = await ev(() => { const g = window.__NH, ph = g.phone; return { health: g.weapons.health, money: g.money, msg: ph.messages[0].from, led: ph.ledger[0] }; });
        log(`the ambulance: ${JSON.stringify(a1)}`);
        check(a1.health === 100 && paid(s1, a1, -195) && /Ambulance|Fire Rescue/.test(a1.msg) && a1.led.d === -195, `the ambulance did not heal for $195 (${JSON.stringify(a1)})`);
        // not hurt, and wanted: refused with the reason on screen
        await openApp('contacts');
        await key('ArrowDown', 5); await key('Enter');
        await frames(2);
        const a2 = await ev(() => ({ why: window.__NH.phone.refusedService, msg: document.getElementById('msg').textContent, open: window.__NH.phone.isOpen }));
        check(/not hurt/.test(a2.why || '') && /not hurt/.test(a2.msg) && a2.open, `an ambulance for someone unhurt was not refused on screen (${JSON.stringify(a2)})`);
        await ev(() => { const g = window.__NH; g.weapons.health = 50; g.police.wanted = 1; });
        await key('Enter'); await frames(2);
        const a3 = await ev(() => { const g = window.__NH, r = { why: g.phone.refusedService, msg: document.getElementById('msg').textContent }; g.police.wanted = 0; g.weapons.health = 100; return r; });
        check(/police/.test(a3.why || '') && /police/.test(a3.msg), `an ambulance for a wanted character was not refused (${JSON.stringify(a3)})`);
        await putAway();
    }

    // ------------------------------------------------------------------ the cab
    if (run('cab')) {
        await onFoot();
        await ev(() => { const g = window.__NH; g.money = 1000; g.police.wanted = 0; g.nav.clear(); });
        await openApp('contacts');
        await key('ArrowDown', 3); await key('Enter');      // Harbor Cabs
        await until(() => !window.__NH.phone.isOpen, null, 30000).catch(() => {});
        const c0 = await ev(() => { const s = window.__NH.phone.svc; return { why: window.__NH.phone.refusedService, stage: s.cab ? s.cab.stage : null }; });
        log(`a cab called: ${JSON.stringify(c0)}`);
        check(!c0.why && c0.stage, `the cab did not take the call (${JSON.stringify(c0)})`);
        await fast(true);
        await until(() => { const s = window.__NH.phone.svc; return !s.cab || (s.cab.stage === 'wait' && s.cab.car.speed < 0.3); }, null, 400000).catch(() => {});
        await fast(false);
        // (walk up to it: put beside it, the walk is not what is tested)
        const c1 = await ev(() => {
            const g = window.__NH, s = g.phone.svc, cab = s.cab;
            if (!cab || !cab.car) return { stage: cab ? cab.stage : null };
            const c = cab.car.group.position, yaw = cab.car.yaw, x = c.x - Math.cos(yaw) * 2.6, z = c.z + Math.sin(yaw) * 2.6, p = g.player.pos;
            const d0 = Math.hypot(c.x - p.x, c.z - p.z);
            g.player.place(x, g.world.groundAt(x, z, 500), z, yaw);
            return { stage: cab.stage, t: Math.round(cab.t), d0: Math.round(d0), kind: cab.car.kind, speed: +cab.car.speed.toFixed(1), toKerb: Math.round(Math.hypot(c.x - cab.to.x, c.z - cab.to.z)) };
        });
        log(`the cab at the kerb: ${JSON.stringify(c1)}`);
        check(c1.stage === 'wait' && c1.kind === 'taxi', `no cab came to the kerb (${JSON.stringify(c1)})`);
        check(c1.d0 < 60, `the cab stopped ${c1.d0} m from the player`);
        await frames(4);
        const hint = await ev(() => document.getElementById('hint').textContent);
        check(/ride in the cab/.test(hint), `no prompt beside the cab ("${hint}")`);
        await pic('50_cab_waiting');
        await key('KeyE');
        await until(() => window.__NH.phone.isOpen && window.__NH.phone.svc.inCab, null, 60000).catch(() => {});
        await frames(3);
        let s = await state();
        const c2 = await ev(() => { const g = window.__NH; return { inCab: g.phone.svc.inCab, vis: g.player.visible, rows: g.phone.items.map((r) => r.tEl.textContent).slice(0, 8), armed: g.weapons.armed() }; });
        log(`E beside it: ${JSON.stringify(s)} ${JSON.stringify(c2)}`);
        check(s.open && s.title === 'Where to?' && c2.inCab && !c2.vis && c2.rows[0] === 'Pick a place on the big map', `E did not put the player in the cab with the phone asking where to (${JSON.stringify(s)} ${JSON.stringify(c2)})`);
        await pic('51_cab_where');
        // a place on the big map, with a real click
        await key('Enter');
        await until(() => window.__NH.state === 'paused', null, 60000);
        await frames(3);
        await pic('52_cab_map');
        const mapBox = await ev(() => { const r = document.getElementById('bigmap').getBoundingClientRect(); return { x: r.left + r.width * 0.26, y: r.top + r.height * 0.36 }; });      // (Sunset Hills: streets)
        await ev((b) => { const e = document.elementFromPoint(b.x, b.y); window.__hit = e ? e.id || e.className || e.tagName : null; }, mapBox);
        await page.mouse.click(mapBox.x, mapBox.y);
        await until(() => window.__NH.state === 'playing' && window.__NH.phone.isOpen && window.__NH.phone.stack.length === 3, null, 120000).catch(() => {});
        await frames(2);
        const c3 = await ev(() => { const g = window.__NH, ph = g.phone; return { state: g.state, title: document.getElementById('ph-title').textContent, rows: ph.items.map((r) => `${r.tEl.textContent} / ${r.sEl.textContent}`), text: document.querySelector('.ph-text') ? document.querySelector('.ph-text').textContent : '', wp: !!g.nav.waypoint, note: document.getElementById('pausenote').textContent, picking: ph.svc.picking, mine: !!ph.svc.unpick, stage: ph.svc.cab ? ph.svc.cab.stage : null, el: window.__hit }; });
        log(`a click on the map: ${JSON.stringify(c3)}`);
        check(c3.title === 'Fare' && /Ride there: \$\d+/.test(c3.rows[0] || '') && /Skip the ride: \$\d+/.test(c3.rows[1] || '') && /by road/.test(c3.text), `the click on the map did not come back with a fare (${JSON.stringify(c3)})`);
        check(!c3.wp, 'the click that chose the cab\'s destination also set the player\'s waypoint');
        await pic('53_cab_fare');
        const fare = Number((/\$([\d,]+)/.exec(c3.rows[0] || '') || [0, '0'])[1].replace(/,/g, ''));
        await key('Enter');                       // Ride there
        await until(() => { const s2 = window.__NH.phone.svc; return s2.cab && s2.cab.stage === 'ride'; }, null, 60000).catch(() => {});
        const r0 = await ev(() => { const g = window.__NH, c = g.phone.svc.cab; return { stage: c.stage, d: Math.hypot(c.dest.x - c.car.group.position.x, c.dest.z - c.car.group.position.z), open: g.phone.isOpen, money: g.money, obj: !!g.nav.objective }; });
        await fast(true);
        await until((d0) => { const g = window.__NH, c = g.phone.svc.cab; return !c || c.stage !== 'ride' || Math.hypot(c.dest.x - c.car.group.position.x, c.dest.z - c.car.group.position.z) < d0 - 60; }, r0.d, 400000).catch(() => {});
        await fast(false);
        await frames(4);
        const r1 = await ev(() => { const g = window.__NH, c = g.phone.svc.cab, p = g.player.pos, cp = c.car.group.position, cam = g.camera.position; return { stage: c.stage, d: Math.hypot(c.dest.x - cp.x, c.dest.z - cp.z), speed: +c.car.speed.toFixed(1), together: Math.hypot(p.x - cp.x, p.z - cp.z), cam: Math.hypot(cam.x - cp.x, cam.z - cp.z), hint: document.getElementById('hint').textContent, vis: g.player.visible, mode: g.mode, refusal: g.phone.refusal() }; });
        log(`the ride: ${JSON.stringify(r0)} -> ${JSON.stringify(r1)}`);
        check(r0.stage === 'ride' && !r0.open && r0.obj && r1.d < r0.d - 50 && r1.together < 1.5 && r1.cam < 25 && !r1.vis, `the cab is not driving the player towards the place (${JSON.stringify(r0)} -> ${JSON.stringify(r1)})`);
        check(/Space: skip the rest/.test(r1.hint) && /cab ride/.test(r1.refusal || ''), `the ride has no prompt, or the phone can be taken out in it ("${r1.hint}", ${r1.refusal})`);
        await pic('54_cab_ride');
        await key('Space');                       // skip the rest
        await fast(true);
        await until(() => { const s2 = window.__NH.phone.svc; return !s2.inCab && (!s2.cab || s2.cab.stage === 'leave'); }, null, 240000).catch(() => {});
        await fast(false);
        await frames(6);
        const r2 = await ev(() => { const g = window.__NH, ph = g.phone, s2 = ph.svc, p = g.player.pos, c = s2.cab; return { inCab: s2.inCab, vis: g.player.visible, mode: g.mode, toDest: c ? Math.hypot(c.dest.x - p.x, c.dest.z - p.z) : -1, money: g.money, msg: ph.messages[0], led: ph.ledger[0], noSwitch: g.noSwitch, obj: !!g.nav.objective, fade: document.getElementById('fade').style.opacity, y: p.y - g.world.groundAt(p.x, p.z, 500) }; });
        log(`skipped to the end: ${JSON.stringify(r2)} (fare shown ${fare})`);
        check(!r2.inCab && r2.vis && r2.mode === 'foot' && r2.toDest >= 0 && r2.toDest < 30 && Math.abs(r2.y) < 1.5, `the skipped ride did not end beside the cab at the place (${JSON.stringify(r2)})`);
        check(r2.money === 1000 - Math.round(fare * 1.5) && r2.led.d === -Math.round(fare * 1.5) && /Harbor Cabs/.test(r2.led.why) && /Harbor Cabs/.test(r2.msg.from) && /Receipt/.test(r2.msg.text), `the fare was not paid with a receipt (${JSON.stringify(r2)}, fare ${fare})`);
        check(!r2.noSwitch && !r2.obj && String(r2.fade) !== '1', `the ride left something behind (${JSON.stringify(r2)})`);
        await pic('55_cab_arrived');
        await ev(() => { window.__NH.phone.svc.reset(); });
    }

    // ------------------------------------------------------------------ the camera
    if (run('camera')) {
        await onFoot();
        await ev(() => { if (document.pointerLockElement) { window.__NH.input.releasing = true; document.exitPointerLock(); } });
        await openApp('camera');
        await key('Enter');                       // Take a photo
        await until(() => !!window.__NH.phone.cam);
        await frames(4);
        const v0 = await ev(() => { const g = window.__NH; return { hud: document.getElementById('hud').classList.contains('hidden'), body: getComputedStyle(document.getElementById('ph-body')).display, over: !document.getElementById('phonecam').classList.contains('hidden'), fov: g.camera.fov, rig: g.rig.mode, yaw: g.rig.yaw }; });
        log(`the viewfinder: ${JSON.stringify(v0)}`);
        check(v0.hud && v0.body === 'none' && v0.over && v0.rig === 1, `the viewfinder did not hide the HUD and the phone (${JSON.stringify(v0)})`);
        // free look with the mouse, zoom with the wheel and with W
        await page.mouse.move(480, 240); await page.mouse.move(600, 240, { steps: 6 });
        await frames(4);
        await page.mouse.wheel(0, -120); await frames(3);
        await key('KeyW'); await frames(4);
        const v1 = await ev(() => { const g = window.__NH; return { fov: g.camera.fov, zoom: g.phone.cam.zoom, yaw: g.rig.yaw }; });
        log(`look and zoom: ${JSON.stringify(v1)}`);
        check(Math.abs(v1.yaw - v0.yaw) > 0.05, `the mouse does not look round in the viewfinder (${v0.yaw} -> ${v1.yaw})`);
        check(v1.zoom > 1.5 && v1.fov < 45, `the wheel and W do not zoom (${JSON.stringify(v1)})`);
        await pic('60_viewfinder');
        await key('Enter');
        await until(() => window.__NH.phone.photos.length === 1, null, 60000).catch(() => {});
        // a selfie: F turns the lens to the face; a click takes it
        await key('KeyF'); await frames(5);
        const v2 = await ev(() => { const g = window.__NH, fig = g.people.playerFig, h = fig.headPos(g.camera.position.clone()), c = g.camera.position, d = g.camera.getWorldDirection(c.clone()); const to = h.clone().sub(c).normalize(); return { selfie: g.phone.cam.selfie, dist: h.distanceTo(c), facing: d.dot(to), ghost: fig.ghost, vis: fig.visible, mesh: g.phone.mesh.visible, front: Math.cos(g.player.yaw) * (c.z - h.z) + Math.sin(g.player.yaw) * (c.x - h.x) }; });
        log(`selfie: ${JSON.stringify(v2)}`);
        check(v2.selfie && v2.dist < 1.2 && v2.facing > 0.95 && !v2.ghost && v2.front > 0.3, `the selfie does not look at the character's face from the front (${JSON.stringify(v2)})`);
        await pic('61_selfie');
        await page.mouse.click(480, 270);
        await until(() => window.__NH.phone.photos.length === 2, null, 60000).catch(() => {});
        const ph = await ev(() => { const p = window.__NH.phone.photos; return { n: p.length, big: p.map((x) => x.big.length), small: p.map((x) => x.small.length), jpeg: p.every((x) => x.big.startsWith('data:image/jpeg')), state: window.__NH.state }; });
        log(`photographs: ${JSON.stringify(ph)}`);
        check(ph.n === 2 && ph.jpeg && ph.big.every((b) => b > 8000) && ph.small.every((b) => b > 1500 && b < 30000) && ph.state === 'playing', `Enter and a click did not take two photographs (${JSON.stringify(ph)})`);
        // the photograph is a picture of the world, not a black frame
        const lum = await ev(async () => { const img = new Image(); img.src = window.__NH.phone.photos[1].big; await img.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; let s = 0, lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; lo = Math.min(lo, l); hi = Math.max(hi, l); } return { mean: s / (d.length / 4), lo, hi }; });
        log(`the first photograph's brightness: ${JSON.stringify(lum)}`);
        check(lum.mean > 12 && lum.hi - lum.lo > 30, `the photograph is blank (${JSON.stringify(lum)})`);
        await key('Backspace');
        await until(() => !window.__NH.phone.cam);
        await frames(4);
        const v3 = await ev(() => { const g = window.__NH; return { hud: document.getElementById('hud').classList.contains('hidden'), fov: g.camera.fov, rows: g.phone.items.length, rig: g.rig.mode, body: getComputedStyle(document.getElementById('ph-body')).display }; });
        check(!v3.hud && Math.abs(v3.fov - 62) < 3 && v3.rows === 4 && v3.rig === 0 && v3.body !== 'none', `leaving the viewfinder did not restore the view and show the gallery (${JSON.stringify(v3)})`);
        await pic('62_gallery');
        await key('ArrowDown', 2); await key('Enter');
        await until(() => window.__NH.phone.stack.length === 3);
        await frames(2);
        await pic('63_photo');
        const dl = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
        await key('Enter');                       // Download
        const d = await dl;
        log(`download: ${d ? d.suggestedFilename() : 'none'}`);
        check(d && /^SBS-photo-1\.jpg$/.test(d.suggestedFilename()), 'Download did not hand the browser a file');
        await putAway();
        if (parts.includes('camera')) {
            // the last photographs for the report: write them out to look at
            const urls = await ev(() => window.__NH.phone.photos.map((p) => p.big));
            urls.forEach((u, i) => fs.writeFileSync(path.join(shotDir, `wip_phone_photo${i + 1}.jpg`), Buffer.from(u.split(',')[1], 'base64')));
        }
    }

    // ------------------------------------------------------------------ the radio on foot
    if (run('radio')) {
        await onFoot();
        await openApp('radio');
        // the fourth station's playlist row (under the player's controls)
        const at = await ev(() => window.__NH.phone.items.findIndex((t) => t.dataset.station === '3'));
        await ev((i) => window.__NH.phone.focus(i, true), at); await key('Enter');
        await frames(6);
        const rd = await ev(() => { const g = window.__NH, A = g.audio; return { ear: g.phone.earphones, any: A.radioAnywhere, station: A.station, hud: document.getElementById('radio').textContent, gain: A.music ? A.music.gain.value : null, row: window.__NH.phone.items.find((t) => t.dataset.station === '3').rEl.textContent, mode: g.mode }; });
        log(`radio on foot: ${JSON.stringify(rd)}`);
        check(rd.mode === 'foot' && rd.ear && rd.any && rd.station === 3 && /Low Tide/.test(rd.hud) && rd.row === 'playing', `the radio does not play through earphones on foot (${JSON.stringify(rd)})`);
        await pic('70_radio');
        // Pause (the big button of the player): the earphones come out
        const pz = await ev(() => window.__NH.phone.items.findIndex((t) => t.dataset.ctl === 'pause'));
        await ev((i) => window.__NH.phone.focus(i, true), pz); await key('Enter');
        await frames(4);
        const off = await ev(() => { const g = window.__NH, A = g.audio; return { ear: g.phone.earphones, any: A.radioAnywhere, station: A.station, hud: document.getElementById('radio').textContent }; });
        check(!off.ear && !off.any && off.station === -1 && !off.hud, `Off did not take the earphones out (${JSON.stringify(off)})`);
        await putAway();
    }

    // ------------------------------------------------------------------ how it goes away, and where it is refused
    // ------------------------------------------------------------------ the round-6 apps: what each one does
    if (run('apps')) {
        await onFoot();
        const pickRow = async (sel) => { await ev((x) => { const ph = window.__NH.phone; const i = ph.items.findIndex((t) => t.matches(x)); ph.focus(i, true); }, sel); await key('Enter'); };
        // Uber Eats: an order, the courier, the health
        await ev(() => { const g = window.__NH; g.money = 5000; g.weapons.health = 40; if (g.missions) g.missions.current = null; });
        await openApp('ubereats');
        const m0 = await ev(() => window.__NH.money);
        await pickRow('[data-food="pizza"]');
        const o1 = await ev(() => { const E = window.__NH.phone.eats; return { order: !!E.order, why: window.__NH.phone.refusedEats, money: window.__NH.money }; });
        check(o1.order && m0 - o1.money === usd('retail', 22) + usd('service', 4), `Uber Eats did not take the order and its $${usd('retail', 22) + usd('service', 4)} (${JSON.stringify(o1)})`);
        await pic('80_eats_order');
        // (the kitchen's 22 s, sped up: the courier then drives to the kerb)
        await ev(() => { window.__NH.phone.eats.order.t = 21.5; });
        await until(() => { const o = window.__NH.phone.eats.order; return !o || o.stage !== 'cook'; }, null, 60000);
        const drv = await ev(() => { const o = window.__NH.phone.eats.order; return { stage: o && o.stage, car: !!(o && o.car) }; });
        log(`Uber Eats courier: ${JSON.stringify(drv)}`);
        await until(() => { const o = window.__NH.phone.eats.order; return !!(o && o.car) || !o || o.stage !== 'drive'; }, null, 120000).catch(() => {});
        await pic('81_eats_coming');
        // (at most 75 s more of game time: a courier that cannot get through arrives all the same)
        await ev(() => { const o = window.__NH.phone.eats.order; if (o && o.stage === 'drive') o.t = Math.max(o.t, 90); });
        await until(() => window.__NH.phone.eats.delivered >= 1, null, 240000).catch(() => {});
        const o2 = await ev(() => { const g = window.__NH, E = g.phone.eats; return { delivered: E.delivered, health: g.weapons.health, gain: E.lastGain, byCar: E.byCar, receipt: g.phone.messages[0] && g.phone.messages[0].from }; });
        log(`Uber Eats: ${JSON.stringify(o2)}`);
        check(o2.delivered === 1 && o2.health >= 99 && o2.gain >= 20 && o2.receipt === 'Uber Eats', `the food was not delivered or did not heal (${JSON.stringify(o2)})`);
        // Cash App: send $100 to the second character
        await openApp('bank');
        const c0 = await ev(() => { const g = window.__NH, c = g.roster.chars.find((x) => x.i !== g.who); return { id: c.def.id, money: c.money, mine: g.money }; });
        await pickRow(`[data-send="${c0.id}"]`);
        await pickRow('[data-amount="100"]');
        const c1 = await ev((id) => { const g = window.__NH, c = g.roster.chars.find((x) => x.def.id === id); return { money: c.money, mine: g.money, led: g.phone.ledger[0] }; }, c0.id);
        check(c1.money - c0.money === 100 && c0.mine - c1.mine === 100 && /Sent to/.test(c1.led.why), `Cash App did not send $100 (${JSON.stringify({ c0, c1 })})`);
        // Zillow: buy the nearest place for sale
        await ev(() => { window.__NH.money = 5000000; });
        await openApp('zillow');
        const z0 = await ev(() => { const it = window.__NH.phone.items.find((t) => t.dataset.sale); return it ? it.dataset.sale : null; });
        if (z0) {
            await pickRow(`[data-sale="${z0}"]`);
            await pickRow('[data-act="buy"]');
            const z1 = await ev((id) => { const P = window.__NH.property; return { own: !!P.own[id], why: window.__NH.phone.refusedBuy || null }; }, z0);
            check(z1.own, `Zillow did not buy ${z0} (${JSON.stringify(z1)})`);
        } else check(false, 'Zillow lists nothing for sale');
        // Carvana: a car to the kerb
        await openApp('carvana');
        await pickRow('[data-cat="everyday"]');
        const model = await ev(() => window.__NH.phone.items.find((t) => t.dataset.model).dataset.model);
        await pickRow(`[data-model="${model}"]`);
        await pickRow('[data-paint="Blue"]');
        await ev(() => { const j = window.__NH.phone.carvanaJob; if (j) j.t = 0.05; });
        await until(() => !window.__NH.phone.carvanaJob, null, 60000).catch(() => {});
        await frames(3);
        const cv = await ev(() => { const g = window.__NH, c = g.ownCar, p = g.playerPos(); return { kind: g.carConfig && g.carConfig.kind, d: c ? Math.hypot(c.group.position.x - p.x, c.group.position.z - p.z) : -1, n: g.phone.carsDelivered, why: g.phone.refusedCar || null }; });
        log(`Carvana: ${model}: ${JSON.stringify(cv)}`);
        check(cv.n === 1 && cv.kind === model && cv.d >= 0 && cv.d < 60, `Carvana did not bring the ${model} to the kerb (${JSON.stringify(cv)})`);
        // Find My: the car, the waypoint
        await openApp('findmy');
        await pickRow('[data-find="car"]');
        const fm = await ev(() => ({ found: window.__NH.phone.found, wp: window.__NH.nav.waypoint ? window.__NH.nav.waypoint.label : null }));
        check(fm.found === 'car' && fm.wp === 'Your car', `Find My did not set the way to the car (${JSON.stringify(fm)})`);
        await pic('82_findmy');
        // Instagram: a post from a photograph, followers
        await ev(() => { const ph = window.__NH.phone; if (!ph.photos.length) { const c = document.createElement('canvas'); c.width = 64; c.height = 36; const u = c.toDataURL('image/jpeg'); ph.photos.unshift({ big: u, small: u }); } });
        await openApp('instagram');
        if (await ev(() => !!window.__NH.social)) {
            // (with game.social, Instagram is the social feed: Post a photo -> the photograph -> a caption)
            const s0 = await ev(() => window.__NH.social.posts.length);
            await pickRow('[data-act="post"]');
            await pickRow('[data-act="photo0"]');
            await pickRow('[data-act="caption"]');
            const s1 = await ev(() => { const P = window.__NH.social.posts; return { n: P.length, kind: P[0] && P[0].kind, pic: !!(P[0] && P[0].pic) }; });
            check(s1.n === s0 + 1 && s1.kind === 'photo' && s1.pic, `Instagram (the social feed) did not post the photograph (${JSON.stringify({ s0, s1 })})`);
        } else {
            const f0 = await ev(() => ({ f: window.__NH.phone.insta.followers(), n: window.__NH.phone.insta.posts.length }));
            await pickRow('[data-act="post"]');
            await pickRow('[data-photo="0"]');
            const f1 = await ev(() => ({ f: window.__NH.phone.insta.followers(), n: window.__NH.phone.insta.posts.length }));
            check(f1.n === f0.n + 1 && f1.f > f0.f, `Instagram did not post or gain followers (${JSON.stringify({ f0, f1 })})`);
        }
        // Clock: an alarm a quarter of an hour ahead rings when the clock passes it
        await openApp('clock');
        const al = await ev(() => { const g = window.__NH, h = (Math.floor(g.hour) + 1) % 24; g.phone.alarms.add(h); g.phone.alarms.rang = 0; g.hour = (h + 23.8) % 24; return h; });
        await frames(3);
        await ev((h) => { window.__NH.hour = h + 0.1; }, al);
        await until(() => window.__NH.phone.alarms.rang >= 1, null, 60000).catch(() => {});
        check(await ev(() => window.__NH.phone.alarms.rang >= 1), 'the alarm did not ring when the clock passed its hour');
        // Settings: the look changes and the handset with it
        await openApp('settings');
        await pickRow('[data-look="galaxy"]');
        check(await ev(() => document.getElementById('phone').classList.contains('look-galaxy') && window.__NH.settings.phoneLook === 'galaxy'), 'Settings did not change the look');
        await pic('83_galaxy');
        await pickRow('[data-look="iphone"]');
        await putAway();
        await ev(() => { window.__NH.money = 5000; });
    }

    if (run('close')) {
        await putAway();
        // Backspace on the home screen
        await takeOut(); await key('Backspace');
        await until(() => !window.__NH.phone.isOpen, null, 20000).catch(() => {});
        check(!(await isOpen()), 'Backspace on the home screen did not put the phone away');
        // Esc puts it away and does not pause
        await takeOut(); await key('Escape'); await frames(4);
        const esc = await ev(() => ({ open: window.__NH.phone.isOpen, state: window.__NH.state }));
        check(!esc.open && esc.state === 'playing', `Esc did not put the phone away without pausing (${JSON.stringify(esc)})`);
        // Enter on an item is not also "get into the car" when the phone goes away with it
        // hurt: away
        await takeOut();
        await ev(() => { window.__NH.weapons.damagePlayer(5); });
        await frames(2);
        const hurt = await ev(() => { const g = window.__NH, r = { open: g.phone.isOpen, health: g.weapons.health }; g.weapons.health = 100; return r; });
        check(!hurt.open && hurt.health < 100, `being hurt did not put the phone away (${JSON.stringify(hurt)})`);
        // a mission's scene: away
        await takeOut();
        await ev(() => { window.__NH.missions.cine = { focus: { x: 0, z: 0 }, a: 0 }; });
        await frames(3);
        const cine = await ev(() => { const g = window.__NH, r = g.phone.isOpen; g.missions.cine = null; return r; });
        check(!cine, 'a mission scene did not put the phone away');
        // refused where the character wheel is refused, with the reason on screen
        await ev(() => { window.__NH.noSwitch = 'Not until the job is done'; });
        await key('KeyT'); await frames(4);
        const ref = await ev(() => { const g = window.__NH, r = { open: g.phone.isOpen, msg: document.getElementById('msg').textContent, why: g.phone.refused }; g.noSwitch = null; return r; });
        log(`refused: ${JSON.stringify(ref)}`);
        check(!ref.open && /job is done/.test(ref.msg) && /job is done/.test(ref.why || ''), `the phone was not refused with the reason on screen (${JSON.stringify(ref)})`);
        await pic('80_refused');
        await ev(() => { window.__NH.police.wanted = 3; });
        await key('KeyT'); await frames(4);
        const ref2 = await ev(() => { const g = window.__NH, r = { open: g.phone.isOpen, msg: document.getElementById('msg').textContent }; g.police.wanted = 0; if (g.police.units) g.police.units.length = 0; return r; });
        check(!ref2.open && /police chase/.test(ref2.msg), `the phone was not refused during a chase (${JSON.stringify(ref2)})`);
        // the old keys: [ and ] (and Y) move the hour, T no longer does
        const h0 = await ev(() => { window.__NH.hour = 12; return window.__NH.hour; });
        await key('BracketRight'); await frames(3);
        const h1 = await ev(() => window.__NH.hour);
        await key('BracketLeft'); await frames(3); await key('BracketLeft'); await frames(3);
        const h2 = await ev(() => window.__NH.hour);
        // (the clock runs on between the presses: a slow software-drawn frame is a few game minutes)
        check(h1 > h0 + 0.9 && h1 < h0 + 1.3 && h2 < h0 - 0.6 && h2 > h0 - 1.2, `[ and ] do not move the hour (${h0} -> ${h1} -> ${h2})`);
        await putAway();
    }

    // ------------------------------------------------------------------ a gamepad
    if (run('pad')) {
        await putAway();
        await ev(() => {
            const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), mapping: 'standard', id: 'test pad', index: 0 };
            window.__pad = pad;
            window.__press = (i, on) => { pad.buttons[i] = { pressed: !!on, value: on ? 1 : 0 }; };
            navigator.getGamepads = () => [pad];
        });
        // (a press is held until the phone has seen it and let go at once: a held button repeats)
        const BIT = { 12: 1, 13: 2, 14: 4, 15: 8, 0: 16, 1: 32 };
        const tap = async (i) => {
            await ev((b) => window.__press(b, true), i);
            await until((m) => { const ph = window.__NH.phone; return !ph.isOpen || (ph.padPrev > 0 && (ph.padPrev & m)); }, BIT[i], 30000).catch(() => {});
            await ev((b) => window.__press(b, false), i);
            await until((m) => { const ph = window.__NH.phone; return !ph.isOpen || !(ph.padPrev & m); }, BIT[i], 30000).catch(() => {});
        };
        // a tap of the d-pad's up is still the lights; held, it is the phone
        await ev(() => window.__press(12, true));
        await until(() => window.__NH.phone.isOpen, null, 30000).catch(() => {});
        await ev(() => window.__press(12, false));
        await frames(3);
        let s = await state();
        check(s.open && s.sel === 0, `holding the d-pad up did not take the phone out (${JSON.stringify(s)})`);
        await tap(15); await tap(13); s = await state();
        check(s.sel === 5, `the d-pad did not move the highlight (${s.sel})`);
        await tap(0); await frames(2); s = await state();
        check(s.depth === 2 && s.title === 'Cash App', `A did not open the app under the highlight (${JSON.stringify(s)})`);
        await pic('90_pad');
        await tap(1); s = await state();
        check(s.open && s.depth === 1, `B did not go back (${JSON.stringify(s)})`);
        await tap(1); await frames(2); s = await state();
        check(!s.open, 'B on the home screen did not put the phone away');
        await ev(() => { navigator.getGamepads = () => []; });
        await frames(2);
    }

    // ------------------------------------------------------------------ the saved game
    if (run('save')) {
        await putAway();
        await ev(() => { const g = window.__NH, ph = g.phone; ph.notify({ from: 'Save Desk', text: 'Keep this one.', quiet: true }); ph.ring('Save Desk'); });
        await openApp('stats');
        await frames(2);
        await pic('95_stats');
        await key('Enter');                       // Save now
        await frames(3);
        const sv = await ev(() => { const g = window.__NH, raw = localStorage.getItem('sbs.save.v1'), d = raw ? JSON.parse(raw) : null; return { ok: g.saveOk, note: g.phone.items[0].sEl.textContent, has: !!(d && d.phone), msgs: d && d.phone ? d.phone.msgs.length : -1, calls: d && d.phone ? d.phone.calls.length : -1, size: raw ? raw.length : 0, phoneSize: d && d.phone ? JSON.stringify(d.phone).length : 0, photos: d && d.phone && d.phone.photos ? d.phone.photos.length : 0 }; });
        log(`Save now: ${JSON.stringify(sv)}`);
        check(sv.ok && /saved/i.test(sv.note) && sv.has && sv.msgs >= 1 && sv.calls >= 1, `Save now did not write the phone into the save (${JSON.stringify(sv)})`);
        check(sv.phoneSize < 260000, `the phone's part of the save is ${sv.phoneSize} characters`);
        await pic('96_saved');
        const before = await ev(() => { const ph = window.__NH.phone; return { msgs: ph.messages.map((m) => `${m.from}|${m.read}`), calls: ph.calls.length, ledger: ph.ledger.length, told: Object.keys(ph.told).length, photos: ph.photos.length }; });
        // loaded again: the same messages, read marks and calls
        await ev(() => { window.__NH.startGame(true); });
        await until(() => window.__NH.state === 'playing');
        await frames(3);
        const after = await ev(() => { const ph = window.__NH.phone; return { msgs: ph.messages.map((m) => `${m.from}|${m.read}`), calls: ph.calls.length, ledger: ph.ledger.length, told: Object.keys(ph.told).length, photos: ph.photos.length, open: ph.isOpen }; });
        log(`loaded: ${JSON.stringify(after)}`);
        check(after.msgs.join() === before.msgs.join() && after.calls === before.calls && after.ledger === before.ledger && after.told === before.told && !after.open, `the phone did not come back from the save as it was (${JSON.stringify(before)} -> ${JSON.stringify(after)})`);
        check(after.photos === sv.photos, `the saved photographs did not come back (${sv.photos} saved, ${after.photos} loaded)`);
        // a save from before the phone (no `phone` key), and one with rubbish in it: an empty phone, no error
        for (const bad of [undefined, 'nonsense', { msgs: [null, 5, { text: 7 }], calls: 'x', ledger: [{ d: 'a' }], told: 3, photos: [42] }]) {
            await ev((b) => { const d = JSON.parse(localStorage.getItem('sbs.save.v1')); if (b === undefined) delete d.phone; else d.phone = b; localStorage.setItem('sbs.save.v1', JSON.stringify(d)); window.__NH.startGame(true); }, bad);
            await until(() => window.__NH.state === 'playing');
            await frames(3);
            const old = await ev(() => { const ph = window.__NH.phone; return { msgs: ph.messages.length, calls: ph.calls.length, ledger: ph.ledger.length, badge: document.getElementById('phonebadge').classList.contains('hidden') }; });
            log(`a save with phone = ${JSON.stringify(bad)}: ${JSON.stringify(old)}`);
            check(old.msgs <= 1 && old.calls === 0 && old.ledger === 0, `a save without a (good) phone did not load with an empty one (${JSON.stringify(old)})`);
            await takeOut(); await frames(2);
            check((await state()).items >= 9, 'after loading an old save the phone does not open');
            await putAway();
        }
    }

    // ------------------------------------------------------------------ what it costs
    if (run('cost')) {
        await putAway();
        await onFoot();
        wantDraw = true; await draw(true);
        await frames(5);
        // what is drawn, put away and out
        // (the fewest draw calls of a dozen frames: the street's own number moves a little from frame to frame)
        const drawn = () => ev(async () => {
            const g = window.__NH; let calls = 1e9, f = -1, n = 0;
            await new Promise((res) => { const tick = () => { if (g.stats.frames !== f) { f = g.stats.frames; calls = Math.min(calls, g.renderer.info.render.calls); n++; } if (n >= 12) res(); else requestAnimationFrame(tick); }; tick(); });
            return { calls, programs: g.renderer.info.programs.length, handset: g.phone.mesh.visible, rig: g.rig.mode };
        });
        // script time of the phone's own code in a frame (frame, update and the hands' hook), as the mean
        // of twenty thousand calls: one frame's share is far below what the page's clock can tell apart
        const cost = () => ev(() => {
            const g = window.__NH, ph = g.phone, fig = g.people.playerFig, an = g.people.playerAnim, N = 20000;
            const r0 = ph.renders || 0, m0 = ph.messages.length, heap0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
            const t0 = performance.now();
            for (let i = 0; i < N; i++) { ph.frame(1 / 60, g.input); ph.update(1 / 60, g); ph.hands(fig, an); }
            const ms = (performance.now() - t0) / N;
            return { us: ms * 1000, renders: (ph.renders || 0) - r0, msgs: ph.messages.length - m0, heapKB: performance.memory ? Math.round((performance.memory.usedJSHeapSize - heap0) / 1024) : null, seconds: Math.round(N / 60) };
        });
        await ev(() => { const g = window.__NH; g.rig.mode = 0; g.debugCam = null; if (g.traffic) g.traffic.max = 0; if (g.peds) g.peds.max = 0; });
        await frames(20);
        const d0 = await drawn();
        const closed = await cost();
        // the weather app's screen: one run of the simulation ahead for three counties, and its HTML
        const wxMs = await ev(() => { const g = window.__NH, a = g.phone.apps.find((x) => x.id === 'weather'), box = document.createElement('div'); const t0 = performance.now(); for (let i = 0; i < 5; i++) { box.textContent = ''; a.open(box); } return (performance.now() - t0) / 5; });
        // and the HUD's own forecast line, for comparison (one run for one place)
        const hudMs = await ev(() => { const g = window.__NH, p = g.playerPos(), sim = g.world.weather.sim; const t0 = performance.now(); for (let i = 0; i < 5; i++) sim.forecast(p.x, p.z, 6); return (performance.now() - t0) / 5; });
        log(`cost, weather: the app's screen ${wxMs.toFixed(2)} ms when it opens and every thirty seconds while it shows; the HUD's own line ${hudMs.toFixed(2)} ms every four seconds`);
        check(wxMs < 40, `the weather screen takes ${wxMs.toFixed(1)} ms to make`);
        await takeOut(); await frames(4);
        const d1 = await drawn();
        const home = await cost();
        await openApp('map'); await frames(3);
        const map = await cost();
        await openApp('messages'); await frames(3);
        const msgs = await cost();
        await putAway();
        await frames(4);
        const end = await drawn();
        log(`cost, script time a frame (mean of 20,000 calls, ${closed.seconds} s of game time): put away ${closed.us.toFixed(2)} us (${closed.msgs} messages arrived in that time, heap ${closed.heapKB} KB); out on the home screen ${home.us.toFixed(2)} us; on Map ${map.us.toFixed(2)} us; on Messages ${msgs.us.toFixed(2)} us; screens written again: ${home.renders + msgs.renders} (for ${home.msgs + msgs.msgs} messages that arrived)`);
        log(`cost, drawing: ${d0.calls} draw calls put away, ${d1.calls} out (handset drawn: ${d1.handset}); shader programs ${base.programs} on the title screen, ${start.programs} at the start of play, ${end.programs} at the end`);
        check(closed.us < 5, `the phone costs ${closed.us.toFixed(2)} us a frame while it is put away`);
        check(home.us < 60 && msgs.us < 60 && map.us < 250, `the phone costs ${home.us.toFixed(1)} / ${map.us.toFixed(1)} / ${msgs.us.toFixed(1)} us a frame while it is out`);
        check(home.renders <= home.msgs && msgs.renders <= msgs.msgs, `screens were written with nothing changing (home ${home.renders} times for ${home.msgs} new messages, Messages ${msgs.renders} for ${msgs.msgs})`);
        check(d1.calls <= d0.calls + 2, `the phone adds ${d1.calls - d0.calls} draw calls`);
        check(end.programs <= start.programs, `shader programs were compiled in play: ${start.programs} -> ${end.programs}`);
    }
} catch (e) {
    problems.push(`the test itself failed: ${String(e && e.message || e).split('\n')[0]}`);
    try { await pic('99_failed'); } catch (e2) { /* no picture */ }
} finally {
    await browser.close();
}
if (problems.length) {
    console.log('[phone] FAILED');
    for (const p of problems) console.log('  - ' + p);
    process.exit(1);
}
console.log('[phone] passed');
