// The phone (game.phone). T takes it out and puts it away, on foot and in a car (gamepad:
// hold the d-pad up); it slides up in the corner as an HTML overlay, the world goes on at
// half speed, and the character holds a phone in the right hand while it is out.
//
// Working it: arrows or WASD move the highlight, Enter chooses, Backspace goes back (from
// the home screen it puts the phone away), Esc or T puts it away; the mouse points and
// clicks, its wheel moves the highlight; on a gamepad the d-pad or the left stick moves,
// A chooses, B goes back. It is put away by itself when the player is hurt, arrested or
// down, when a mission's scene starts and when any other screen opens. It is refused, with
// the reason on screen, where the character wheel is refused (roster.refusal).
//
// For other pieces:
//   game.phone.addApp({ id, name, icon, open(el) })     an app on the home screen. icon: a short
//       text or an inline SVG string. open(el) fills the phone's screen element; what can be
//       chosen is a `.ph-item` (phone/kit.js row()) or a plain <button>. It may return a
//       function to call when the screen is left (or { close(), tick(), key(code) }: tick is
//       called twice a second while the screen shows, key gets a key first and returns true
//       if it took it). badge(): a number shown on the icon.
//   game.phone.notify({ from, text })                   a message in the inbox, with a toast
//       and a buzz ({ wp: { x, z, label } } makes opening it offer a waypoint)
//   game.phone.addContact({ id, name, role, call() })   a contact; call() runs when it is rung
//   game.phone.push(title, render)                      a screen on top of the app's (Backspace leaves it)
//   game.phone.show() / hide() / isOpen
//
// Cost: nothing here runs per frame while the phone is put away except update()'s three
// timers (no allocation); the HTML is written when a screen opens and twice a second
// while it shows. The phone in the hand is one mesh in the guns' shared material (no new
// shader program), drawn only while it is out.

import * as THREE from 'three';
import { keyLine, keysInDOM } from '../ui/padui.js';
import { box, merge } from '../core/geom.js';
import { gunMaterial } from './gunmesh.js';
import { el, setIcon, clock, ICON } from './phone/kit.js';
import { mapApp } from './phone/map.js';
import { contactsApp } from './phone/contacts.js';
import { messagesApp, Feed } from './phone/messages.js';
import { jobsApp } from './phone/jobs.js';
import { weatherApp } from './phone/weather.js';
import { bankApp } from './phone/bank.js';
import { cameraApp } from './phone/camera.js';
import { statsApp } from './phone/stats.js';
import { Services } from './phone/services.js';
import { Look } from './phone/look.js';
import { appName, appIcon, DOCK, ORDER, HIDDEN } from './phone/icons.js';
import { uberApp, eatsApp, Eats } from './phone/rides.js';
import { instagramApp, photosApp, Insta } from './phone/social.js';
import { spotifyApp } from './phone/spotify.js';
import { zillowApp, carvanaApp, carvanaTick, findMyApp } from './phone/homes.js';
import { clockApp, settingsApp, Alarms } from './phone/tools.js';
import { STATIONS } from '../audio/radio.js';
import { installMyMusicUI } from './phone/mymusic_ui.js';
import { installLinkPlayer } from './linkplayer.js';
import { MINI, MINI_PHONE_APPS } from '../core/edition.js';


const $ = (id) => document.getElementById(id);
const SLOW = 0.5;                 // how much of its speed the world loses while the phone is out
const MAX_MSGS = 40, MAX_CALLS = 20, MAX_LEDGER = 20;
const _v = new THREE.Vector3();

export function installPhone(game) {
    const P = new Phone(game);
    game.phone = P;
    game.systems.push(P);
    return P;
}

