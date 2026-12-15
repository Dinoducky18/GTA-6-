// Round 30 (multiplayer): playing together, in every edition (Mini, Light, Full, HD, the Windows app).
// The design: docs/reports/DESIGN-sbs-r30-multiplayer.md. The network part is in net/ (protocol, codes, peer, session,
// interp); this file is the game's side:
//
//   the Multiplayer screen    pause menu (and the title screen) -> Multiplayer: nickname, Host, Join, the invite and
//                             answer codes with Copy buttons, the player list (the host's Remove), Leave session, and the
//                             "Internet connection help" setting (STUN servers; off unless the player switches it on)
//   friends                   each other player is a figure from the game's own people (game/people.js actor()), and
//                             the car they drive is a copy of that car, moved (never simulated) from what their game says;
//                             a name tag over each, in their colour
//   riding along              F next to a friend's car: ride as a passenger (the camera follows that car); F again: out
//   quick messages, emotes    F4 opens the panel: 1-8 send a preset message, 9 wave, 0 dance, - cheer (business rule 5.3:
//                             no typed text ever travels); H is the horn, heard by the others
//   the host's world          a joiner's clock follows the host's, and the host's weather is held on the joiner; both
//                             come back as they were on leaving
//
// Cost: nothing at all until Host or Join is pressed (no object, timer or connection is made; game.mp.update returns at
// once). In a session: one figure per friend, one car per friend who drives, a name tag each, and 10 (Mini) or 15
// updates a second each way.
//
// Round 31 (smoother, and the essentials):
//   smoothing          friends and shared cars through the jitter buffer, curves and gentle corrections (net/interp.js)
//   connection bars    top right in a session: four bars and the round trip (net/quality.js); each player's in the list
//   one clock          the time of day from the host's clock (net/clock.js): the same on every screen
//   shared traffic     near the host, everyone sees the host's traffic (game/mptraffic.js)
//   the lobby          ready, car, outfit; the host picks free roam, a race or a co-op taxi job (game/mpmodes.js)
//   reconnecting       a joiner whose connection drops comes back by itself with the room code, in their own place
//   a new host         when the host leaves (or is lost), the player who joined first becomes the host on the same room
//                      code and everyone else comes back to them by themselves (AI players and the mode do not carry over)
//   the pack           more emotes and outfits when the multiplayer pack is installed (game/mppack.js)

import * as THREE from 'three';
import { Session } from '../net/session.js';
import { Track } from '../net/interp.js';
import { PROTO, QUICK, EMOTES, MAX_PLAYERS, cleanNick, r2, r3 } from '../net/protocol.js';
import { Car } from '../vehicles/car.js';
import { SPECS } from '../vehicles/carmodels.js';
import { saveSettings } from '../core/settings.js';
import { CITY, cityCarried, chooseCity } from '../core/city.js';
import { AiCrew, parseAiCode, makeAiCode, MINI_MAX } from './aiplayers.js';
import { signalBase, relayServers, hostRoom, joinRoom } from '../net/signal.js';
import { makeRoomCode, parseRoomCode, roomKeys } from '../net/roomcode.js';
import { DEFAULT_TRACKERS, trackerList, hostOnTrackers, joinOnTrackers } from '../net/tracker.js';

// How a connection goes (net/peer.js kind())
const KIND_TEXT = { lan: 'same network', internet: 'over the internet', relay: 'through a relay', '': '' };
import { bodyMatrix } from './carseq.js';
import { Modes, carChoices } from './mpmodes.js';
import { SharedTraffic, SHARE_R, TRAFFIC_R } from './mptraffic.js';
import { quality } from '../net/quality.js';
import { loadMpPack } from './mppack.js';
import { packFile, hasPack } from '../assets/packs.js';
import { COLOURS } from '../net/protocol.js';
import { Watch } from '../net/watchdogs.js';
import { UPPER_CLIPS } from './poses.js';
import { WORLD } from '../world/plan.js';
import { MINI26_DAYNIGHT } from '../core/mini26.js';

const MINI = typeof window !== 'undefined' && window.__NH_EDITION === 'mini';
const HZ = MINI ? 10 : 15;
// The STUN servers "Internet connection help" uses, shown on the screen so the player sees exactly what is contacted.
// (owner's decision, round 30: on by default, used only once Host or Join is pressed, with a setting to turn it off;
// several free public servers so that one going away does not stop it working: the browser asks them all)
export const STUN_SERVERS = ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'];
export const stunOn = (s) => s.mpStun !== false;
const RIDE_REACH = 4.2;         // metres from a friend's car to ride in it
const MINI_HOST_MAX = 4;        // (round 31) a session hosted on the Mini edition: the host and three friends (Needs Discussion)
const REJOIN_MS = 60000;        // (round 31) how long a dropped joiner keeps trying to come back
const MOVED_M = 15;             // (round 31) a jump this far between two of this player's states is a teleport (net/interp.js FLAG_MOVED)
const SEATS = 3;                // passengers per car

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const hex = (c) => `#${(c >>> 0).toString(16).padStart(6, '0')}`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
const btn = (label, fn, cls = '') => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', fn); return b; };

const CSS = `
#mp .panelbox { max-width: min(46rem, 96vw); width: 46rem; max-height: 92vh; overflow-y: auto; }
#mp .mprow { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; margin: 0.45rem 0; }
#mp .mprow label { min-width: 8rem; }
#mp input[type=text] { font: inherit; padding: 0.35rem 0.5rem; border-radius: 0.4rem; border: 1px solid rgba(255,255,255,0.25); background: rgba(0,0,0,0.35); color: #fff; width: 14rem; }
#mp textarea { font: 0.82rem/1.3 ui-monospace, Consolas, monospace; width: 100%; box-sizing: border-box; min-height: 3.6rem; padding: 0.4rem; border-radius: 0.4rem; border: 1px solid rgba(255,255,255,0.25); background: rgba(0,0,0,0.4); color: #e8f6ff; resize: vertical; word-break: break-all; }
#mp .mpstep { margin: 0.7rem 0; padding: 0.6rem 0.75rem; border-radius: 0.5rem; background: rgba(255,255,255,0.06); }
#mp .mpstep b { color: #ffc837; }
#mp .mpstatus { min-height: 1.3em; margin: 0.5rem 0; color: #9fe6ff; }
#mp .mpstatus.bad { color: #ff9a8a; }
#mp .mplist { list-style: none; padding: 0; margin: 0.4rem 0; }
#mp .mplist li { display: flex; align-items: center; gap: 0.6rem; padding: 0.25rem 0; }
#mp .mplist i { width: 0.9rem; height: 0.9rem; border-radius: 50%; display: inline-block; }
#mp .mplist .ed { opacity: 0.7; font-size: 0.85em; }
#mp .mplist button { margin-left: auto; padding: 0.15rem 0.6rem; }
#mp .small { opacity: 0.8; font-size: 0.85rem; }
.mptag { position: absolute; left: 0; top: 0; transform: translate(-9999px, 0); pointer-events: none; white-space: nowrap; font: 700 0.85rem/1.2 system-ui, sans-serif; color: #fff; text-shadow: 0 1px 3px #000, 0 0 2px #000; text-align: center; z-index: 5; }
.mptag .say { display: block; font-weight: 600; font-size: 0.8rem; color: #ffc837; }
.mptag.lost { opacity: 0.55; }
.mptag .ai, #mp .mplist .ai { font: 800 0.62rem/1 system-ui, sans-serif; background: rgba(255,255,255,0.85); color: #051a53; border-radius: 0.25rem; padding: 0.1rem 0.25rem; margin-left: 0.3rem; vertical-align: middle; }
#mpquick { position: absolute; right: 1rem; bottom: 30%; background: rgba(5,26,83,0.86); border: 1px solid #00abeb; border-radius: 0.6rem; padding: 0.6rem 0.85rem; color: #fff; font: 0.85rem/1.45 system-ui, sans-serif; z-index: 6; }
#mpquick b { color: #ffc837; display: inline-block; min-width: 1.4rem; }
#mpquick h4 { margin: 0 0 0.3rem; color: #00abeb; font-size: 0.9rem; }
#mpnet { position: absolute; right: 0.8rem; top: 8.6rem; display: flex; align-items: flex-end; gap: 0.35rem; font: 600 0.72rem/1 system-ui, sans-serif; color: #fff; text-shadow: 0 1px 2px #000; z-index: 6; pointer-events: none; }
#mpnet i { display: inline-block; width: 0.28rem; background: rgba(255,255,255,0.28); border-radius: 1px; }
#mpnet i.on { background: #3ccf6e; } #mpnet.q1 i.on { background: #ff6b5a; } #mpnet.q2 i.on { background: #ffc837; }
#mpstand { position: absolute; right: 0.8rem; top: 10rem; background: rgba(5,26,83,0.82); border: 1px solid #00abeb; border-radius: 0.5rem; padding: 0.45rem 0.7rem; color: #fff; font: 0.82rem/1.45 system-ui, sans-serif; z-index: 6; min-width: 10rem; pointer-events: none; }
#mpstand b { color: #ffc837; }
#mp .mplobby select { font: inherit; padding: 0.25rem 0.4rem; border-radius: 0.4rem; background: rgba(0,0,0,0.4); color: #fff; border: 1px solid rgba(255,255,255,0.25); }
#mp .mplist .ok { color: #3ccf6e; font-weight: 700; }
`;

export function installMultiplayer(game) {
    const mp = new Multiplayer(game);
    game.mp = mp;
    game.systems.push(mp);
    return mp;
}