export class Phone {
    constructor(game) {
        this.game = game;
        this.perfName = 'phone';
        this.isOpen = false;
        this.k = 0;                    // how far out (0 to 1): the world slows with it
        this.apps = [];
        this.contacts = [];
        this.messages = [];            // newest first: { id, from, text, hour, read, wp, kind }
        this.calls = [];               // newest first: { name, hour }
        this.ledger = [];              // newest first: { d, why, who, hour }
        this.photos = [];              // newest first: { big, small } (data URLs)
        this.told = {};                // missions that have announced themselves
        this.earphones = false;
        this.msgId = 1;
        this.stack = [];
        this.items = [];
        this.callT = 0;                // seconds left of a call (the phone is at the ear)
        this.tickT = 0;
        this.lastMoney = null; this.lastWho = -1;
        this.cam = null;               // the camera app's state while it frames a photo
        this.padPrev = 0; this.padT = 0;
        this.e = { root: $('phone'), body: $('ph-body'), bar: $('ph-bar'), clock: $('ph-clock'), title: $('ph-title'), screen: $('ph-screen'), keys: $('ph-keys'), badge: $('phonebadge') };
        this.svc = new Services(game, this);
        this.feed = new Feed(game, this);
        this.eats = new Eats(game, this);
        this.insta = new Insta(game, this);
        this.alarms = new Alarms(game, this);
        this.carvanaJob = null;
        this.dir = 0;                  // which way the next screen slides in (1: deeper, -1: back)
        this.makeMesh();
        this.look = new Look(this);    // the handset's look: iPhone or Samsung Galaxy (phone/look.js)
        this.hook();
        // the apps (each a module in phone/; the internal ids stay, the lettering is phone/icons.js')
        for (const a of [mapApp, contactsApp, messagesApp, jobsApp, weatherApp, bankApp, cameraApp, spotifyApp, statsApp,
            uberApp, eatsApp, instagramApp, photosApp, zillowApp, carvanaApp, findMyApp, clockApp, settingsApp]) {
            const app = a(game, this);
            // (the Mini edition keeps the phone's basics: core/edition.js MINI_PHONE_APPS)
            if (MINI && app && !MINI_PHONE_APPS.has(app.id)) continue;
            this.addApp(app);
        }
        this.badge();
        // My Music outside the phone: drops on the window, the settings' section, every car plays it
        this.musicTick = installMyMusicUI(game, this);
        // (round 17) "Play a link": Ctrl+V with the phone or the pause menu open, the Spotify app, Settings (game/linkplayer.js)
        installLinkPlayer(game);
    }

    // ------------------------------------------------------------------ for other pieces
    addApp(app) {
        if (!app || !app.id || typeof app.open !== 'function') return null;
        const i = this.apps.findIndex((a) => a.id === app.id);
        const a = { name: app.id, icon: ICON.app, ...app };
        a.name = appName(a);           // (the home screen's lettering: "Phone", "Maps", "Cash App" ...)
        if (i >= 0) this.apps[i] = a; else this.apps.push(a);
        if (this.isOpen && this.stack.length === 1) this.render();
        return a;
    }
    addContact(c) {
        if (!c || !c.id || !c.name) return null;
        const i = this.contacts.findIndex((x) => x.id === c.id);
        const n = { role: '', ...c };
        if (i >= 0) this.contacts[i] = n; else this.contacts.push(n);
        return n;
    }
    // A message arrives: the inbox, the badge, a toast on the HUD and a buzz.
    notify(m) {
        if (!m || !m.text) return null;
        const g = this.game;
        const msg = { id: this.msgId++, from: String(m.from || 'Unknown number'), text: String(m.text), hour: g.hour, read: false, wp: m.wp && Number.isFinite(m.wp.x) && Number.isFinite(m.wp.z) ? { x: m.wp.x, z: m.wp.z, label: String(m.wp.label || 'Waypoint') } : null, kind: m.kind || 'text' };
        this.messages.unshift(msg);
        if (this.messages.length > MAX_MSGS) this.messages.length = MAX_MSGS;
        this.badge();
        if (!m.quiet) {
            const t = msg.text.length > 64 ? `${msg.text.slice(0, 62)}...` : msg.text;
            // (out: a banner drops from the top of the phone; away: the HUD's notification)
            if (this.isOpen && this.look) this.look.notify(msg.from, t, 'messages');
            else if (g.ui && g.ui.toast) g.ui.toast(`*${msg.from}*: ${t}`, { kind: 'info', icon: 'info', key: 'phone', secs: 5 });
            this.buzz();
        }
        // (the inbox, if it is the screen showing, shows it at once)
        if (this.isOpen && this.view && this.view.app === 'messages' && this.stack.length === 2) this.render();
        return msg;
    }
    unread() { let n = 0; for (const m of this.messages) if (!m.read) n++; return n; }
    // The HUD's small "new messages" mark (written only when the number changes).
    badge() {
        const n = this.unread();
        if (n === this.badgeN) return;
        this.badgeN = n;
        const b = this.e.badge;
        if (b) { b.textContent = n ? `${n} new message${n > 1 ? 's' : ''}` : ''; b.classList.toggle('hidden', !n); }
        if (this.isOpen && this.stack.length === 1) this.render();
    }
    buzz() {
        const g = this.game, A = g.audio;
        try {
            if (this.look) this.look.ring();
            else if (A && A.ok && A.tone) { A.tone(155, 0.16, 0.11, 'square'); A.tone(155, 0.16, 0.11, 'square', 0, null, 0.19); }
            const gp = g.input.gp, va = gp && gp.vibrationActuator;
            if (va && va.playEffect) va.playEffect('dual-rumble', { duration: 220, strongMagnitude: 0.5, weakMagnitude: 0.7 }).catch(() => {});
        } catch (e) { /* no sound, no rumble */ }
        this.buzzed = (this.buzzed || 0) + 1;
    }
    // A call is being made: the phone goes to the ear for so long, and it is logged.
    ring(name, secs = 3) {
        this.callT = Math.max(this.callT, secs);
        this.calls.unshift({ name: String(name), hour: this.game.hour });
        if (this.calls.length > MAX_CALLS) this.calls.length = MAX_CALLS;
    }
    // Money paid or received through the phone (the bank's list names it).
    pay(amount, why) {
        const g = this.game;
        g.money -= amount;
        this.entry(-amount, why);
        this.lastMoney = g.money;
    }
    entry(d, why) {
        const g = this.game, r = Math.round(d);
        if (!r) return;
        const top = this.ledger[0], who = g.roster ? g.roster.cur.def.short : '';
        // (a run of small sums for the same thing is one line)
        if (top && top.why === why && top.who === who && Math.sign(top.d) === Math.sign(r) && g.playTime - (this.entryT || 0) < 2) top.d += r;
        else { this.ledger.unshift({ d: r, why, who, hour: g.hour }); if (this.ledger.length > MAX_LEDGER) this.ledger.length = MAX_LEDGER; }
        this.entryT = g.playTime;
    }
    // What a change of money was for, as far as the game's state says.
    guess(d) {
        const g = this.game, M = g.missions, A = g.activities;
        if (g.state === 'gunshop') return 'Harbor Arms';
        if (g.state === 'garage') return 'Garage';
        if (g.state === 'bodyshop') return 'Body shop';
        if (g.state === 'modal') return d < 0 ? 'Shop' : 'Sale';
        if (M && M.current) return M.current.def.name;
        if (A && A.current) return d > 0 ? 'Job pay' : 'Job costs';
        if (g.weapons && g.weapons.down) return 'Hospital bill';
        let where = '';
        try { const p = g.playerPos(); where = g.world.districtName(p.x, p.z) || ''; } catch (e) { where = ''; }
        return `${d > 0 ? 'Cash in' : 'Cash out'}${where ? `, ${where}` : ''}`;
    }

    // ------------------------------------------------------------------ hooks into the game
    hook() {
        const g = this.game, W = g.weapons, ui = g.ui;
        // where money changes: the HUD is told the sum every frame (ui.setMoney); a change that
        // is not a change of character goes into the bank's list
        // (a prompt of the cab's takes the place of the game's own for that frame: one write, not two)
        // (round 28: also as ui.hintFilter, which the controller prompts' own ui.hint (ui/padui.js, installed after the
        // phone) applies first: their wrapper wrote the prompt itself, so the cab's "E: ride in the cab" was never shown
        // and the player beside a called cab read "F: get in (not yours ...)")
        const prevFilter = ui.hintFilter;
        ui.hintFilter = (t) => this.svc.hintText || (prevFilter ? prevFilter(t) : t);
        const hint = ui.hint.bind(ui);
        ui.hint = (t) => hint(this.svc.hintText || t);
        const setMoney = ui.setMoney.bind(ui);
        ui.setMoney = (v, quiet) => {
            if (quiet || g.who !== this.lastWho || this.lastMoney === null) { this.lastMoney = v; this.lastWho = g.who; }
            else if (v !== this.lastMoney) { const d = v - this.lastMoney; this.lastMoney = v; this.entry(d, this.guess(d)); }
            return setMoney(v, quiet);
        };
        if (W) {
            // no gun in the hand that holds the phone
            const armed = W.armed.bind(W);
            W.armed = () => !this.holding && !this.svc.inCab && armed();
            // hurt: the phone goes away
            const dmg = W.damagePlayer.bind(W);
            W.damagePlayer = (n, ...rest) => { if (n > 0 && this.isOpen) this.hide(); return dmg(n, ...rest); };
        }
        if (g.crimes && g.crimes.on) g.crimes.on('arrest', () => { if (this.isOpen) this.hide(); this.svc.bail(); });
        // the hands (people.js calls this for the played character, on foot and at the wheel)
        const pe = g.people;
        if (pe) { const prev = pe.handsHook; pe.handsHook = (fig, an) => { if (prev) prev(fig, an); this.hands(fig, an); }; }
        // Esc with the mouse captured (the camera app) releases the capture and nothing else:
        // that Esc puts the phone away, it does not pause
        const lost = g.input.onLockLost;
        g.input.onLockLost = () => { if (this.isOpen) this.hide(); else if (lost) lost(); };
        // the mouse is free while the phone is out. A capture asked for just before it came out
        // (the phone put away and taken out again at once) arrives late: let go of it
        document.addEventListener('pointerlockchange', () => { if (this.isOpen && !this.cam && document.pointerLockElement) g.input.releaseLock(); });
        // keys: handled as they come (the game may be running at a few frames a second)
        window.addEventListener('keydown', (e) => {
            if (!this.isOpen || g.state !== 'playing') return;
            // (a held Enter or Backspace is one choice, not one for every repeat of the key)
            if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Backspace')) { e.preventDefault(); return; }
            if (this.key(e.code)) e.preventDefault();
        });
        const sc = this.e.screen;
        sc.addEventListener('click', (e) => {
            const it = e.target.closest ? e.target.closest('.ph-item, button') : null, i = this.items.indexOf(it);
            if (i < 0) return;
            this.focus(i);
            if (it._pick) { this.sound(); it._pick(); }
        });
        sc.addEventListener('mousemove', (e) => {
            const it = e.target.closest ? e.target.closest('.ph-item, button') : null, i = this.items.indexOf(it);
            if (i >= 0 && i !== this.view.sel) this.focus(i, true);
        });
        // (a click on the phone is not a click on the game: no focus leaves the canvas' window)
        this.e.root.addEventListener('mousedown', (e) => { if (!(e.target.closest && e.target.closest('a, input, select, textarea'))) e.preventDefault(); });
        // a new game or a loaded one
        const onStart = g.onStart;
        g.onStart = (cont) => { if (onStart) onStart(cont); this.started(); };
    }