export class Multiplayer {
    constructor(game) {
        this.game = game;
        this.perfName = 'multiplayer';
        this.session = null;
        this.remotes = new Map();          // id -> remote player (see remote())
        this.ride = null;                  // the friend's car this player rides in: { id }
        this.world = null;                 // the host's clock and weather, as last heard (joiner)
        this.heldWx = null; this.ownWx = null;
        this.quickOpen = false;
        this.root = null;
        this.lastLook = undefined;         // what this player drove when last told
        this.honkT = 0;
        this._s = {};
        // (round 31)
        this.modes = new Modes(this);
        this.shared = new SharedTraffic(this);
        this.pack = { emotes: [], outfits: [], liveries: [], races: [], racesMini: [] };
        this.knownRoom = null;            // the room code of the session (typed, made, or given in the welcome)
        this.rejoin = null;               // { code, until, tries } while coming back after a drop, or to a new host
        this.quickPage = 0;
        this.lastSent = null;             // this player's last state sent (for the teleport flag)
        if (hasPack('mp')) loadMpPack((p) => packFile('mp', `mp/${p}`), MINI && CITY === 'miami' ? 'miami_mini' : CITY).then((d) => { this.pack = d; }, () => {});      // (the pack's files are under mp/: pack_format.js PATH_RE)
        const ui = game.ui;
        if (!ui) return;
        ui.screens.push('mp');
        ui.on('mp', () => this.open());
        // the buttons on the pause menu and the title screen
        const add = (menuId, before) => {
            const menu = document.getElementById(menuId);
            if (!menu || menu.querySelector('[data-act="mp"]')) return;
            const b = el('button', '', 'Multiplayer'); b.type = 'button'; b.dataset.act = 'mp';
            const ref = before ? menu.querySelector(before) : null;
            if (ref) menu.insertBefore(b, ref); else menu.appendChild(b);
        };
        add('pausemenu', '[data-act="save"]');
        add('titlemenu', '[data-act="saves"]');
        // (the title screen's button starts the game first: a session is played from the world)
        const tm = document.getElementById('titlemenu');
        if (tm) tm.addEventListener('click', (e) => {
            const b = e.target.closest && e.target.closest('[data-act="mp"]');
            if (!b || game.state !== 'title') return;
            e.stopImmediatePropagation();
            game.startGame(!!document.getElementById('btn-continue') && !document.getElementById('btn-continue').classList.contains('hidden'));
            game.pause();
            this.open();
        }, true);
        // F4: the quick messages and emotes (only in a session)
        window.addEventListener('keydown', (e) => {
            if (e.code !== 'F4' || e.repeat || e.altKey) return;
            if (!this.session || game.state !== 'playing') return;
            e.preventDefault();
            this.toggleQuick();
        });
        // the camera follows the friend's car while riding in it
        const rig = game.rig;
        if (rig && rig.foot && rig.vehicle) {
            const foot = rig.foot.bind(rig);
            rig.foot = (p, dt, input, aim) => { const R = this.ride && this.remotes.get(this.ride.id); return R && R.car ? rig.vehicle(R.car, dt, input) : foot(p, dt, input, aim); };
        }
        // (an AI code for another city reloads the page in that city: the code is picked up when the game starts)
        const startGame = game.startGame.bind(game);
        game.startGame = (...a) => {
            const r = startGame(...a);
            let code = null;
            try { code = sessionStorage.getItem('sbs.aicode'); sessionStorage.removeItem('sbs.aicode'); } catch (e) { code = null; }
            if (code) setTimeout(() => this.loadAi(code), 0);
            return r;
        };
        // back to the title screen, or the page closed: out of the session (the others are told at once)
        const toTitle = game.toTitle.bind(game);
        game.toTitle = (...a) => { if (this.active) this.leave(); return toTitle(...a); };
        window.addEventListener('pagehide', () => { if (this.active) this.session.leave('left'); });
        // F next to a friend's car: ride along; F while riding: get out
        const tryEnter = game.tryEnter.bind(game);
        game.tryEnter = () => { if (this.session && this.rideKey()) return; tryEnter(); };
    }

    get active() { return !!(this.session && this.session.active); }