    // The phone in the hand: a slab in the guns' material (already compiled), a glowing screen.
    makeMesh() {
        const body = [0, 0.7, 0.1, 0], glow = [0, 0.4, 0, 1];
        const geo = merge([
            // (in the hand's frame: across the palm, up out of the fist, the screen towards the face.
            // Sized and set out from the grip so that it shows beside the lite build's block hands)
            box(0.078, 0.16, 0.014, 0x16171c, 0, 0.06, 0.05, body),
            box(0.068, 0.142, 0.003, 0x7fd8ff, 0, 0.061, 0.0585, glow),
        ]);
        this.mesh = new THREE.Mesh(geo, gunMaterial());
        this.mesh.name = 'phone:handset';
        this.mesh.visible = false;
        this.mesh.frustumCulled = false;
        this.game.scene.add(this.mesh);
    }
    get holding() { return (this.isOpen || this.callT > 0) && !this.svc.riding; }
    hands(fig, an) {
        const g = this.game, m = this.mesh;
        if (!this.holding) { if (fig.held === m) fig.held = null; if (m.visible) m.visible = false; return; }
        fig.held = m;
        m.visible = !!fig.visible && !fig.ghost;
        if (g.mode === 'drive' && g.vehicle && fig.parent) {
            // at the wheel: the right hand comes off it and holds the phone in front of the chest
            _v.set(fig.pos.x - 0.13, fig.pos.y + 0.46, fig.pos.z + 0.34).applyMatrix4(fig.parent);
            fig.setIK('handR', _v, 1);
        } else if (this.cam && this.cam.selfie) {
            // a selfie: the arm out towards the lens
            fig.headPos(_v);
            const yaw = g.player.yaw;
            _v.x += Math.sin(yaw) * 0.42 - Math.cos(yaw) * 0.16; _v.z += Math.cos(yaw) * 0.42 + Math.sin(yaw) * 0.16; _v.y -= 0.08;
            fig.setIK('handR', _v, 1);
        } else an.playUpperBody(this.callT > 0 ? 'phone' : 'text', 0.3);
    }

    // Why the phone cannot be taken out now (null: it can): where the character wheel is refused.
    refusal() {
        const g = this.game, R = g.roster;
        if (g.state !== 'playing') return 'Not now';
        if (this.svc.riding) return 'Not during a cab ride';
        if (g.weapons && g.weapons.down) return 'Not now';
        if (!R) return null;
        let lost = null;
        try { lost = g.missions && g.missions.state.lost; } catch (e) { lost = null; }
        for (const c of R.chars) if (c.i !== g.who && !(lost && lost.includes(c.i))) return R.refusal(c.i, true);
        return null;
    }

    // ------------------------------------------------------------------ out and away
    show(app) {
        const g = this.game;
        if (this.isOpen || g.state !== 'playing') return false;
        this.isOpen = true;
        this.stack = [{ title: '', render: (s) => this.home(s), cols: 4, sel: 0 }];
        clearTimeout(this.hideTimer);
        this.e.root.classList.remove('hidden', 'down');
        g.input.holdLock = true;
        g.input.releaseLock();
        if (g.weapons && g.weapons.wheel) g.weapons.wheel.hide(false);
        if (g.roster && g.roster.wheel.open) g.roster.wheel.reset();      // (shut without switching: T is not "let go of Z")
        this.tickT = 0;
        this.padPrev = -1; this.padT = 0.5;      // (what is held on the gamepad now is not a press)
        this.shown = (this.shown || 0) + 1;
        this.dir = 0;
        if (app) this.openApp(app); else this.render();
        if (this.look) this.look.shown();
        this.sound();
        return true;
    }
    hide() {
        if (!this.isOpen) return;
        const g = this.game;
        this.isOpen = false;
        while (this.stack.length) this.leave(this.stack.pop());
        this.items = [];
        if (this.look) this.look.hidden();
        this.e.root.classList.add('down');
        clearTimeout(this.hideTimer);
        this.hideTimer = setTimeout(() => { if (!this.isOpen) { this.e.root.classList.add('hidden'); this.e.screen.textContent = ''; } }, 170);
        g.input.holdLock = false;
        this.swallow = true;
        if (g.state === 'playing') { g.input.clearButtons(); g.input.capture(); }
    }
    get view() { return this.stack[this.stack.length - 1] || null; }
    leave(v) { if (!v) return; if (v.close) { const c = v.close; v.close = null; try { c(); } catch (e) { console.warn(e); } } v.tick = null; v.key = null; v.frame = null; }