    // ================================================================== the screen
    build() {
        if (!document.getElementById('mp-css')) { const st = el('style'); st.id = 'mp-css'; st.textContent = CSS; document.head.appendChild(st); }
        const root = this.root = el('div', 'screen panel hidden'); root.id = 'mp';
        const box = this.box = el('div', 'panelbox');
        root.appendChild(box);
        // typing in the boxes is not playing: the game's keys and the menu's arrows stay out of it (Escape leaves the box)
        root.addEventListener('keydown', (e) => {
            const t = e.target;
            if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) { e.stopPropagation(); if (e.code === 'Escape') t.blur(); }
        });
        document.getElementById('app').appendChild(root);
        this.tags = el('div'); this.tags.id = 'mptags';
        (document.getElementById('hud') || document.getElementById('app')).appendChild(this.tags);
    }

    open() {
        if (!this.root) this.build();
        this.render();
        this.game.ui.push('mp');
    }

    status(text, bad = false) {
        this.statusText = text; this.statusBad = bad;
        if (this.statusEl) { this.statusEl.textContent = text || ''; this.statusEl.classList.toggle('bad', !!bad); }
    }

    // The screen for where the player is: not in a session, hosting, or joining.
    render() {
        const s = this.settings();
        const box = this.box;
        box.textContent = '';
        box.appendChild(el('h2', '', 'Multiplayer'));
        const S = this.session;
        const intro = el('p', 'small', `Play with up to ${(MINI ? MINI_HOST_MAX : MAX_PLAYERS) - 1} friends${MINI ? ` when you host on Mini (${MAX_PLAYERS - 1} in a friend's session)` : ''} in your city: private sessions by invite only. Players see each other walk and drive, ride along (F at a friend's car), and send quick messages and emotes (F4). Mini, Light and the Windows app play together. Multiplayer version ${PROTO}.`);
        box.appendChild(intro);
        if (!S || !S.active) {
            const r1 = el('div', 'mprow');
            const lab = el('label', '', 'Your nickname'); lab.htmlFor = 'mpnick';
            const nick = el('input'); nick.type = 'text'; nick.id = 'mpnick'; nick.maxLength = 16; nick.value = s.mpNick || ''; nick.placeholder = 'Player'; nick.autocomplete = 'off'; nick.spellcheck = false;
            nick.addEventListener('change', () => { s.mpNick = cleanNick(nick.value, ''); nick.value = s.mpNick; saveSettings(this.game.settings); });
            r1.appendChild(lab); r1.appendChild(nick);
            box.appendChild(r1);
            box.appendChild(el('p', 'small', 'Letters, digits and spaces, up to 16. Only the players in your session see it. Do not use your real name.'));
            const r2 = el('div', 'mprow');
            const stun = this.game.ui.toggleButton ? this.game.ui.toggleButton(stunOn(s), (on) => { s.mpStun = on; saveSettings(this.game.settings); }, 'Internet connection help') : null;
            r2.appendChild(el('label', '', 'Internet connection help'));
            if (stun) r2.appendChild(stun);
            box.appendChild(r2);
            box.appendChild(el('p', 'small', `On (the default): players in different homes can usually connect too. Only once you press Host or Join, the game asks free public "STUN" servers for this computer's internet address (${STUN_SERVERS.map((x) => x.replace(/^stun:/, '')).join(', ')}); they see the address, not the game. Off: only players on the same network (the same Wi-Fi) or with a direct route can connect, and the game contacts nobody else.`));
            // the meeting services for room codes (public WebTorrent trackers): the player's own list
            const det = el('details');
            det.appendChild(el('summary', 'small', 'Meeting services for room codes (advanced)'));
            const tl = el('textarea'); tl.id = 'mptrackers'; tl.rows = 4; tl.spellcheck = false; tl.value = trackerList(s.mpTrackers).join('\n');
            tl.setAttribute('aria-label', 'Meeting services, one wss:// address per line');
            tl.addEventListener('change', () => { const l = trackerList(tl.value.split(/\s+/)); s.mpTrackers = l.join() === DEFAULT_TRACKERS.join() ? undefined : l; tl.value = trackerList(s.mpTrackers).join('\n'); saveSettings(this.game.settings); });
            det.appendChild(tl);
            det.appendChild(btn('Reset to the default list', () => { delete s.mpTrackers; tl.value = DEFAULT_TRACKERS.join('\n'); saveSettings(this.game.settings); }));
            det.appendChild(el('p', 'small', 'Free public services (WebTorrent trackers) that two games use to find each other by a room code, with no account. They only pass sealed notes they cannot read; the game itself goes straight from one computer to the other. Used only after Host or Join. Any of them may stop working one day: the game tries them all at once, and the invite codes and AI players always work.'));
            box.appendChild(det);
            const row = el('div', 'menu row');
            row.appendChild(btn('Host a session', () => this.host(), 'primary'));
            row.appendChild(btn('Join a session', () => this.joinScreen()));
            const back = el('button', '', 'Back'); back.type = 'button'; back.dataset.act = 'back'; back.addEventListener('click', () => this.game.ui.pop());
            row.appendChild(back);
            box.appendChild(row);
            if (this.joining) this.renderJoin(box);
            this.renderAi(box);
        } else if (S.role === 'host') this.renderHost(box);
        else this.renderJoined(box);
        this.statusEl = el('div', 'mpstatus'); this.statusEl.setAttribute('role', 'status'); this.statusEl.setAttribute('aria-live', 'polite');
        box.appendChild(this.statusEl);
        this.status(this.statusText, this.statusBad);
    }

    codeBox(text, label) {
        const wrap = el('div');
        const ta = el('textarea'); ta.readOnly = true; ta.value = text; ta.rows = 3; ta.setAttribute('aria-label', label); ta.spellcheck = false;
        ta.addEventListener('focus', () => ta.select());
        wrap.appendChild(ta);
        const r = el('div', 'mprow');
        r.appendChild(btn('Copy', () => this.copy(ta), 'primary'));
        wrap.appendChild(r);
        return wrap;
    }
    pasteBox(id, label) {
        const ta = el('textarea'); ta.id = id; ta.rows = 3; ta.placeholder = label; ta.setAttribute('aria-label', label); ta.spellcheck = false; ta.autocomplete = 'off';
        return ta;
    }
    async copy(ta) {
        let ok = false;
        try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(ta.value); ok = true; } } catch (e) { ok = false; }
        if (!ok) { try { ta.focus(); ta.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; } }
        this.status(ok ? 'Copied. Send it to the other player.' : 'Could not copy: select the code and press Ctrl+C.', !ok);
    }

    listEl() {
        const S = this.session, ul = el('ul', 'mplist');
        for (const p of S.players.values()) {
            const li = el('li');
            const dot = el('i'); dot.style.background = hex(p.col);
            li.appendChild(dot);
            li.appendChild(el('span', '', `${p.nick}${p.id === S.me ? ' (you)' : ''}${p.id === 0 ? ' - host' : ''}`));
            if (p.ai) li.appendChild(el('span', 'ai', 'AI'));
            else li.appendChild(el('span', 'ed', EDNAME[p.ed] || p.ed));
            const R = this.remotes.get(p.id);
            if (R && R.lost) li.appendChild(el('span', 'ed', 'connection lost...'));
            else if (p.kind) li.appendChild(el('span', 'ed', KIND_TEXT[p.kind]));
            // (round 31) ready in the lobby, and each joiner's line as the host sees it
            const l = S.lobby.get(p.id);
            if (l && l.ready) li.appendChild(el('span', 'ok', 'ready'));
            const ln = S.role === 'host' && p.id !== S.me ? S.line(p.id) : null;
            if (ln) { const q = quality(ln); li.appendChild(el('span', 'ed', `${q.ms} ms, ${q.name}`)); }
            if (S.role === 'host' && p.id !== S.me) li.appendChild(btn('Remove', () => { S.kick(p.id); this.render(); if (this.roomCode && !p.ai) this.status(`${p.nick} was removed. If they know the room code, press New room code so they cannot come back.`); }));
            ul.appendChild(li);
        }
        return ul;
    }

    // (round 31) what the watchdogs noticed lately (net/watchdogs.js), for the curious and for support
    watchEl() {
        const d = el('details');
        const W = this.watch, n = W ? W.log.length : 0;
        d.appendChild(el('summary', 'small', `Session health (${n ? `${n} note${n > 1 ? 's' : ''}` : 'all well'})`));
        if (W) for (const l of W.log.slice(-8).reverse()) d.appendChild(el('p', 'small', `${l.fixed ? 'Fixed' : 'Noticed'}: ${l.name}: ${l.note}`));
        return d;
    }
    // (round 31) the lobby: ready, car, outfit; the host's mode
    lobbyEl() {
        const S = this.session, M = this.modes, my = M.my(), st = el('div', 'mpstep mplobby');
        st.appendChild(el('h3', '', 'Lobby'));
        const r1 = el('div', 'mprow');
        r1.appendChild(btn(my.ready ? 'Ready (press to undo)' : 'I am ready', () => { M.setMine({ ready: !my.ready }); this.render(); }, my.ready ? '' : 'primary'));
        const car = el('select'); car.id = 'mpcar'; car.setAttribute('aria-label', 'Your car');
        for (const k of carChoices()) { const o = el('option', '', SPECS[k] && SPECS[k].name ? SPECS[k].name : k); o.value = k; if (k === my.car) o.selected = true; car.appendChild(o); }
        car.addEventListener('change', () => M.setMine({ car: car.value }));
        r1.appendChild(el('label', '', 'Car')); r1.appendChild(car);
        if (this.pack.outfits.length) {
            const of = el('select'); of.id = 'mpoutfit'; of.setAttribute('aria-label', 'Your outfit');
            this.pack.outfits.forEach((o, i) => { const op = el('option', '', o.name); op.value = String(i); if (i === my.outfit) op.selected = true; of.appendChild(op); });
            of.addEventListener('change', () => M.setMine({ outfit: Number(of.value) }));
            r1.appendChild(el('label', '', 'Outfit')); r1.appendChild(of);
        }
        st.appendChild(r1);
        const mo = S.mode || { m: 'free' };
        const now = { free: 'Free roam', race: 'A race', coop: 'A co-op taxi job' }[mo.m] + (mo.state === 'done' ? ' (finished)' : '');
        st.appendChild(el('p', 'small', `Now: ${now}.`));
        if (S.role === 'host') {
            const r2 = el('div', 'mprow');
            const races = M.raceList();
            const sel = el('select'); sel.id = 'mprace'; sel.setAttribute('aria-label', 'Race');
            for (const r of races) { const o = el('option', '', r.name); o.value = String(r.id); sel.appendChild(o); }
            if (races.length) { r2.appendChild(sel); r2.appendChild(btn('Start race', () => { M.start('race', Number(sel.value)); this.game.ui.pop(); this.game.resume && this.game.resume(); }, 'primary')); }
            r2.appendChild(btn('Start co-op taxi job', () => { M.start('coop'); this.game.ui.pop(); this.game.resume && this.game.resume(); }));
            if (mo.m !== 'free') r2.appendChild(btn('Back to free roam', () => { M.start('free'); this.render(); }));
            st.appendChild(r2);
            st.appendChild(el('p', 'small', M.allReady() ? 'Everyone is ready.' : 'Waiting for everyone to be ready (you can start anyway).'));
        }
        return st;
    }

    renderHost(box) {
        const S = this.session;
        box.appendChild(el('h3', '', `Your session (${S.count} of ${S.max})`));
        if (this.roomCode) {
            const r = el('div', 'mpstep');
            const p = el('p'); p.innerHTML = 'Room code: <b class="mproom"></b>. Friends type it in <i>Join a session</i>. Up to 8 players; only people with the code can join, and you can remove anyone.';
            p.querySelector('.mproom').textContent = this.roomCode;
            r.appendChild(p);
            r.appendChild(btn('Copy room code', () => { const ta = el('textarea'); ta.value = this.roomCode; this.copy(ta); }));
            // (round 31) a new code: someone removed who still knows the old one cannot come back; the players in stay in
            r.appendChild(btn('New room code', () => this.newRoomCode()));
            box.appendChild(r);
        }
        box.appendChild(this.listEl());
        box.appendChild(this.lobbyEl());
        box.appendChild(this.watchEl());
        if (!this.roomCode) {
            const r = el('div', 'mpstep');
            r.appendChild(el('p', '', 'A room code lets friends join by typing six letters (uses the public meeting services).'));
            r.appendChild(btn('Make a room code', () => this.startRoom(), 'primary'));
            box.appendChild(r);
        }
        const st = el('div', 'mpstep');
        if (!this.invite) {
            st.appendChild(el('p', '', 'To add a player, make an invite for them. Each invite works once, for one player.'));
            st.appendChild(btn('Invite a player', () => this.makeInvite(), 'primary'));
        } else {
            const p1 = el('p'); p1.innerHTML = '<b>1.</b> Send this invite code to the player (show them the screen, or use a message app you both already use). An invite code needs no meeting service: use it when the room code does not work.';
            st.appendChild(p1);
            st.appendChild(this.codeBox(this.invite, 'Invite code'));
            const p2 = el('p'); p2.innerHTML = '<b>2.</b> They paste it in <i>Join a session</i> and send you back an answer code. Paste it here:';
            st.appendChild(p2);
            const ta = this.pasteBox('mpanswer', 'Paste the answer code');
            st.appendChild(ta);
            const r = el('div', 'mprow');
            r.appendChild(btn('Connect', async () => { const res = await S.answer(ta.value); if (res.error) this.status(res.error, true); }, 'primary'));
            r.appendChild(btn('New invite', () => this.makeInvite()));
            st.appendChild(r);
        }
        box.appendChild(st);
        this.renderAi(box);
        const row = el('div', 'menu row');
        row.appendChild(btn('Leave session', () => this.leave()));
        const back = el('button', '', 'Back to the game'); back.type = 'button'; back.dataset.act = 'back'; back.addEventListener('click', () => this.game.ui.pop());
        row.appendChild(back);
        box.appendChild(row);
    }

    // AI players: a code to type, or a new one; works alone (no network at all) or in a session the player hosts
    renderAi(box) {
        const st = el('div', 'mpstep');
        st.appendChild(el('h3', '', 'Play with AI players'));
        if (this.crew) {
            const c = el('div', 'mprow');
            c.appendChild(el('span', '', `AI session code: ${this.crew.spec.code}`));
            st.appendChild(c);
            st.appendChild(this.codeBox(this.crew.spec.code, 'AI session code'));
            st.appendChild(el('p', 'small', 'Share it: the same code gives the same city, time, weather and AI players. Remove an AI player with Remove; Leave session ends them all.'));
        } else {
            st.appendChild(el('p', 'small', `Type an AI session code (like AI-MIA-6-K7Q2) or make a new one. AI players drive, race, do stunts, walk about, wave and send quick messages, give rides, and come and go like people. No internet is used.${MINI ? ` The Mini edition takes at most ${MINI_MAX} AI players at once.` : ''}`));
            const r = el('div', 'mprow');
            const inp = el('input'); inp.type = 'text'; inp.id = 'mpaicode'; inp.maxLength = 24; inp.placeholder = 'AI-MIA-6-K7Q2'; inp.autocomplete = 'off'; inp.spellcheck = false;
            r.appendChild(inp);
            r.appendChild(btn('Load', () => this.loadAi(inp.value), 'primary'));
            r.appendChild(btn('New code', () => { inp.value = makeAiCode(CITY, MINI ? MINI_MAX : 6); }));
            st.appendChild(r);
        }
        box.appendChild(st);
    }

    joinScreen() { this.joining = true; this.answerCode = null; this.render(); const t = document.getElementById('mpinvite'); if (t) t.focus(); }
    renderJoin(box) {
        {
            const rs = el('div', 'mpstep');
            rs.appendChild(el('p', '', 'Type the host\'s room code:'));
            const r = el('div', 'mprow');
            const inp = el('input'); inp.type = 'text'; inp.id = 'mproom'; inp.maxLength = 8; inp.placeholder = 'KQ7-42M'; inp.autocomplete = 'off'; inp.spellcheck = false;
            r.appendChild(inp);
            r.appendChild(btn('Join room', () => this.joinByRoom(inp.value), 'primary'));
            rs.appendChild(r);
            rs.appendChild(el('p', 'small', 'Or, if a room code cannot connect, the host makes an invite code (always works on the same network):'));
            box.appendChild(rs);
        }
        const st = el('div', 'mpstep');
        const p1 = el('p'); p1.innerHTML = '<b>1.</b> Paste the host\'s invite code:';
        st.appendChild(p1);
        const ta = this.pasteBox('mpinvite', 'Paste the invite code');
        st.appendChild(ta);
        const r = el('div', 'mprow');
        r.appendChild(btn('Make my answer code', () => this.join(ta.value), 'primary'));
        st.appendChild(r);
        box.appendChild(st);
    }
    renderJoined(box) {
        const S = this.session;
        if (S.me < 0) {
            const st = el('div', 'mpstep');
            const p2 = el('p'); p2.innerHTML = '<b>2.</b> Send this answer code back to the host. They paste it and press Connect.';
            st.appendChild(p2);
            if (this.answerCode) st.appendChild(this.codeBox(this.answerCode, 'Answer code'));
            box.appendChild(st);
        } else {
            box.appendChild(el('h3', '', `In ${this.hostNick()}'s session (${S.count} of ${MAX_PLAYERS})`));
            box.appendChild(this.listEl());
            box.appendChild(this.lobbyEl());
            box.appendChild(this.watchEl());
        }
        const row = el('div', 'menu row');
        row.appendChild(btn('Leave session', () => this.leave()));
        const back = el('button', '', 'Back to the game'); back.type = 'button'; back.dataset.act = 'back'; back.addEventListener('click', () => this.game.ui.pop());
        row.appendChild(back);
        box.appendChild(row);
    }
    hostNick() { const h = this.session && this.session.players.get(0); return h ? h.nick : 'the host'; }

    settings() { return this.game.settings; }

    // ================================================================== starting and ending
    newSession() {
        const g = this.game, s = this.settings();
        const nickIn = document.getElementById('mpnick');
        if (nickIn) { s.mpNick = cleanNick(nickIn.value, ''); saveSettings(g.settings); }
        const S = this.makeSession(s);
        // (round 31) the watchdogs (net/watchdogs.js): on the session's own tick, within a time budget
        this.watch = new Watch(this.watchContext(S), { budget: MINI ? 0.3 : 0.6 });
        S.onTick = (now) => { if (this.session === S) this.watch.step(now); };
        S.bwCap = MINI ? 6000 : 16000;
        return S;
    }
    makeSession(s) {
        return new Session({
            nick: s.mpNick || 'Player', ed: String(window.__NH_EDITION || 'full').slice(0, 8), city: CITY, build: String(window.__NH_BUILD || ''),
            iceServers: stunOn(s) ? [{ urls: STUN_SERVERS }] : [], hz: HZ,
            getState: () => this.getState(), getWorld: () => this.getWorld(),
            onEvent: (type, a, b, c) => this.onEvent(type, a, b, c),
            // (round 31) Mini: fewer entities in one update, and the traffic near
            max: MINI ? MINI_HOST_MAX : MAX_PLAYERS, budget: MINI ? 16 : 40, trafficR: MINI ? 120 : TRAFFIC_R, shareR: SHARE_R,
            getTraffic: s.mpShareTraffic === false ? null : () => this.shared.gather(),
        });
    }

    // opts.room false: no room code yet (an AI session: no network at all until the player asks for a room or an invite)
    host(opts = {}) {
        if (this.session && this.session.active) return;
        const S = this.session = this.newSession();
        S.host();
        this.invite = null; this.roomCode = null;
        this.status('You are hosting. Invite a player to start.');
        if (opts.room !== false) this.startRoom(opts.code); else this.render();
    }
    // The room code: through the owner's room server when the build has one, otherwise the public meeting services
    startRoom(given) {
        const S = this.session;
        if (!S || !S.active || S.role !== 'host' || this.room || this.roomCode) return;
        // (Phase 2/3, only in a build with a room server: a room code, and relay passes for strict networks)
        const base = signalBase();
        if (base) {
            relayServers(base).then((list) => { if (list.length) S.iceServers = [...S.iceServers, ...list]; });
            this.room = hostRoom(base, S, (code) => { this.roomCode = code; S.room = code; this.knownRoom = code; this.status(`Room code ${code}: friends type it in Join a session.`); this.refreshSoon(); }, (t, bad) => this.status(t, bad));
        } else {
            // (no server of ours: the room code is made here, and the public meeting services carry the sealed notes)
            const code = this.roomCode = given || makeRoomCode();
            S.room = code; this.knownRoom = code;
            roomKeys(code).then((room) => {
                if (this.session !== S || !S.active) return;
                this.room = hostOnTrackers(trackerList(this.settings().mpTrackers), room, (c) => S.acceptOffer(c), (t, bad) => this.status(t, bad));
            });
            this.status(`Room code ${code}: friends type it in Join a session.`);
        }
        this.render();
    }
    // (round 31) The host changes the room code: the old one stops working at once (the meeting services are left), the
    // players already in the session stay. For after removing someone who knows the code.
    newRoomCode() {
        const S = this.session;
        if (!S || S.role !== 'host' || signalBase()) return;
        if (this.room) { this.room.close(); this.room = null; }
        this.roomCode = null; S.room = '';
        this.startRoom();
        this.status(`New room code ${this.roomCode}: the old code no longer works. Players in the session stay.`);
    }
    // A room code typed in Join, found on the public meeting services (no server of ours)
    // (round 31) opts: { tok: a token to come back with, ms: how long to look, quiet: no error shown }. true when found.
    async joinByTrackers(text, opts = {}) {
        const code = parseRoomCode(text);
        if (!code) { this.status('A room code has six letters and digits, like K7M-42Q.', true); return false; }
        const S = this.session = this.newSession();
        if (opts.tok) S.tok = opts.tok;
        this.knownRoom = code;
        if (!opts.quiet) this.status('Looking for the room...');
        const r = await S.joinOffer();
        if (r.error) { this.session = null; if (!opts.quiet) this.status(r.error, true); return false; }
        const room = await roomKeys(code);
        const a = await joinOnTrackers(trackerList(this.settings().mpTrackers), room, r.code, opts.ms);
        if (this.session !== S) return false;
        if (a.error) { S.end('left'); this.session = null; if (!opts.quiet) this.status(a.error, true); return false; }
        this.via = a.via;
        const e = await S.joinAnswer(a.code);
        if (e.error) { S.end('left'); this.session = null; if (!opts.quiet) this.status(e.error, true); return false; }
        this.joining = false;
        this.status('Found the room: connecting to the host...');
        this.render();
        return true;
    }

    // (round 31) Back into the session after a drop, or to the new host when the host left: by the room code, again and
    // again until REJOIN_MS. becomeHost: this player takes over as the host if nobody answers within `hostAfter` ms.
    async comeBack(code, why, tok, hostAfter = -1) {
        const until = performance.now() + REJOIN_MS;
        const R = this.rejoin = { code, until, tries: 0, why };
        (this.rejoinTimes || (this.rejoinTimes = [])).push(performance.now());
        this.render && this.root && this.render();
        await new Promise((res) => setTimeout(res, why === 'host' ? 2500 : 800));
        while (this.rejoin === R && performance.now() < until) {
            R.tries++;
            const t0 = performance.now();
            this.status(why === 'host' ? `Joining the new host (try ${R.tries})...` : `Connection lost: reconnecting (try ${R.tries})...`);
            const left = until - performance.now(), ms = hostAfter >= 0 && R.tries === 1 ? hostAfter : Math.min(20000, left);
            const ok = await this.joinByTrackers(code, { tok, ms: Math.max(3000, ms), quiet: true });
            if (this.rejoin !== R) return;
            if (ok) {
                const inn = await new Promise((res) => { const t = setInterval(() => { const S = this.session; if (!S || !S.active) { clearInterval(t); res(false); } else if (S.me >= 0) { clearInterval(t); res(true); } }, 200); });
                if (inn) { this.rejoin = null; this.rejoinStats = { ms: Math.round(performance.now() - t0), tries: R.tries, why }; return; }
            }
            if (hostAfter >= 0) {
                // nobody answered: this player is the new host, on the same room code
                this.rejoin = null;
                this.host({ code });
                this.game.ui.toast('You are the new host: the others are coming back to you', { kind: 'good', secs: 4.5 });
                this.rejoinStats = { ms: 0, tries: R.tries, why: 'became-host' };
                this.migrated = { from: 'lost', at: performance.now() };
                return;
            }
            await new Promise((res) => setTimeout(res, 1500));
        }
        if (this.rejoin === R) { this.rejoin = null; this.status('Could not reconnect to the session. Join again with the room code when the host is back.', true); this.render && this.root && this.render(); }
    }
    // A room code typed in Join (with a room server of the owner's: server/cloudflare/)
    async joinByRoom(room) {
        if (this.session && this.session.active) return;
        const base = signalBase();
        if (!base) return this.joinByTrackers(room);
        const S = this.session = this.newSession();
        this.status('Looking for the room...');
        const list = await relayServers(base);
        if (list.length) S.iceServers = [...S.iceServers, ...list];
        const r = await joinRoom(base, room, (code) => S.join(code), (t, bad) => this.status(t, bad));
        if (r.error) { if (this.session === S) { if (S.active) S.leave('left'); this.session = null; } this.status(r.error, true); return; }
        this.joining = false;
        this.status('Connecting to the host...');
        this.render();
    }
    async makeInvite() {
        const S = this.session;
        if (!S || S.role !== 'host') return;
        this.status('Making an invite...');
        const r = await S.invite();
        if (r.error) { this.status(r.error, true); return; }
        this.invite = r.code;
        this.status('Invite ready.');
        this.render();
    }

    async join(code) {
        if (this.session && this.session.active) return;
        if (!String(code || '').trim()) { this.status('Paste the invite code first.', true); return; }
        const S = this.session = this.newSession();
        this.status('Reading the invite...');
        const r = await S.join(code);
        if (r.error) { this.session = null; this.status(r.error, true); return; }
        this.answerCode = r.code;
        this.joining = false;
        this.status('Waiting for the host to paste your answer code...');
        this.render();
    }

    // An AI session code: AI players in this game (hosting, with no connection at all unless the player invites people)
    loadAi(text) {
        const spec = parseAiCode(text);
        if (spec.error) { this.status(spec.error, true); return false; }
        const S0 = this.session;
        if (S0 && S0.active && S0.role !== 'host') { this.status('AI players are added by the host of a session. Leave this session first.', true); return false; }
        if (spec.city !== CITY) {
            if (S0 && S0.active) { this.status(`This code is for another city. Leave the session first; the game then travels there.`, true); return false; }
            if (!cityCarried(spec.city)) { this.status(`This code is for a city this edition does not have${MINI || window.__NH_EDITION === 'light' ? ' (Light and Mini play the other cities with the Content pack)' : ''}.`, true); return false; }
            try { sessionStorage.setItem('sbs.aicode', spec.code); sessionStorage.setItem('sbs.arrive', 'play'); } catch (e) { /* the code is typed again */ }
            this.status('Travelling to the city of this code...');
            if (this.game.save) try { this.game.save('auto', true); } catch (e) { /* not essential */ }
            chooseCity(spec.city);
            return true;
        }
        if (!S0 || !S0.active) this.host({ room: false });
        if (this.crew) this.crew.stop();
        const crew = this.crew = new AiCrew(this, spec, MINI ? MINI_MAX : 7);
        this.session.stepBots = (dt) => (this.crew === crew ? crew.step(dt) : null);
        // the code's time and weather
        const g = this.game, w = g.world.weather;
        g.hour = crew.plan.hour;
        if (w && w.set) { if (this.heldWx === null) this.ownWx = w.setting; this.heldWx = crew.plan.wx; w.setting = crew.plan.wx; w.set(crew.plan.wx); }
        this.status(`AI session ${spec.code}: ${crew.max} AI player${crew.max > 1 ? 's' : ''} joining${crew.max < spec.n ? ` (the Mini edition takes ${crew.max} of the ${spec.n})` : ''}.`);
        this.render && this.root && this.render();
        return true;
    }

    leave() {
        this.rejoin = null;
        if (this.session) this.session.leave('left');
        this.status('You left the session.');
    }

    // The session is over for this game: everyone else goes, the clock and weather come back.
    cleanup() {
        if (this.crew) { this.crew = null; }
        this.modes.stop();
        this.shared.stop();
        if (this.netEl) this.netEl.style.display = 'none';
        this.lastSent = null;
        if (this.room) { this.room.close(); this.room = null; }
        this.roomCode = null; this.via = null; this.connKind = '';
        if (!this.rejoin) this.knownRoom = null;
        for (const id of [...this.remotes.keys()]) this.removeRemote(id);
        if (this.ride) this.unride(true);
        if (this.heldWx !== null) {
            const w = this.game.world.weather, setting = this.ownWx || this.settings().weather || 'auto';
            if (w && w.set) { w.setting = setting; w.set(setting); }
            this.heldWx = null;
        }
        this.world = null;
        this.invite = null; this.answerCode = null;
        this.lastLook = undefined;
        if (this.quickOpen) this.toggleQuick();
        this.session = null;
    }

    // ================================================================== what the session says
    onEvent(type, a, b, c) {
        const g = this.game, ui = g.ui, S = this.session;
        if (type === 'status') { this.status(a); if (this.root && !this.root.classList.contains('hidden') && S && S.role === 'host') this.refreshSoon(); return; }
        // (round 31)
        if (type === 'traffic') { this.shared.onCar(a, b, c); return; }
        if (type === 'tgone') { this.shared.gone(a); return; }
        if (type === 'lob') { this.onOutfit(a.id, a.outfit); this.refreshSoon(); return; }
        if (type === 'mode') { this.modes.onMode(a); return; }
        if (type === 'cp' || type === 'jobp') { this.modes.onClaim(a); return; }
        if (type === 'res') { this.modes.onResults(a); return; }
        if (type === 'fix') { this.modes.onFix(a); return; }
        if (type === 'rejoin') { ui.toast(`*${a.nick}* is back`, { kind: 'good', secs: 3 }); return; }
        if (type === 'welcome') {
            this.rejoin = null;
            if (a.room) this.knownRoom = a.room;
            for (const p of S.players.values()) if (p.id !== S.me) this.remote(p);
            for (const l of S.lobby.values()) this.onOutfit(l.id, l.outfit);
            // (join in progress) the mode now running
            if (a.mode && a.mode.m !== 'free') setTimeout(() => { if (this.session === S) this.modes.onMode(a.mode); }, 0);
            this.world = { hour: a.hour, rate: a.rate, wx: a.wx, at: performance.now() };
            this.applyWx(a.wx);
            this.status(`Connected to ${this.hostNick()}'s session.`);
            const hp = S.hostPeer;
            if (hp) hp.kind().then((k) => { const h = S.players.get(0); if (h) h.kind = k; this.connKind = k; if (k) this.status(`Connected to ${this.hostNick()}'s session, ${KIND_TEXT[k]}${this.via ? ` (found through ${new URL(this.via).hostname})` : ''}.`); this.refreshSoon(); });
            ui.toast(`Joined *${this.hostNick()}*'s session`, { kind: 'good', secs: 4 });
            this.lastLook = undefined;
            this.refreshSoon();
            return;
        }
        if (type === 'join' && a.peer) a.peer.kind().then((k) => { a.kind = k; this.refreshSoon(); });
        if (type === 'join') { if (S.role === 'host' && !a.ai) this.invite = null; this.remote(a); ui.toast(`*${a.nick}* joined`, { kind: 'good', secs: 3.5 }); this.refreshSoon(); return; }
        if (type === 'leave') {
            if (this.ride && this.ride.id === a.id) this.unride(true);
            this.removeRemote(a.id);
            ui.toast(b === 'kicked' ? `*${a.nick}* was removed by the host` : b === 'lost' ? `*${a.nick}* lost connection` : `*${a.nick}* left`, { kind: 'info', secs: 3.5 });
            this.refreshSoon();
            return;
        }
        if (type === 'state') { const R = this.remotes.get(a); if (R) R.track.push(b, performance.now()); return; }
        if (type === 'car') { const R = this.remotes.get(a); if (R) this.setCar(R, b); return; }
        if (type === 'ride') {
            const R = this.remotes.get(a);
            if (!R) return;
            R.riding = b;
            if (b === S.me) ui.toast(`*${R.nick}* is riding with you`, { kind: 'info', secs: 3 });
            return;
        }
        if (type === 'ev') { const R = this.remotes.get(a); if (R) this.remoteEvent(R, b, c); return; }
        if (type === 'world') { this.world = { hour: a.hour, rate: a.rate, wx: a.wx, at: performance.now(), ht: a.ht }; if (a.room) this.knownRoom = a.room; this.applyWx(a.wx); return; }
        if (type === 'stale') { const R = this.remotes.get(a); if (R) { R.lost = b; if (R.tag) R.tag.classList.toggle('lost', b); this.setTag(R); } return; }
        if (type === 'ended') {
            const why = a, m = b;
            const text = {
                host: 'The host ended the session.', kicked: 'The host removed you from the session.', lost: 'The connection to the session was lost.',
                version: `The host has SBS multiplayer version ${m && m.v}; this game has version ${PROTO}. Both players need the same version: update the older game.`,
                city: `The host is playing in ${cityName(m && m.city)}. Choose that city on the title screen first${MINI || window.__NH_EDITION === 'light' ? ' (Light and Mini play the other cities with the Content pack)' : ''}.`,
                full: `This session is full (${MAX_PLAYERS} players).`,
                removed: 'The host removed you from this session earlier: you cannot come back to it.',
                noconnect: 'Could not connect. You may be on different networks, or the network blocks direct connections (common on school Wi-Fi). Try the same Wi-Fi, check that "Internet connection help" is on in both games, and make a new invite. You can also play with AI players (an AI session code) meanwhile.',
                left: 'You left the session.',
            }[why] || 'The session ended.';
            const wasIn = S && S.me >= 0;
            // (round 31) a joiner who lost the host, or whose host left: back by the room code, to the same host or to the
            // new one (the player who joined first, of the people left, becomes the host)
            const code = this.knownRoom, tok = S && S.tok;
            if (S && S.role === 'join' && wasIn && code && (why === 'lost' || why === 'host')) {
                const people = [...S.players.values()].filter((p) => !p.ai && p.id !== 0).map((p) => p.id).sort((x, y) => x - y);
                const next = people[0];
                this.cleanup();
                this.knownRoom = code;
                if (why === 'host' && next === S.me) {
                    this.host({ code });
                    ui.toast('The host left: you are the new host. The others are coming back to you', { kind: 'good', secs: 5 });
                    this.migrated = { from: 'host', at: performance.now() };
                } else {
                    ui.toast(why === 'host' ? 'The host left: joining the new host...' : 'Connection lost: reconnecting...', { kind: 'info', secs: 4 });
                    // (the first to have joined waits less, then takes over as host if nobody answers)
                    this.comeBack(code, why, why === 'lost' ? tok : null, next === S.me ? 10000 : -1);
                }
                if (this.root && !this.root.classList.contains('hidden')) this.render();
                return;
            }
            // (a removed player whose comeback the host refused: stop trying to come back)
            if (why === 'kicked') this.rejoin = null;
            this.cleanup();
            this.status(text, why !== 'left');
            if (why !== 'left' && (wasIn || why !== 'noconnect')) ui.toast(text, { kind: why === 'left' ? 'info' : 'bad', secs: 5 });
            if (this.root && !this.root.classList.contains('hidden')) this.render();
        }
    }
    refreshSoon() {
        if (this._rt) return;
        // (not while the player is typing or pasting in one of the screen's boxes: that would wipe it)
        this._rt = setTimeout(() => {
            this._rt = 0;
            if (!this.root || this.root.classList.contains('hidden')) return;
            const a = document.activeElement, typing = a && this.root.contains(a) && ((a.tagName === 'TEXTAREA' && !a.readOnly) || a.tagName === 'INPUT') && a.value;
            if (typing) { this.refreshSoon(); return; }
            this.render();
        }, 150);
    }

    // (joiner) the host's weather, held: the weather's own setting is set to it (the weather goes back to its setting
    // every frame, world/weather/weather.js update), and the player's own setting comes back on leaving (cleanup)
    applyWx(wx) {
        const w = this.game.world.weather;
        if (!w || !w.set || this.session.role === 'host' || wx === this.heldWx) return;
        if (this.heldWx === null) this.ownWx = w.setting;
        this.heldWx = wx;
        w.setting = wx;
        w.set(wx);
    }

    // ================================================================== this player, as sent
    getState() {
        const g = this.game, t = Math.round(performance.now());
        if (g.state !== 'playing' && g.state !== 'paused' && g.state !== 'modal') return null;
        // what this player drives: told when it changes
        const v = g.mode === 'drive' ? g.vehicle : null;
        const look = v ? lookOf(v) : null, key = look ? JSON.stringify(look) : '';
        if (key !== this.lastLook && this.session && this.session.me >= 0) { this.lastLook = key; this.session.sendEvent({ t: 'car', car: look }); }
        if (this.ride) { this.lastSent = null; return ['s', 0, t, 2, this.ride.id]; }
        // (round 31) a jump of MOVED_M or more since the last state: a teleport, shown at once by the others (FLAG_MOVED)
        const moved = (x, z) => { const L = this.lastSent, far = L && L.mode === (v ? 1 : 0) && Math.hypot(x - L.x, z - L.z) > MOVED_M; this.lastSent = { x, z, mode: v ? 1 : 0 }; return far ? 128 : 0; };
        if (v && v.group) {
            const p = v.group.position, q = v.group.quaternion, c = v.controls || {};
            const fs = v.forwardSpeed ? v.forwardSpeed() : (v.speed || 0);
            const steer = v.steerAngle !== undefined ? v.steerAngle : (v.steer || 0);
            const flags = (v.lightsOn ? 1 : 0) | ((c.brake || 0) > 0.1 ? 2 : 0) | (v.horn ? 4 : 0) | moved(p.x, p.z);
            return ['s', 0, t, 1, r2(p.x), r2(p.y), r2(p.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w), r2(fs || 0), r3(steer || 0), flags, r3(v.damage || 0)];
        }
        const pl = g.player;
        if (!pl) return null;
        const flags = (pl.onGround ? 1 : 0) | (pl.swimming ? 2 : 0) | (pl.knock > 0 ? 4 : 0) | moved(pl.pos.x, pl.pos.z);
        return ['s', 0, t, 0, r2(pl.pos.x), r2(pl.pos.y), r2(pl.pos.z), r3(pl.yaw), r2(pl.speed || 0), r2(pl.vel ? pl.vel.y : 0), flags];
    }

    getWorld() {
        const g = this.game, s = this.settings(), sky = g.world.sky;
        // (the Mini edition's Classic look has one fixed midday: its clock does not run)
        const rate = MINI && !MINI26_DAYNIGHT ? 0 : (24 / (Math.max(1, s.dayMinutes || 12) * 60)) * (sky && sky.clockRate ? sky.clockRate() : 1);
        const w = g.world.weather;
        // (the kind the host holds, when it holds one - the setting, a disaster - otherwise the kind of the sky over the host)
        const held = w && w.sim && w.sim.fix ? w.sim.fix : w && w.applied && w.applied !== 'auto' ? w.applied : null;
        return { hour: r3(g.hour || 0), rate: Math.round(rate * 1e6) / 1e6, wx: String(held || (w && w.kind) || 'clear').slice(0, 16) };
    }

    // ================================================================== friends
    remote(p) {
        if (this.remotes.has(p.id)) return this.remotes.get(p.id);
        const g = this.game;
        const R = { id: p.id, nick: p.nick, col: p.col, ed: p.ed, ai: !!p.ai, track: new Track(window.__NH_MP_SMOOTH === 'r30' ? { legacy: true } : {}), outfit: -1, s: {}, car: null, look: null, actor: null, tag: null, say: '', sayT: 0, emote: null, emoteT: 0, lost: false, riding: -1, hornWas: false, seat: null, M: new THREE.Matrix4() };
        if (g.people && g.people.actor) {
            const a = R.actor = g.people.actor({ shirt: p.col, pants: 0x1d2a44, shoes: 0xe8e8e8, hair: 0x1a1410 });
            a.fig.visible = false;
            a.update = (dt) => this.poseRemote(R, a, dt);
        }
        if (this.tags) {
            const tag = R.tag = el('div', 'mptag');
            tag.style.color = hex(p.col);
            R.nameEl = el('span', '', p.nick); R.sayEl = el('span', 'say', '');
            tag.appendChild(R.nameEl);
            if (R.ai) tag.appendChild(el('span', 'ai', 'AI'));      // (the owner may decide otherwise: design 10.9)
            tag.appendChild(R.sayEl);
            this.tags.appendChild(tag);
        }
        this.remotes.set(p.id, R);
        const pl = this.session && this.session.players.get(p.id);
        if (pl && pl.car) this.setCar(R, pl.car);
        return R;
    }

    removeRemote(id) {
        const R = this.remotes.get(id);
        if (!R) return;
        if (R.actor && this.game.people) { R.actor.fig.visible = false; this.game.people.release(R.actor); }
        if (R.car) this.dropCar(R);
        if (R.tag) R.tag.remove();
        this.remotes.delete(id);
    }

    // The car a friend drives now (look null: on foot; their last car stays where they left it until they take another).
    setCar(R, look) {
        if (!look) return;
        if (R.look && JSON.stringify(R.look) === JSON.stringify(look) && R.car) return;
        if (R.car) this.dropCar(R);
        R.look = look;
        if (look.type !== 'car' || !SPECS[look.kind]) return;      // (bikes, boats and aircraft: only the name tag, design 10.6)
        const g = this.game;
        let car;
        try {
            car = new Car(g.world, look.kind, { paint: look.paint, finish: look.finish, rim: look.rim, rimColor: look.rimColor, tint: look.tint, physical: false, wear: false, plate: 0, fuel: 1 });
        } catch (e) { console.warn('[multiplayer] car', look.kind, e); return; }
        car.mpRemote = true; car.hasDriver = true;
        for (const w of car.wheels) { w.grounded = true; w.comp = car.restComp; w.prevComp = car.restComp; }
        g.scene.add(car.group);
        R.car = car;
        R.seat = g.people && g.people.seatOf ? g.people.seatOf(car) : null;
    }
    dropCar(R) {
        const car = R.car;
        if (!car) return;
        if (this.ride && this.ride.id === R.id) this.unride(true);
        this.game.scene.remove(car.group);
        if (car.dispose) try { car.dispose(); } catch (e) { /* gone */ }
        R.car = null; R.seat = null;
    }

    remoteEvent(R, k, n) {
        const ui = this.game.ui;
        if (k === 'msg') { R.say = QUICK[n]; R.sayT = 4.5; this.setTag(R); ui.toast(`*${R.nick}*: ${QUICK[n]}`, { kind: 'info', secs: 4 }); }
        else if (k === 'emote') {
            const E = this.emoteDef(n);
            R.emote = E; R.emoteT = E[3];
            R.say = E[0]; R.sayT = Math.min(3, E[3]); this.setTag(R);
            if (R.actor && E[2] === 'upper' && E[1]) R.actor.anim.playUpperBody(E[1], E[3]);
        } else if (k === 'horn') this.honk(R);
    }
    honk(R) {
        const tr = this.game.traffic, s = R.s;
        if (tr && tr.honks && s && Number.isFinite(s.x)) tr.honks.push({ x: s.x, y: s.y, z: s.z });
    }

    setTag(R) {
        if (!R.tag) return;
        R.nameEl.textContent = R.lost ? `${R.nick} (connection lost...)` : R.nick;
        R.sayEl.textContent = R.sayT > 0 ? R.say : '';
    }

    // A friend's figure, each frame (inside game/people.js's update: game.people.actors). true: posed and drawn here.
    poseRemote(R, a, dt) {
        const fig = a.fig, s = R.s, people = this.game.people;
        if (!R.has || s.mode === 2) { fig.visible = false; return true; }
        if (s.mode === 1) {
            const car = R.car;
            if (!car || !R.seat) { fig.visible = false; return true; }
            fig.visible = true;
            people.seated(fig, a.anim, car, bodyMatrix(car, R.M), R.seat, dt, false);
            fig.solve(); fig.draw();
            return true;
        }
        fig.visible = true;
        fig.parent = null;
        if (R.wasSeated) { R.wasSeated = false; fig.setIK('handL', null); fig.setIK('handR', null); fig.setIK('footL', null); fig.setIK('footR', null); }
        fig.pos.set(s.x, s.y, s.z); fig.yaw = s.yaw;
        const an = a.anim;
        if (s.flags & 4) an.play('down', { k: 1, spin: 0 }, 0.15);
        else if (s.flags & 2) an.play(s.speed < 0.5 ? 'tread' : 'breaststroke', {}, 0.4);
        else if (!(s.flags & 1)) an.play('air', { vy: s.vy }, 0.12);
        else if (R.emoteT > 0 && R.emote && R.emote[2] === 'body' && s.speed < 0.5) an.play(R.emote[1], {}, 0.3);
        else an.move(s.speed, dt);
        return false;
    }

    // ================================================================== each frame (a game system: only while playing)
    update(dt) {
        if (!this.session) return;
        const g = this.game, now = performance.now(), S = this.session;
        // the host's clock (joiner)
        if (S.role === 'join' && this.world) {
            // (round 31) on the host's clock: every joiner shows the same time, whatever their line
            const w = this.world, since = w.ht !== undefined && S.clock.ok ? S.hostNow(now) - w.ht : now - w.at;
            g.hour = (((w.hour + w.rate * since / 1000) % 24) + 24) % 24;
        }
        this.modes.update(dt);
        if (S.role === 'join') this.shared.update();
        this.netBars(now);
        // quick messages and emotes: the panel takes the number keys while it is open
        if (this.quickOpen) this.quickKeys();
        // the horn, heard by the others (sent when it starts)
        const v = g.mode === 'drive' ? g.vehicle : null;
        const horn = !!(v && v.horn);
        if (horn && !this.hornOn && S.me >= 0) S.sendEvent({ t: 'ev', k: 'horn', n: 1 });
        this.hornOn = horn;
        const cam = g.camera, W = window.innerWidth, H = window.innerHeight;
        let hint = '';
        let delays = 0, nd = 0;
        for (const R of this.remotes.values()) {
            const s = R.s;
            R.has = R.track.sample(now, s) && !R.hidden;
            if (R.has) { delays += R.track.delay; nd++; }
            if (R.sayT > 0 && (R.sayT -= dt) <= 0) this.setTag(R);
            if (R.emoteT > 0) R.emoteT -= dt;
            if (!R.has) { if (R.tag) R.tag.style.transform = 'translate(-9999px,0)'; continue; }
            // a passenger rides where their driver's car is
            if (s.mode === 2) {
                const D = this.remotes.get(s.driver), dc = D && D.car;
                if (dc) { s.x = dc.group.position.x; s.y = dc.group.position.y + 0.4; s.z = dc.group.position.z; }
                else if (s.driver === S.me && g.vehicle && g.vehicle.group) { const p = g.vehicle.group.position; s.x = p.x; s.y = p.y + 0.4; s.z = p.z; }
            }
            if (s.mode === 1 && R.car) {
                const car = R.car;
                car.pos.set(s.x, s.y, s.z); car.quat.set(s.qx, s.qy, s.qz, s.qw);
                car.prevPos.copy(car.pos); car.prevQuat.copy(car.quat);
                car.vel.set(0, 0, 1).applyQuaternion(car.quat).multiplyScalar(s.speed);
                car.steerAngle = s.steer;
                car.lightsOn = !!(s.flags & 1);
                car.controls.brake = s.flags & 2 ? 1 : 0;
                car.damage = s.damage;
                for (let i = 0; i < car.wheels.length; i++) { const w = car.wheels[i]; w.omega = s.speed / w.r; w.steer = w.front ? s.steer : 0; }
                car.driver = 'remote'; car.hasDriver = true;
                car.syncVisual(1, dt);
                R.wasSeated = true;
                const hornOn = !!(s.flags & 4);
                if (hornOn && !R.hornWas) this.honk(R);
                R.hornWas = hornOn;
            } else if (R.car) { R.car.driver = null; R.car.hasDriver = false; R.car.controls.brake = 0; if (R.car.vel.lengthSq() > 0) { R.car.vel.set(0, 0, 0); for (const w of R.car.wheels) w.omega = 0; } R.car.syncVisual(1, dt); }
            // ride along: next to a friend's car that they are driving
            if (!this.ride && g.mode === 'foot' && s.mode === 1 && R.car && g.player.visible) {
                const d = R.car.group.position.distanceTo(g.player.pos) - (R.car.hw || 1);
                if (d < RIDE_REACH) hint = `F: ride with ${R.nick}`;
            }
            // the name tag
            if (R.tag) {
                const off = s.mode === 1 ? 2.1 : 2.15;
                _v.set(s.x, s.y + off, s.z);
                const dist = _v.distanceTo(cam.position);
                _v.project(cam);
                if (_v.z > 1 || dist > 180 || (this.ride && this.ride.id === R.id && s.mode === 1)) R.tag.style.transform = 'translate(-9999px,0)';
                else R.tag.style.transform = `translate(${Math.round((_v.x * 0.5 + 0.5) * W)}px, ${Math.round((-_v.y * 0.5 + 0.5) * H)}px) translate(-50%, -100%)`;
            }
        }
        S.viewDelay = nd ? delays / nd : 0;
        // riding: the player goes where the car goes (hidden); the camera follows it (the rig's foot() above)
        if (this.ride) {
            const R = this.remotes.get(this.ride.id);
            if (!R || !R.car || (R.has && R.s.mode !== 1)) this.unride(false);
            else {
                const p = R.car.group.position;
                g.player.place(p.x, p.y, p.z, R.car.yaw);
                g.player.setVisible(false);
                hint = 'F: get out';
            }
        }
        if (hint) g.ui.hint(hint);
    }

    // ================================================================== riding along
    // F was pressed on foot: ride in the nearest friend's car, or get out of it. True when the key was used here.
    rideKey() {
        const g = this.game;
        if (this.ride) { this.unride(false); return true; }
        if (g.mode !== 'foot') return false;
        let best = null, bd = RIDE_REACH;
        for (const R of this.remotes.values()) {
            if (!R.car || !R.has || R.s.mode !== 1) continue;
            const d = R.car.group.position.distanceTo(g.player.pos) - (R.car.hw || 1);
            if (d < bd) { bd = d; best = R; }
        }
        if (!best) return false;
        let riders = 0;
        for (const R of this.remotes.values()) if (R.has && R.s.mode === 2 && R.s.driver === best.id) riders++;
        if (riders >= SEATS) { g.ui.message(`${best.nick}'s car is full`, 2); return true; }
        this.ride = { id: best.id };
        g.player.setVisible(false);
        this.session.sendEvent({ t: 'ride', car: best.id });
        g.ui.message(`Riding with ${best.nick}. F to get out`, 2.5);
        return true;
    }
    unride(quiet) {
        const g = this.game, R = this.ride && this.remotes.get(this.ride.id);
        this.ride = null;
        if (R && R.car) {
            const c = R.car.group, side = (R.car.hw || 1) + 0.9;
            _v.set(-1, 0, 0).applyQuaternion(c.quaternion);
            const x = c.position.x + _v.x * side, z = c.position.z + _v.z * side;
            g.player.place(x, g.world.groundAt(x, z, c.position.y + 2), z, R.car.yaw);
        }
        g.player.setVisible(true);
        if (this.session && this.session.active) this.session.sendEvent({ t: 'ride', car: -1 });
        if (!quiet) g.ui.message('Out of the car', 1.5);
    }

    // ================================================================== quick messages and emotes (F4)
    toggleQuick() {
        // (round 31) with the pack's emotes: F4 opens the messages, F4 again the pack's emotes, F4 again closes
        if (this.quickOpen && this.quickPage === 0 && this.pack.emotes.length) { this.quickPage = 1; this.drawQuickPage(); return; }
        this.quickOpen = !this.quickOpen;
        this.quickPage = 0;
        if (this.quickEl) this.drawQuickPage();
        if (this.quickOpen) {
            if (!this.quickEl) {
                const q = this.quickEl = el('div'); q.id = 'mpquick';
                q.appendChild(el('h4', '', 'Quick messages (F4 closes)'));
                QUICK.forEach((t, i) => { const d = el('div'); d.appendChild(el('b', '', String(i + 1))); d.appendChild(document.createTextNode(t)); q.appendChild(d); });
                ['9', '0', '-'].forEach((k, i) => { const d = el('div'); d.appendChild(el('b', '', k)); d.appendChild(document.createTextNode(EMOTES[i][0])); q.appendChild(d); });
                (document.getElementById('hud') || document.getElementById('app')).appendChild(q);
            }
            this.quickEl.style.display = '';
        } else if (this.quickEl) this.quickEl.style.display = 'none';
    }
    drawQuickPage() {
        const q = this.quickEl;
        if (!q) return;
        if (!this.quickPage0) this.quickPage0 = [...q.childNodes];
        q.textContent = '';
        if (this.quickPage === 0) { for (const n of this.quickPage0) q.appendChild(n); return; }
        q.appendChild(el('h4', '', 'Emotes (F4 closes)'));
        this.pack.emotes.slice(0, 10).forEach((e, i) => { const d = el('div'); d.appendChild(el('b', '', String((i + 1) % 10))); d.appendChild(document.createTextNode(e.name)); q.appendChild(d); });
    }
    quickKeys() {
        const input = this.game.input;
        if (this.quickPage === 1) {
            for (let i = 0; i < 10; i++) if (input.consume(`slot${i + 1}`) && i < this.pack.emotes.length) { this.emote(EMOTES.length + i); return; }
            return;
        }
        for (let i = 0; i < QUICK.length; i++) if (input.consume(`slot${i + 1}`)) { this.say(i); return; }
        if (input.consume('slot9')) this.emote(0);
        else if (input.consume('slot10')) this.emote(1);
        else if (input.consume('slot11')) this.emote(2);
    }
    // (round 31) what the watchdogs see and may do (net/watchdogs.js)
    watchContext(S) {
        const g = this.game, mp = this;
        return {
            S, remotes: this.remotes, now: 0,
            mp: {
                hidden(R, on) { R.hidden = on; if (on) { R.has = false; if (R.actor) R.actor.fig.visible = false; if (R.tag) R.tag.style.transform = 'translate(-9999px,0)'; } },
                resetTrack(R) { R.track = new Track(window.__NH_MP_SMOOTH === 'r30' ? { legacy: true } : {}); },
                removeRemote: (id) => mp.removeRemote(id),
                unride: () => mp.unride(false),
                ride: () => mp.ride,
                kick: (id) => S.kick(id),
                newRoomCode: () => mp.newRoomCode(),
                hasRoom: () => !!mp.roomCode,
                roomOpen: () => !!(mp.room && mp.roomCode),
                restartRoom: () => { const code = mp.roomCode || mp.knownRoom; if (mp.room) { mp.room.close(); mp.room = null; } mp.roomCode = null; mp.startRoom(code); },
                migrated: () => !!mp.migrated,
                rejoins: () => { const t = performance.now(); mp.rejoinTimes = (mp.rejoinTimes || []).filter((x) => t - x < 300000); return mp.rejoinTimes.length; },
                rejoining: () => !!mp.rejoin,
                stopRejoin: (text) => { mp.rejoin = null; mp.status(text, true); },
                worldState: () => {
                    const w = mp.world, ww = g.world.weather;
                    if (!w || S.role !== 'join') return null;
                    const since = w.ht !== undefined && S.clock.ok ? S.hostNow(performance.now()) - w.ht : performance.now() - w.at;
                    return { hour: g.hour, wantHour: (((w.hour + w.rate * since / 1000) % 24) + 24) % 24, wx: ww ? ww.setting : '', wantWx: w.wx };
                },
                fixWorld: () => { const w = mp.world; if (!w) return; mp.heldWx = null; mp.applyWx(w.wx); const st = this.watch.ctx.mp.worldState(); if (st) g.hour = st.wantHour; },
                inWorld: (x, z) => x > WORLD.x0 - 2000 && x < WORLD.x1 + 2000 && z > WORLD.z0 - 2000 && z < WORLD.z1 + 2000,
                get outfits() { return mp.pack.outfits.length; },
                get emotes() { return mp.pack.emotes.map((e) => e.clip); },
                clipOk: (c) => typeof UPPER_CLIPS[c] === 'function',
                resetOutfit: () => mp.modes.setMine({ outfit: 0 }),
                endMode: () => mp.modes.start('free'),
                modeLeft: () => { const M = S.mode || {}; if (mp.modes.race && M.m !== 'race') { mp.modes.endRace(true); return true; } if (mp.modes.coop && M.m !== 'coop') { mp.modes.endCoop(); return true; } return false; },
            },
        };
    }
    // (round 31) helpers for game/mpmodes.js
    nickOf(id) { const p = this.session && this.session.players.get(id); return p ? p.nick : '?'; }
    myColour() { const S = this.session, p = S && S.players.get(S.me); return p ? p.col : COLOURS[0]; }
    // A friend's outfit from the pack (their figure is made again in it); without the pack, their session colour
    onOutfit(id, k) {
        const R = this.remotes.get(id), o = this.pack.outfits[k];
        if (!R || !o || R.outfit === k || !this.game.people || !this.game.people.actor) return;
        R.outfit = k;
        if (R.actor) { R.actor.fig.visible = false; this.game.people.release(R.actor); }
        const a = R.actor = this.game.people.actor({ shirt: o.shirt, pants: o.pants, shoes: o.shoes, hair: o.hair });
        a.fig.visible = false;
        a.update = (dt) => this.poseRemote(R, a, dt);
    }
    // (round 31) the connection bars, top right, twice a second
    netBars(now) {
        const S = this.session;
        if (now - (this.netT || 0) < 500) return;
        this.netT = now;
        if (!this.netEl) {
            const e = this.netEl = el('div'); e.id = 'mpnet';
            this.netTxt = el('span'); e.appendChild(this.netTxt);
            this.netBarsEl = [1, 2, 3, 4].map((h) => { const b = el('i'); b.style.height = `${0.25 + h * 0.2}rem`; e.appendChild(b); return b; });
            (document.getElementById('hud') || document.getElementById('app')).appendChild(e);
        }
        let q;
        if (S.role === 'join') q = S.me >= 0 ? quality(S.line()) : null;
        else {
            // the host: the worst line of the joiners
            let worst = null;
            for (const p of S.players.values()) { const ln = S.line(p.id); if (ln) { const k = quality(ln); if (!worst || k.level < worst.level) worst = k; } }
            q = worst;
        }
        this.netQ = q;
        if (!q) { this.netEl.style.display = 'none'; return; }
        this.netEl.style.display = '';
        this.netEl.className = `q${q.level}`;
        this.netEl.title = q.text;
        this.netTxt.textContent = `${S.role === 'host' ? 'Hosting ' : ''}${q.ms} ms`;
        this.netBarsEl.forEach((b, i) => b.classList.toggle('on', i < q.bars));
    }
    say(n) {
        const S = this.session;
        if (!S || S.me < 0) return;
        S.sendEvent({ t: 'ev', k: 'msg', n });
        this.game.ui.toast(`You: ${QUICK[n]}`, { kind: 'info', secs: 2.5 });
        this.toggleQuick();
    }
    // (round 31) an emote by its number: the three built in, then the pack's; one this game lacks shows its number only
    emoteDef(n) {
        if (n < EMOTES.length) return EMOTES[n];
        const e = this.pack.emotes[n - EMOTES.length];
        return e ? [e.name, e.clip, 'upper', e.secs] : ['Emote', null, 'upper', 2];
    }
    emote(n) {
        const S = this.session, g = this.game;
        if (!S || S.me < 0) return;
        S.sendEvent({ t: 'ev', k: 'emote', n });
        const E = this.emoteDef(n);
        if (g.mode === 'foot' && g.people && g.people.playerAnim && E[2] === 'upper' && E[1]) g.people.playerAnim.playUpperBody(E[1], E[3]);
        g.ui.toast(`You: ${E[0]}`, { kind: 'info', secs: 2 });
        this.toggleQuick();
    }
}

const EDNAME = { mini: 'Mini', light: 'Light', full: 'Full', hd: 'HD', lite: 'Lite' };
const CITY_NAMES = { miami: 'Miami (Port Meridian)', newyork: 'New York', atlanta: 'Atlanta', losangeles: 'Los Angeles', lasvegas: 'Las Vegas', houston: 'Houston' };
const cityName = (id) => CITY_NAMES[id] || 'another city';

// What a vehicle looks like, as it travels (net/protocol.js carLook)
function lookOf(v) {
    const o = v.opts || {};
    const int = (x) => (Number.isInteger(x) && x >= 0 && x <= 0xffffff ? x : undefined);
    const look = { type: String(v.type || 'car').slice(0, 12), kind: String(v.kind || '').slice(0, 32) };
    const paint = int(o.paint); if (paint !== undefined) look.paint = paint;
    if (typeof o.finish === 'string') look.finish = o.finish.slice(0, 16);
    if (typeof v.rim === 'string') look.rim = v.rim.slice(0, 16);
    const rc = int(v.rimColor); if (rc !== undefined) look.rimColor = rc;
    if (Number.isFinite(o.tint)) look.tint = Math.max(0, Math.min(1, r3(o.tint)));
    return look;
}