    // A screen on top of the one showing. render(el) fills it and may return what addApp's open may.
    push(title, render, opts = {}) {
        const cur = this.view;
        if (cur) this.leave(cur);
        this.stack.push({ title, render, sel: 0, cols: opts.cols || 1, app: opts.app || (cur && cur.app) || null });
        this.dir = 1;
        this.render();
    }
    openApp(id) {
        const a = this.apps.find((x) => x.id === id);
        if (!a) return false;
        if (this.stack.length > 1) { while (this.stack.length > 1) this.leave(this.stack.pop()); }
        this.push(appName(a), (s) => a.open(s, this), { app: a.id });
        return true;
    }
    back() {
        if (this.stack.length <= 1) { this.hide(); return; }
        this.leave(this.stack.pop());
        this.dir = -1;
        this.render();
    }
    // Draw the screen on top again (an app calls this when what it shows has changed).
    render() {
        const v = this.view, s = this.e.screen;
        if (!v || !this.isOpen) return;
        this.leave(v);
        s.textContent = '';
        s.className = v.cls || '';
        let r = null;
        try { r = v.render(s); } catch (e) { console.warn('phone screen', e); el('div', 'ph-note', 'This app could not be opened.', s); }
        keysInDOM(this.game, s);      // (a key a screen's text names is drawn as the key or button it is on now)
        if (typeof r === 'function') v.close = r;
        else if (r && typeof r === 'object') { v.close = r.close || null; v.tick = r.tick || null; v.key = r.key || null; v.frame = r.frame || null; if (r.cols) v.cols = r.cols; }
        if (this.look) this.look.screen(this.stack.length, v.title || '', this.dir); else this.e.title.textContent = v.title || 'Tideline';
        this.dir = 0;
        // (the line under the screen names the keys, or the controller's buttons when it is in hand: ui/padui.js)
        if (v.keys) this.e.keys.textContent = v.keys;
        else this.e.keys.innerHTML = this.stack.length > 1 ? keyLine(this.game, 'Enter: choose   Backspace: back', '{p0}: choose   {p1}: back') : keyLine(this.game, 'Enter: open   {KeyT}: put away', '{p0}: open   {p1}: put away');
        this.items = Array.from(s.querySelectorAll('.ph-item, button')).filter((x) => !x.disabled);
        this.focus(Math.min(v.sel || 0, this.items.length - 1), true);
        this.e.clock.textContent = clock(this.game.hour);
        this.renders = (this.renders || 0) + 1;
    }
    // The home screen: a widget (the time and the date), the grid of apps (four across, in
    // phone/icons.js' order, then any other piece's), page dots, and the dock of four.
    home(s) {
        const g = this.game, galaxy = this.look && this.look.id === 'galaxy';
        const w = el('div', 'ph-widget', null, s);
        const wt = el('b', null, clock(g.hour), w);
        let place = '';
        try { const p = g.playerPos(); place = g.world.districtName(p.x, p.z) || ''; } catch (e) { place = ''; }
        el('span', null, place || 'Meridian', w);
        if (galaxy) el('div', 'ph-search', 'Search', s);
        const grid = el('div', 'ph-grid', null, s);
        const tile = (a, parent) => {
            const t = el('div', 'ph-item ph-tile', null, parent);
            t.dataset.app = a.id;
            t.appendChild(this.iconOf(a));
            el('span', 'ph-name', a.name, t);
            let n = 0;
            try { n = a.badge ? a.badge() | 0 : 0; } catch (e) { n = 0; }
            if (a.id === 'messages') n = Math.max(n, this.unread());
            if (n > 0) el('i', 'ph-badge', String(n), t);
            t._pick = () => this.openApp(a.id);
            return t;
        };
        const shown = this.apps.filter((a) => !(HIDDEN[a.id] && this.apps.some((b) => b.id === HIDDEN[a.id])));
        const docked = DOCK.map((id) => shown.find((a) => a.id === id)).filter(Boolean);
        const rest = shown.filter((a) => !docked.includes(a)).sort((a, b) => {
            const ia = ORDER.indexOf(a.id), ib = ORDER.indexOf(b.id);
            return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
        });
        for (const a of rest) tile(a, grid);
        // the clothing piece's wardrobe, if that piece is in the game and has no app of its own
        const st = g.style;
        if (st && typeof st.openWardrobe === 'function' && !this.apps.some((a) => a.id === 'wardrobe' || a.id === 'style')) {
            const t = tile({ id: 'wardrobe', name: 'Wardrobe', icon: 'W' }, grid);
            t._pick = () => { this.hide(); try { st.openWardrobe(); } catch (e) { console.warn(e); } };
        }
        const dots = el('div', 'ph-dots', null, s); el('i', null, null, dots); el('i', null, null, dots);
        const dock = el('div', 'ph-dock', null, s);
        for (const a of docked) tile(a, dock);
        return { cols: 4, tick: () => { const c = clock(g.hour); if (wt.textContent !== c) wt.textContent = c; } };
    }
    iconOf(a) { return appIcon(a, setIcon); }
    focus(i, quiet) {
        const v = this.view;
        if (!v) return;
        const old = this.items[v.sel];
        if (old) old.classList.remove('sel');
        v.sel = Math.max(0, i);
        const it = this.items[v.sel];
        if (it) {
            it.classList.add('sel');
            // (the screen scrolls to it; never the page, which scrollIntoView may move)
            const sc = this.e.screen, top = it.offsetTop, bot = top + it.offsetHeight;
            if (top < sc.scrollTop) sc.scrollTop = Math.max(0, top - 6); else if (bot > sc.scrollTop + sc.clientHeight) sc.scrollTop = bot - sc.clientHeight + 6;
        }
        if (!quiet && this.game.audio && this.game.audio.ok) this.game.audio.tone(880, 0.02, 0.03, 'sine');
    }
    move(dx, dy) {
        const v = this.view, n = this.items.length;
        if (!v || !n) return;
        const cols = v.cols || 1;
        let i = v.sel;
        if (cols > 1) { const j = i + dx + dy * cols; if (j >= 0 && j < n) i = j; else if (dy > 0 && i + cols >= n && Math.floor(i / cols) < Math.floor((n - 1) / cols)) i = n - 1; }
        else i = (i + dy + n) % n;
        if (i !== v.sel) this.focus(i);
    }
    choose() {
        const it = this.items[this.view ? this.view.sel : -1];
        if (!it) return;
        this.sound();
        if (it._pick) it._pick(); else if (it.click) it.click();
    }
    sound() { const A = this.game.audio; if (A && A.ok) A.click(); }
    // A key while the phone is out. True if it was the phone's.
    key(code) {
        const v = this.view;
        if (!v) return false;
        if (v.key) { let took = false; try { took = v.key(code) === true; } catch (e) { console.warn(e); } if (took) return true; }
        switch (code) {
            case 'ArrowUp': case 'KeyW': this.move(0, -1); return true;
            case 'ArrowDown': case 'KeyS': this.move(0, 1); return true;
            case 'ArrowLeft': case 'KeyA': this.move(-1, 0); return true;
            case 'ArrowRight': case 'KeyD': this.move(1, 0); return true;
            case 'Enter': case 'NumpadEnter': this.choose(); return true;
            case 'Backspace': this.sound(); this.back(); return true;
            default: return false;
        }
    }

    // ------------------------------------------------------------------ every frame of the game
    // Called by game.frame() before anything reads the input. Returns how fast the world runs.
    frame(dt, input) {
        const g = this.game;
        // (put away from a key between two frames: the Enter that chose "go" is not also "get into the car")
        if (this.swallow) { this.swallow = false; input.edges.delete('enter'); }
        if (g.state !== 'playing') { if (this.isOpen) this.hide(); this.k = 0; return 1; }
        const key = input.consume('phone');
        if (!this.isOpen) {
            if (key) { const why = this.refusal(); if (why) { g.ui.message(why, 3); if (g.audio) g.audio.beep(3); this.refused = why; } else this.show(); }
            if (this.svc.active) this.svc.frame(dt, input);
            if (!this.isOpen) { if (this.k > 0) this.k = Math.max(0, this.k - dt * 6); return 1 - SLOW * this.k; }
        } else if (key) this.hide();
        // Esc, or something that takes the player's attention: away it goes
        if (this.isOpen && (input.consume('pause') || this.mustClose())) this.hide();
        if (this.isOpen) {
            this.pad(dt, input);
            // the mouse wheel moves the highlight (the camera app zooms with it)
            let steps = 0;
            while (input.consume('weaponNext')) steps++;
            while (input.consume('weaponPrev')) steps--;
            if (this.padPrev > 0 && (this.padPrev & 12)) steps = 0;      // (the d-pad's left and right are "next gun" too: not a wheel step)
            const v = this.view;
            if (steps && v) { if (v.key && v.key(steps > 0 ? 'WheelDown' : 'WheelUp') === true) { /* the screen's own */ } else this.move(0, Math.sign(steps)); }
            if (v && v.frame) v.frame(dt, input);
            // twice a second: the clock, and whatever the screen keeps up to date
            this.tickT -= dt;
            if (this.tickT <= 0) {
                this.tickT = 0.5;
                const c = clock(g.hour);
                if (c !== this.clockText) { this.clockText = c; this.e.clock.textContent = c; }
                if (this.look) this.look.status(false);
                if (this.view && this.view.tick) { try { this.view.tick(); } catch (e) { console.warn(e); } }
            }
        }
        // the phone has the keys, the stick and the buttons: the character stands, the car rolls on
        const s = input.state, look = this.isOpen && this.cam;
        s.throttle = 0; s.brake = 0; s.steer = 0; s.handbrake = 0; s.moveX = 0; s.moveY = 0; s.run = 0; s.jump = 0; s.horn = 0;
        s.pitch = 0; s.roll = 0; s.yaw = 0; s.up = 0; s.down = 0; s.fire = 0; s.aim = 0; s.wheel = 0; s.charWheel = 0;
        if (!look) { s.lookX = 0; s.lookY = 0; }
        input.edges.clear();
        this.swallow = false;          // (put away in this frame: its keys went with the rest just now)
        this.k = this.isOpen ? Math.min(1, this.k + dt * 6) : Math.max(0, this.k - dt * 6);
        return 1 - SLOW * this.k;
    }
    mustClose() {
        const g = this.game, W = g.weapons, M = g.missions;
        if (W && W.down) return true;
        if (M && M.cine) return true;
        if (g.police && g.police.bustTimer > 0 && g.police.wanted > 0) return true;
        if (g.roster && g.roster.wheel.fly) return true;
        return false;
    }
    // The gamepad while the phone is out: d-pad or left stick, A, B (with a repeat when held).
    pad(dt, input) {
        const gp = input.gp;
        if (!gp) return;
        const b = (i) => { const x = gp.buttons[i]; return x && (x.pressed || x.value > 0.5) ? 1 : 0; };
        const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
        let bits = 0;
        if (b(12) || ay < -0.6) bits |= 1;
        if (b(13) || ay > 0.6) bits |= 2;
        if (b(14) || ax < -0.6) bits |= 4;
        if (b(15) || ax > 0.6) bits |= 8;
        if (b(0)) bits |= 16;
        if (b(1)) bits |= 32;
        // (the first look at the pad only notes what is held: the hold that took the phone out is not a step up)
        if (this.padPrev === -1) { this.padPrev = bits; return; }
        let fresh = bits & ~this.padPrev;
        const dir = bits & 15;
        if (dir && dir === (this.padPrev & 15)) { this.padT -= dt; if (this.padT <= 0) { fresh |= dir; this.padT = 0.14; } } else if (dir) this.padT = 0.4;
        this.padPrev = bits;
        if (!fresh) return;
        const code = fresh & 1 ? 'ArrowUp' : fresh & 2 ? 'ArrowDown' : fresh & 4 ? 'ArrowLeft' : fresh & 8 ? 'ArrowRight' : fresh & 16 ? 'Enter' : 'Backspace';
        this.key(code);
    }

    // The game's update (a system): only timers while the phone is away.
    update(dt, game) {
        if (this.callT > 0) this.callT -= dt;
        this.feed.update(dt);
        if (this.svc.active) this.svc.update(dt);
        if (this.eats.order) this.eats.update(dt);
        if (this.carvanaJob) carvanaTick(this.game, this, dt);
        this.alarms.update(dt);
        this.musicTick();
        void game;
    }
    // After the camera is placed (game.updatePlay): the camera app's lens.
    lens(camera) { if (this.cam && this.cam.lens) this.cam.lens(camera); }

    // ------------------------------------------------------------------ the saved game
    serialize() {
        const out = {
            v: 1, id: this.msgId, ear: this.earphones, st: this.game.audio ? this.game.audio.station : -1, told: Object.keys(this.told), tips: this.feed.serialize(),
            msgs: this.messages.map((m) => ({ id: m.id, from: m.from, text: m.text, hour: +m.hour.toFixed(2), read: m.read, wp: m.wp ? { x: Math.round(m.wp.x), z: Math.round(m.wp.z), label: m.wp.label } : null, kind: m.kind })),
            calls: this.calls.map((c) => ({ name: c.name, hour: +c.hour.toFixed(2) })),
            ledger: this.ledger.map((l) => ({ d: l.d, why: l.why, who: l.who, hour: +l.hour.toFixed(2) })),
        };
        // the photographs, small, and only while they stay under about 200 KB in all
        const ph = [];
        let size = 0;
        for (const p of this.photos) { const s = p.small || ''; if (!s || size + s.length > 200000) break; size += s.length; ph.push(s); }
        if (ph.length) out.photos = ph;
        out.insta = this.insta.serialize();
        if (this.alarms.list.length) out.alarms = this.alarms.serialize();
        return out;
    }
    // d: what serialize() gave, or nothing (a new game, a save from before there was a phone).
    load(d) {
        const str = (v, n = 400) => String(v ?? '').slice(0, n), num = (v, def = 0) => (Number.isFinite(v) ? v : def);
        this.messages = []; this.calls = []; this.ledger = []; this.photos = []; this.told = {};
        this.earphones = false; this.msgId = 1; this.callT = 0; this.lastMoney = null; this.lastWho = -1;
        if (d && typeof d === 'object') {
            if (Array.isArray(d.msgs)) for (const m of d.msgs.slice(0, MAX_MSGS)) {
                if (!m || typeof m !== 'object' || !m.text) continue;
                this.messages.push({ id: num(m.id, this.msgId), from: str(m.from, 60), text: str(m.text), hour: num(m.hour, 12), read: !!m.read, wp: m.wp && Number.isFinite(m.wp.x) && Number.isFinite(m.wp.z) ? { x: m.wp.x, z: m.wp.z, label: str(m.wp.label, 60) } : null, kind: str(m.kind, 20) || 'text' });
            }
            if (Array.isArray(d.calls)) for (const c of d.calls.slice(0, MAX_CALLS)) if (c && c.name) this.calls.push({ name: str(c.name, 60), hour: num(c.hour, 12) });
            if (Array.isArray(d.ledger)) for (const l of d.ledger.slice(0, MAX_LEDGER)) if (l && Number.isFinite(l.d)) this.ledger.push({ d: Math.round(l.d), why: str(l.why, 60), who: str(l.who, 20), hour: num(l.hour, 12) });
            if (Array.isArray(d.told)) for (const id of d.told.slice(0, 200)) this.told[str(id, 60)] = 1;
            if (Array.isArray(d.photos)) for (const s of d.photos.slice(0, 12)) if (typeof s === 'string' && s.startsWith('data:image/')) this.photos.push({ big: s, small: s });
            this.earphones = !!d.ear;
            this.msgId = Math.max(num(d.id, 1), ...this.messages.map((m) => m.id + 1), 1);
        }
        this.feed.load(d && typeof d === 'object' ? d.tips : null);
        this.insta.load(d && typeof d === 'object' ? d.insta : null);
        this.alarms.load(d && typeof d === 'object' ? d.alarms : null);
        const A = this.game.audio;
        if (A) { A.radioAnywhere = this.earphones; if (this.earphones && d && Number.isInteger(d.st) && d.st >= 0 && d.st < STATIONS.length) { A.station = d.st; A.radioText = ''; } }
        this.badgeN = -1;
        this.badge();
    }
    // A game starts (new or loaded; game.startGame has called load() before this).
    started() {
        if (this.isOpen) this.hide();
        this.e.root.classList.add('hidden');
        this.k = 0; this.cam = null;
        this.svc.reset();
        this.eats.reset();
        this.carvanaJob = null;
        this.feed.started();
    }
}
