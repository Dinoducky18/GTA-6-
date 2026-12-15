// Menus and the heads-up display of SBS - Sandbox Simulator: title, settings, controls,
// pause menu with the map, saved games, and in play the compass, minimap, directions,
// money, wanted stars, notifications, messages, subtitles, speedometer.
//
// What other modules use (README, "The interface"):
//   screens    ui.screens.push(id), ui.show(id), ui.push(id), ui.pop(), ui.hideAll(), ui.on(act, fn)
//   building   ui.el(tag, cls, text), ui.button(label, fn, cls), ui.toggleButton(on, fn, label),
//              ui.chip(label, value, cls), ui.addSettings(fn), ui.confirm(button, text, fn)
//   in play    ui.message, ui.big, ui.hint, ui.mission / ui.objective, ui.toast, ui.subtitle,
//              ui.saving, ui.fade, ui.mapCategory
// Nothing here costs a frame: text is written only when it changes, canvases are drawn
// only when what they show changes, and everything that moves is a CSS transform or
// opacity.

import { aiSettingsRows } from '../assets/aiupscale/ui.js';
import { nvSettingsRows } from '../audio/neuralvoice/ui.js';
import { hdPackSettingsRows } from '../assets/hdpack.js';
import { lookSettingsRows, lookInstall } from '../assets/lookpack.js';
import { packsSettingsRows } from '../assets/packs.js';
import { MINI } from '../core/edition.js';      // (round 31: the Lens row is not offered in Mini)
import { DEFAULTS, QUALITY, saveSettings, crashDetailOf, qualityOf, AA_MODES } from '../core/settings.js';
import { GFX_INFO, gfxNote } from './gfxinfo.js';
import { WEATHERS } from '../world/sky.js';
import { Maps, CATS, ICONS } from './maps.js';
import { fmtDist } from '../game/nav.js';

const $ = (id) => document.getElementById(id);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ESC[c]);
const HEADINGS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const DEG = 0.2;                // rem of compass strip per degree
const STRIP0 = -60;             // the heading at the left end of the strip

const MINI_ED = typeof window !== 'undefined' && window.__NH_EDITION === 'mini';
// (round 30) the speedometer's geometry, in units of a 220-wide dial
const SP = { cx: 110, cy: 112, R: 90, rR: 52, segs: 24, a0: Math.PI * 0.75, a1: Math.PI * 2.25 };
function rrect(c, x, y, w, h, r) { c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

// (round 30) the settings' sections, grouped down the left of the screen, and a line that says what each is for
const TAB_GROUPS = [
    ['Graphics', ['Picture']],
    ['Gameplay', ['Game', 'Weather', 'Flying']],
    ['Sound', ['Sound', 'My Music']],
    ['Controls', ['Controls', 'Controller', 'Keys and buttons']],
    ['Interface', ['Interface', 'Accessibility', 'Support']],
    ['Packs', ['Packs']],          // (round 31: the four optional packs, assets/packs.js)
];
const TAB_DESC = {
    Picture: 'How the world looks and how smoothly it runs. Pick a preset card first, then change single settings below it if you like.',
    Game: 'Saving, the length of a day, units, and how the action feels.',
    Weather: 'Rain, storms, seasons and disasters: how often they come, or one weather all the time.',
    Flying: 'Help for aircraft and helicopters.',
    Sound: 'How loud each kind of sound is, and how sound plays on this computer.',
    'My Music': 'Your own music, on the radio and on the phone.',
    Controls: 'The mouse and the crosshair.',
    Controller: 'A gamepad: the sticks, vibration and aim assist.',
    'Keys and buttons': 'Change which key or button does what. Every action can be moved.',
    Interface: 'Menu motion and the phone.',
    Accessibility: 'Bigger text, easier subtitles and colour-blind-safe markers.',
    Support: 'A report to send when something goes wrong.',
    Packs: 'Optional extra files: more content, sharper textures, faster loading, more for multiplayer. The game is complete without them.',
};
// (round 30) the preset cards: what each level shows, in a few plain words
const PRESETS = {
    verylow: { name: 'Very low', lines: ['No shadows', 'Short view', 'Older laptops'] },
    low: { name: 'Low', lines: ['No shadows', 'Half-size scene', 'Weak graphics'] },
    medium: { name: 'Medium', lines: ['Shadows', 'Glow', 'Iris Xe class'] },
    high: { name: 'High', lines: ['Soft shadows', 'Mirrored wet roads', 'Graphics card'] },
    ultra: { name: 'Ultra', lines: ['Everything on', 'Longest view', 'Fast card'] },
    hd: { name: 'HD', lines: ['HD textures', 'More trees', '16 GB, a card'] },
};
// A small drawn street for a preset card: what the level adds can be seen in it (the far skyline, shadows, the
// glow round the lamps and the sun, the wet road's mirror, the trees). SVG text, made when the settings are built.
export function presetSVG(k) {
    const lvl = { verylow: 0, low: 1, medium: 2, high: 3, ultra: 4, hd: 5 }[k] ?? 4;
    const id = `pv${k}`;
    const flat = lvl === 0;
    let o = `<svg class="pv" viewBox="0 0 160 90" aria-hidden="true" focusable="false"><defs>`;
    o += `<linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1d6e"/><stop offset="0.6" stop-color="#ff7a5a"/><stop offset="1" stop-color="#ffc23a"/></linearGradient>`;
    o += `<radialGradient id="${id}g"><stop offset="0" stop-color="#fff3c4" stop-opacity="0.95"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>`;
    o += flat ? '<rect width="160" height="58" fill="#9a5a7a"/>' : `<rect width="160" height="58" fill="url(#${id}s)"/>`;
    if (lvl >= 2) o += `<circle cx="118" cy="40" r="${lvl >= 4 ? 26 : 20}" fill="url(#${id}g)"/>`;
    o += '<circle cx="118" cy="40" r="7" fill="#fff0b8"/>';
    // the far skyline only where the view reaches it, a middle row from Low
    if (lvl >= 3) o += '<path d="M0 50h8v-9h6v5h7v-12h5v16h9v-7h8v7h10v-10h6v10h12v-6h9v6h11v-14h6v14h13v-8h8v8h12v-11h7v11h13v8H0z" fill="#7a4f8f" opacity="0.55"/>';
    if (lvl >= 1) o += '<path d="M0 54h12v-16h10v16h6v-22h12v22h9v-12h11v12h14v-19h9v19h10v-14h12v14h8v-25h11v25h12v-10h9v10h15v4H0z" fill="#4a2c6e" opacity="0.8"/>';
    o += '<path d="M0 58h20v-30h18v30h8v-20h14v20h40v-24h16v24h10v-34h20v34h14v0H0z" fill="#22164a"/>';
    // the road, wet from High (the car and the lamps mirrored)
    o += `<rect y="58" width="160" height="32" fill="${lvl >= 3 ? '#2a2a3c' : '#3a3946'}"/>`;
    o += '<rect x="0" y="73" width="160" height="1.6" fill="#ffd35a" opacity="0.8"/>';
    // trees: more with each level
    const trees = [0, 1, 2, 3, 4, 5][lvl];
    for (let i = 0; i < trees; i++) { const x = 8 + i * 30; o += `<rect x="${x + 3}" y="47" width="1.6" height="12" fill="#3b2a1e"/><ellipse cx="${x + 4}" cy="46" rx="6" ry="3" fill="#2f7a4f"/>`; }
    // a lamp, with its glow from Medium
    if (lvl >= 2) o += '<circle cx="34" cy="44" r="7" fill="#ffd98a" opacity="0.35"/>';
    o += '<rect x="33.4" y="44" width="1.2" height="15" fill="#151030"/><circle cx="34" cy="44" r="1.6" fill="#ffe7a8"/>';
    // the car, its shadow from Medium (soft from High), its mirror on the wet road from High
    if (lvl >= 2) o += `<ellipse cx="80" cy="79.5" rx="${lvl >= 3 ? 20 : 17}" ry="${lvl >= 3 ? 3.6 : 2.4}" fill="#000" opacity="${lvl >= 3 ? 0.42 : 0.55}"/>`;
    if (lvl >= 3) o += '<path d="M64 80h32l-3 6H67z" fill="#ff3d9a" opacity="0.22"/><circle cx="34" cy="82" r="3" fill="#ffd98a" opacity="0.18"/>';
    o += '<path d="M63 78v-5l5-6h20l6 6h3v5z" fill="#ff3d9a"/><path d="M70 68h16l4 5H67z" fill="#5ee9e2" opacity="0.8"/>';
    o += '<circle cx="69" cy="78.5" r="3" fill="#0b0a2a"/><circle cx="91" cy="78.5" r="3" fill="#0b0a2a"/>';
    if (lvl >= 4) o += '<rect width="160" height="90" fill="#ffb347" opacity="0.06"/>';
    return o + '</svg>';
}

export const TIPS = [
    'Press M in the game for the map, and click it to set a waypoint.',
    'The pink line on the minimap is the way to your waypoint; the gold one leads to an objective.',
    'The game saves by itself. The pause menu has three more save slots, and can export a save to a file.',
    'Hold Tab for the weapon wheel. The world slows down while it is open.',
    'Break the line of sight to lose the police: the blue circle on the minimap is where they are looking.',
    'A garage repairs and tunes your car. Whatever you buy there makes the car yours.',
    'Postcards are worth $100 each, and $500 more for all five of a district.',
    'The crosshair opens when you move or fire. Stand still and aim for the tightest shot.',
    'Stop next to a patrol car with stars and you are busted. Keep moving.',
    'N changes the zoom of the minimap. F1 shows the frame rate.',
];

export class UI {
    constructor(settings, onSettingsChanged) {
        this.settings = settings;
        this.onSettingsChanged = onSettingsChanged;
        this.screens = ['loading', 'title', 'pause', 'saves', 'settings', 'controls', 'garage', 'gunshop', 'ipanel'];
        this.stack = [];
        this.handlers = {};
        this.settingsHooks = [];
        this.tab = 'Picture';
        this.msgTimer = 0; this.bigTimer = 0; this.subTimer = 0; this.saveTimer = 0;
        this.toasts = [];
        this.hudEl = $('hud');
        this.fpsEl = $('fps');
        this.maps = new Maps(settings);
        this.maps.fmt = (m) => fmtDist(m, !!this.settings.mph);
        this.speedo = $('speedo').getContext('2d');
        this.moneyShown = null; this.moneyTarget = 0; this.moneyText = '';
        this.dmg = Array.from($('dmgdir').children).map((el) => ({ el, t: 0, a: 0 }));
        this.e = { money: $('money'), stars: $('stars'), district: $('district'), clock: $('clock'), msg: $('msg'), big: $('bigmsg'), subs: $('subs'), hint: $('hint'), mission: $('mission'),
            strip: $('compassstrip'), cwp: $('cwp'), cobj: $('cobj'), heading: $('heading'), nav: $('navline'), navicon: $('navicon'), navtext: $('navtext'), navdist: $('navdist'),
            save: $('savemark'), toasts: $('toasts'), vehicle: $('vehicle'), vname: $('vname') };
        for (const id of ['title', 'pause', 'saves', 'settings', 'controls', 'garage', 'gunshop']) {
            $(id).addEventListener('click', (e) => {
                const b = e.target.closest('button[data-act]');
                if (!b) return;
                const act = b.dataset.act;
                if (this.handlers[act]) this.handlers[act](b);
            });
        }
        this.on('back', () => this.pop());
        this.on('defaults', () => {
            Object.assign(this.settings, DEFAULTS);
            this.buildSettings();
            this.changed('all');
        });
        $('settingstabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) this.settingsTab(b.dataset.tab); });
        this.buildSettings();
        this.applyAnim();
        this.lastDistrict = '';
        this.bindMenuKeys();
        this.drawCompassStrip();
        window.addEventListener('resize', () => { this.sized = false; });
        // tips on the loading screen
        this.tipAt = Math.floor(Math.random() * TIPS.length);
        this.tipTimer = setInterval(() => {
            if ($('loading').classList.contains('hidden')) { clearInterval(this.tipTimer); return; }
            this.tipAt = (this.tipAt + 1) % TIPS.length;
            const el = $('loadtip');
            el.textContent = `Tip: ${TIPS[this.tipAt]}`;
            el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
        }, 4200);
    }

    on(act, fn) { this.handlers[act] = fn; }

    // ------------------------------------------------------------ screens
    show(id) {
        for (const s of this.screens) { const el = $(s); if (el) el.classList.toggle('hidden', s !== id); }
        this.current = id;
        if (id) this.focusFirst();
        this.navHints();
    }
    hideAll() { this.maps.hideTip(); for (const s of this.screens) { const el = $(s); if (el) el.classList.add('hidden'); } this.current = null; this.navHints(); if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body) document.activeElement.blur(); }
    // (round 30) the strip of keys at the foot of a menu screen (#navhints): shown on every screen but the loading
    // screen and the title (whose buttons say it all), on the panels (settings, controls, saves, the record), with LB / RB when the screen has tabs; keyboard or pad glyphs
    // follow body.pad-active (ui/padui.js)
    navHints() {
        const el = $('navhints');
        if (!el) return;
        // (the panels only: the pause menu, the title and the shops with a scene behind them have their own layouts)
        const r = this.current ? $(this.current) : null, on = !!r && r.classList.contains('panel') && !r.querySelector('.shophead');
        el.classList.toggle('hidden', !on);
        if (on) el.classList.toggle('tabs', !!r.querySelector('.tabs, .shoptabs'));
    }
    push(id) { this.stack.push(this.current); this.show(id); }
    pop() { const prev = this.stack.pop(); if (prev) this.show(prev); else this.hideAll(); if (prev === 'pause' && this.onPauseShown) this.onPauseShown(); }

    progress(frac, text) {
        const pc = Math.round(frac * 100);
        $('loadbar').style.width = `${pc}%`;
        $('loadtext').textContent = text;
        const p = $('loadpct'); if (p) p.textContent = `${pc}%`;
    }

    // ------------------------------------------------------------ small builders
    // An element with a class and a text.
    el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
    // A button in the shared look: cls 'btn', 'btn small', 'btn danger', 'primary' (in a .menu) ...
    button(label, fn, cls = 'btn') { const b = this.el('button', cls, label); b.type = 'button'; if (fn) b.addEventListener('click', (e) => fn(b, e)); return b; }
    // A switch. fn(on) is called when it is flipped.
    toggleButton(on, fn, label = '') {
        const b = this.el('button', 'toggle', label); b.type = 'button';
        b.setAttribute('role', 'switch'); b.setAttribute('aria-pressed', String(!!on));
        b.addEventListener('click', () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(v)); if (fn) fn(v, b); });
        return b;
    }
    // A small labelled value: <span class="chip">label <b>value</b></span>
    chip(label, value, cls = '') { const c = this.el('span', `chip ${cls}`.trim()); c.innerHTML = `${esc(label)}${value !== undefined ? ` <b>${esc(value)}</b>` : ''}`; return c; }
    // Ask before something that cannot be undone: the button turns into "text  Yes  No".
    confirm(button, text, fn) {
        const wrap = this.el('span', 'acts');
        const q = this.el('span', 'note', text);
        const yes = this.button('Yes', () => { wrap.replaceWith(button); fn(); }, 'btn small danger');
        const no = this.button('No', () => { wrap.replaceWith(button); button.focus(); }, 'btn small');
        wrap.appendChild(q); wrap.appendChild(yes); wrap.appendChild(no);
        button.replaceWith(wrap);
        no.focus();
    }
    // A kind of place for the big map's legend: ui.mapCategory('mission', { name, color, icon }).
    mapCategory(key, def) { CATS[key] = { ...(CATS[key] || {}), ...def }; if (def.draw) ICONS[def.icon] = def.draw; }

    // ------------------------------------------------------------ settings form
    // fn({ section, row, select, range, toggle }) is called whenever the form is built:
    // other modules add their own rows with it.
    addSettings(fn) { this.settingsHooks.push(fn); this.buildSettings(); }

    buildSettings() {
        const s = this.settings;
        const f = $('settingsform');
        f.innerHTML = '';
        const tabs = [];
        let sec = 'Picture';
        const tag = (el) => { el.dataset.sec = sec; return el; };
        const section = (name) => { sec = name; if (!tabs.includes(name)) tabs.push(name); };
        const row = (label, el, note) => {
            // (round 30: Picture's graphics settings say what they do and what they cost: ui/gfxinfo.js; not in Mini)
            const gk = el && el.dataset ? el.dataset.key : '';
            if (gk && sec === 'Picture' && GFX_INFO[gk] && window.__NH_EDITION !== 'mini') note = `${note || GFX_INFO[gk].what} ${gfxNote(gk)}`;
            const l = document.createElement('label'); l.textContent = label;
            f.appendChild(tag(l)); f.appendChild(tag(el));
            if (note) { const n = document.createElement('div'); n.className = 'note'; n.textContent = note; f.appendChild(tag(n)); }
        };
        const select = (key, options, labels) => {
            const el = document.createElement('select');
            el.dataset.key = key;
            options.forEach((o, i) => { const op = document.createElement('option'); op.value = String(o); op.textContent = labels ? labels[i] : String(o); el.appendChild(op); });
            el.value = String(s[key]);
            if (key === 'quality') this.qualitySel = el;
            el.addEventListener('change', () => {
                const v = el.value;
                s[key] = typeof DEFAULTS[key] === 'number' ? Number(v) : typeof DEFAULTS[key] === 'boolean' ? v === 'true' : v;
                // (the frame rate: Automatic, or a number)
                if (key === 'fpsCap') { s[key] = v === 'auto' ? 'auto' : Number(v); this.buildSettings(); }
                if (key === 'quality') {
                    const p = QUALITY[v];
                    s.resScale = p.resScale; s.shadows = p.shadows; s.drawDistance = p.drawDistance;
                    this.buildSettings();
                }
                this.changed(key);
            });
            return el;
        };
        const range = (key, min, max, step, fmt) => {
            const wrap = document.createElement('div');
            wrap.dataset.key = key;
            const el = document.createElement('input');
            el.type = 'range'; el.min = min; el.max = max; el.step = step; el.value = s[key];
            const val = document.createElement('span'); val.className = 'val';
            const upd = () => { val.textContent = fmt(Number(el.value)); };
            upd();
            el.addEventListener('input', () => { s[key] = Number(el.value); upd(); this.changed(key); });
            wrap.style.display = 'flex'; wrap.style.alignItems = 'center';
            wrap.appendChild(el); wrap.appendChild(val);
            return wrap;
        };
        const toggle = (key) => this.toggleButton(s[key] !== false, (v, b) => { s[key] = v; b.textContent = v ? 'On' : 'Off'; this.changed(key); }, s[key] !== false ? 'On' : 'Off');
        const pct = (v) => `${Math.round(v * 100)}%`;

        section('Picture');
        // (round 30) the five levels as cards with a drawn preview of what each one shows: a click is the same as
        // choosing the level in the list below
        {
            const keys = ['verylow', 'low', 'medium', 'high', 'ultra'].concat(window.__NH_EDITION === 'hd' ? ['hd'] : []);
            const wrap = this.el('div', 'presets');
            wrap.setAttribute('role', 'radiogroup'); wrap.setAttribute('aria-label', 'Picture quality presets');
            for (const k of keys) {
                const P = PRESETS[k] || PRESETS.ultra;
                const b = this.el('button', `preset${s.quality === k ? ' on' : ''}`);
                b.type = 'button'; b.dataset.preset = k;
                b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(s.quality === k));
                b.innerHTML = `${presetSVG(k)}<b>${esc(P.name)}</b><span>${esc(P.lines.join(' \u00b7 '))}</span>`;
                b.addEventListener('click', () => {
                    const sel = this.qualitySel;
                    if (!sel || sel.value === k) return;
                    sel.value = k; sel.dispatchEvent(new Event('change', { bubbles: true }));
                    const again = $('settingsform').querySelector(`.preset[data-preset="${k}"]`);
                    if (again) again.focus({ preventScroll: true });
                });
                wrap.appendChild(b);
            }
            f.appendChild(tag(wrap));
        }
        row('Picture quality', select('quality', ['verylow', 'low', 'medium', 'high', 'ultra'].concat(window.__NH_EDITION === 'hd' ? ['hd'] : []), ['Very low (older laptops: Intel HD and UHD Graphics)', 'Low (weak integrated graphics)', 'Medium', 'High', 'Ultra'].concat(window.__NH_EDITION === 'hd' ? ['HD (16 GB of memory and a graphics card: streams the HD textures and models)'] : [])),
            ({ verylow: 'Very low: about 100 draw calls or fewer, a short draw distance, no shadows or effects, simple people and fewer cars: for an Intel HD 620 and the like.',
                low: 'Low: no shadows, the scene drawn at about half size: weak integrated graphics.',
                medium: 'Medium: two shadow cascades, bloom: integrated graphics such as Iris Xe.',
                high: 'High: three shadow cascades, ambient occlusion, mirrored wet roads: a graphics card.',
                ultra: 'Ultra: everything further and sharper: a fast graphics card.',
                hd: 'HD: sharper and further shadows, a sharper mirror and reflections, more trees and props, and the HD pack: 2K textures and more models, streamed in near you.' }[s.quality] || '') +
            ' Lower levels apply at once; a higher level that needs shaders the game was not started with asks for a restart.');
        {
            // one click for the weakest machines (the owner's HD 620): Very low, thin traffic and
            // people, rigid cars, a fixed resolution (the weather stays as it is: it costs a draw
            // call or two, and holding it clear was taken for a broken weather system)
            const b = this.button('Potato: the lightest settings in one click', () => {
                Object.assign(s, { quality: 'verylow', resScale: QUALITY.verylow.resScale, shadows: false, drawDistance: QUALITY.verylow.drawDistance, traffic: 0.3, people: 0.3, softBody: false, autoRes: false, dynRes: 'off' });
                this.buildSettings();
                this.changed('all');
            }, 'btn');
            b.id = 'btn-potato';
            row('Slow computer?', b, 'Very low, traffic and people at 30 %, soft-body cars off, dynamic resolution off (a fixed picture size).');
        }
        {
            // (r15 polish) one click for an even picture before a sharp one: a steady 30 frames a second (paced on whole
            // screen refreshes), automatic resolution (it drops in heavy moments and comes back slowly), the cheap edge-adaptive
            // upscale; motion between the physics steps is always drawn in between (interpolation is not a setting)
            const b = this.button('Smoothness first', () => {
                Object.assign(s, { fpsCap: 30, autoRes: true, dynRes: 'on', upscaling: 'sharp' });
                s.manual = s.manual || {};
                for (const k of ['fpsCap', 'autoRes', 'dynRes', 'upscaling']) s.manual[k] = true;
                this.buildSettings();
                this.changed('all');
                this.message('Smoothness first: 30 frames a second, automatic resolution, sharp upscaling.', 4);
            }, 'btn');
            b.id = 'btn-smooth';
            row('Smooth over sharp?', b, 'A steady 30 frames a second, automatic resolution and the edge-adaptive upscaler on. Everything can still be changed below.');
        }
        {
            const wrap = document.createElement('div');
            wrap.id = 'restartrow';
            wrap.className = 'restartrow' + (this.restartNeeded ? '' : ' hidden');
            const b = this.button('Restart now to apply all of it', () => { if (this.handlers.restart) this.handlers.restart(); }, 'btn');
            const n = this.el('span', 'note', 'Your game is saved first and continues after the restart.');
            wrap.appendChild(b); wrap.appendChild(n);
            f.appendChild(tag(wrap));
        }
        if (this.extras) this.extras.deviceRows(f, row, select);
        row('Resolution scale', range('resScale', 0.4, 1.0, 0.05, pct));
        // (round 20) one setting for the picture's size in play (core/dynres.js): it replaces the older 'Automatic resolution'
        // row (settings.autoRes now follows it: Off turns both rules off; saved settings with Automatic resolution off are
        // read as Dynamic resolution Off, core/settings.js loadSettings)
        row('Dynamic resolution', select('dynRes', ['auto', 'on', 'off'], ['Automatic (on at Very low to Medium; at High and up only when the frame rate is missed)', 'On', 'Off']),
            'The share of the picture that is drawn moves a little at a time, about every second, to hold the frame rate: down at once when a heavy moment comes, back up slowly. With upscaling on the change cannot be seen. The frame floor takes other detail away only when it is at its lowest. With the frame floor Off and this On (as "Max quality, locked 30" sets them) the picture\'s size alone holds the frame rate: it moves between 50 % and 100 %, down at once and back up a notch every two seconds, to keep the slowest 1 % of frames at 27 a second or better; F3 shows the size it is at. Off: the picture keeps the size set above.');
        row('Shadows', select('shadows', [true, false], ['On', 'Off']));
        row('Frame rate', select('fpsCap', ['auto', 60, 45, 30, 0], ['Automatic: the highest even rate this device holds', '60 a second', '45 a second', '30 a second (cooler, quieter)', 'Unlimited']),
            this.extras && this.extras.paceText ? this.extras.paceText(this.extras.game) : '');
        // the passes of the frame pipeline (web/src/render/); "By quality" follows the level above
        row('Ambient occlusion', select('ssao', ['auto', 'on', 'off'], ['By quality', 'On', 'Off']));
        row('Bloom', select('bloom', ['auto', 'on', 'off'], ['By quality', 'On', 'Off']));
        row('Edge smoothing (FXAA)', select('fxaa', ['auto', 'on', 'off'], ['By quality', 'On', 'Off']));
        // ---- round 9: temporal upscaling (render/taa.js)
        row('Upscaling', select('upscaling', ['auto', 'off', 'quality', 'balanced', 'performance', 'ultraperf', 'hq', 'native', 'sharp'], ['By quality', 'Off', 'Quality (about 77 %)', 'Balanced (about 67 %)', 'Performance (50 %)', 'Ultra Performance (33 %: weak computers)', 'Temporal HQ, FSR 2 style (about 67 %)', 'Native: temporal anti-aliasing at 100 %', 'Sharp, edge-adaptive (cheapest)']),
            'The world is drawn smaller and a sharp full-size picture is rebuilt from several frames; the text and the HUD stay at full size. Lower is faster. Temporal HQ rebuilds thin detail (wires, railings, far edges) more steadily and sharpens more; Native draws every pixel and only smooths the edges. The frame floor tries a lower level before it takes world detail away.');
        // ---- round 19 (sbs-r19-render): the look
        if (window.__NH_EDITION !== 'mini') {
            row('Sharpness', range('sharpness', 0, 1, 0.05, (v) => (Math.abs(v - 0.5) < 0.026 ? 'By quality' : `${Math.round(v * 200)}%`)),
                'How much the last pass sharpens the picture (contrast-adaptive: edges, not noise). The middle is the level\'s own amount.');
            row('Supersampling', select('supersample', [1, 1.25, 1.5, 2], ['Off', '125 % (more pixels than the screen)', '150 %', '200 % (four times the pixels: strong graphics cards only)']),
                'The picture is drawn larger than the window and scaled down: the cleanest edges and finest detail, at up to four times the drawing cost.');
            // (round 25) the canvas's own size (core/settings.js outputDpr): 1440p class on a sharp laptop screen
            row('Output', select('outputRes', ['auto', '1080', '1440'], ['By quality (the level\'s own pixel density)', '1080p class (at most 1920 x 1200)', '1440p class (at most 2560 x 1600)']),
                'How many pixels the finished picture has. On a 2880 x 1800 laptop screen 1440p class is sharp and costs far less than every pixel; the scene inside it is drawn at the upscaling share.');
            // (round 30, sbs-r30-graphics) one anti-aliasing choice over the pipeline's three techniques, and texture quality
            row('Anti-aliasing', select('antiAliasing', AA_MODES, ['By quality (' + ({ taa: 'temporal', msaa: 'MSAA', fxaa: 'FXAA', off: 'off' }[qualityOf({ ...s, antiAliasing: 'auto' }).fx.aaMode] || 'FXAA') + ')', 'Temporal (TAA)', 'MSAA 4x + FXAA', 'FXAA (cheapest)', 'Off']));
            row('Texture quality', select('textures', ['auto', 'low', 'medium', 'high', 'ultra'], ['By quality', 'Low (256 px)', 'Medium (512 px)', 'High (1024 px on the most-seen surfaces)', 'Ultra (2048 px on the most-seen surfaces)']));
            row('Texture filtering', select('aniso', ['auto', 1, 4, 8, 16], ['By quality (Low 4x, Medium 8x, High and Ultra 16x)', 'Off (1x)', '4x', '8x', '16x']),
                'Keeps roads and walls sharp when they are seen at a slant (anisotropic filtering), up to what the graphics chip offers.');
            // (round 20: AI texture enhancement, src/assets/aiupscale)
            aiSettingsRows(row, select, (label, fn, cls) => this.button(label, fn, cls));
            // (round 22: the optional HD texture pack, src/assets/hdpack.js; HD edition only)
            hdPackSettingsRows(row, (label, fn, cls) => this.button(label, fn, cls));
            row('Colour', select('colorPreset', ['natural', 'miami', 'film', 'vivid', 'noir', 'city'], ['Natural', 'Warm "Miami"', 'Film', 'Vivid', 'Noir (black and white)', 'Graded by city and hour (like a film)']),
                'A colour look over the whole picture. Natural is the game\'s own; the others are applied in the last pass and cost nothing noticeable. "Graded by city and hour" changes with the place and the time of day (golden hour, dusk, night), as a film is graded scene by scene.');
            if (!MINI) row('Lens', toggle('lensFx'), 'The look of a real camera lens all the time: a soft darkening at the corners, a faint colour fringe at the edges, a little more glow round bright lights. Film grain is the row "Film grain".');
            row('Screen reflections', select('ssr', ['auto', 'on', 'off'], ['By quality (High and Ultra; on wet ground at Medium)', 'On', 'Off']),
                'Car paint, windows, puddles and the sea reflect what is on screen; where they cannot, the sky and the local probe show instead.');
            row('Local reflection probe', select('localProbes', ['auto', 'on', 'off'], ['By quality (High and Ultra)', 'On', 'Off']),
                'The street round you drawn into a small cube now and then, so cars and windows reflect the buildings and lamps around them.');
            row('Light shafts and haze', select('shafts', ['auto', 'on', 'off'], ['By quality (Medium and up)', 'On', 'Off']),
                'Sunlight in the air: shafts between buildings and through the palms, a soft glow towards a low sun.');
            row('Soft and contact shadows', select('softShadows', ['auto', 'on', 'off'], ['By quality (High and Ultra)', 'On', 'Off']),
                'Shadow edges that soften with distance from what casts them, and small shadows where things touch the ground.');
            row('Neon and headlight lighting', select('xLights', ['auto', 'on', 'off'], ['By quality (more lights at higher levels)', 'On', 'Off']),
                'At night neon signs light the walls and pavement round them and the traffic\'s headlights light the road.');
        }
        // (round 24: the optional Look and Content packs, src/assets/lookpack.js; Light and Mini only)
        lookSettingsRows(row, (label, fn, cls) => this.button(label, fn, cls), () => { if (this.handlers.restart) this.handlers.restart(); }, select);
        row('Wet-road reflections', select('reflections', ['auto', 'planar', 'env'], ['By quality', 'The street mirrored', 'The sky only']));
        row('Speed effects', select('motionFx', [true, false], ['On: vignette and colour fringes at speed', 'Off']));
        row('Motion blur', select('motionBlur', ['auto', 'on', 'off'], ['By quality (Medium and up)', 'On (light, from the camera\'s movement)', 'Off']));
        row('Rain on the lens', select('lensDrops', [true, false], ['On', 'Off']));
        row('Film grain', select('grain', [false, true], ['Off', 'On']));
        row('Draw distance', range('drawDistance', window.__NH_EDITION === 'mini' ? 150 : 300, 6000, 50, (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} km` : `${v} m`)));
        row('Traffic density', range('traffic', 0, 2, 0.1, pct));
        row('People density', range('people', 0, 2, 0.1, pct));
        row('Soft-body cars', select('softBody', [true, false], ['On: bodywork bends in crashes', 'Off: rigid cars (a crash costs no hitch on a slow processor)']));
        row('Crash detail', select('crashDetail', ['auto', 'simple', 'full'], [`By quality (${crashDetailOf({ ...s, crashDetail: 'auto' }) === 'simple' ? 'Simple' : 'Full'})`, 'Simple', 'Full']),
            'Simple: the bodywork is redrawn ten times a second during a crash, fewer pieces fly, and only your car and one car you hit bend as soft bodies. Full: thirty times a second, every piece, more cars. With soft-body cars off a crash folds the car in one step either way.');

        section('Game');
        row('Autosave', select('autosave', [0, 1, 2, 5, 10], ['Off', 'Every minute', 'Every 2 minutes', 'Every 5 minutes', 'Every 10 minutes']),
            'The game also saves after a race or a shift, after buying something, on entering a shop and when the page closes; never in the air, in the water or during a chase\'s arrest.');
        // (game/weather/wxgame.js adds a Weather section of its own and this row then goes)
        if (!this.settingsHooks.some((h) => h.weather)) row('Weather', select('weather', ['auto', ...WEATHERS], ['Dynamic (changes by itself)', 'Clear', 'Cloudy', 'Rain', 'Storm', 'Fog']));
        row('Length of a day', range('dayMinutes', 4, 48, 1, (v) => `${v} minutes`));
        row('Speed and distance in', select('mph', [false, true], ['km/h, metres', 'mph, feet and miles']));
        row('Chevrons on the road', toggle('navChevrons'), 'A line of arrows on the road ahead while a route is set and you are driving.');
        row('Blood', select('blood', [true, false], ['On', 'Off']));
        row('Aim when firing', select('autoAim', [true, false], ['On', 'Off']));
        // SLOW-MOTION MOMENTS (game/slowmo.js)
        row('Slow-motion moments', select('slowmo', ['off', 'rare', 'normal', 'often'], ['Off', 'Rare: only the biggest moments', 'Normal', 'Often']),
            'A car blown up, a big crash, a jump, the last enemy down: the world slows for two or three seconds with a camera of its own. Any key (but steering) ends it early. At most one every 20 s on Normal (45 s Rare, 12 s Often).');
        row('Frame counter', toggle('showFps'), 'Frames a second in the top-left corner, with the slowest 1 % of frames.');
        row('Frame-time graph', toggle('perfGraph'), 'The last 240 frames as bars (green on time, yellow close, red late), the 1 % and 0.1 % lows, the average and what took the time. F3 shows and hides it.');

        section('Sound');
        row('Sound volume', range('volume', 0, 1, 0.05, pct));
        row('Music volume', range('music', 0, 1, 0.05, pct), 'The radio in cars, the menu theme and the music that rises in a chase.');
        row('Voices volume', range('voices', 0, 1, 0.05, pct), 'What people, the police, the missions and the DJs say (the browser\'s own voices; subtitles for the lines that matter).');
        // (round 22: the neural voices, src/audio/neuralvoice)
        nvSettingsRows(row, select);
        // (round 11, sound: two more faders under the master volume; audio/audio.js setVolume)
        row('Effects volume', range('sfxVolume', 0, 1, 0.05, pct), 'Engines, tyres, guns, crashes, sirens, footsteps and the people around you.');
        row('Ambience volume', range('ambienceVolume', 0, 1, 0.05, pct), 'The sound of the place: the city, the sea, rain, insects and frogs, the murmur of a crowd, music from the bars.');
        row('Sound buffer', select('audioBuffer', ['stable', 'extra', 'low'], ['Stable (about 60 ms)', 'Extra stable (for a busy or weak computer)', 'Low latency (about 10 ms: may crackle)']),
            'How far ahead the sound is prepared. A longer buffer cannot run dry when the computer is busy, so the sound does not crackle or drop out. Takes effect when the game is opened again.');
        // (round 20: the game in the background, core/background.js)
        row('In the background', select('background', ['pause', 'run'], ['Pause (saves processor and battery)', 'Keep running while the window is on screen']),
            'What the game does while its window is on screen but you are using another one. Hidden or minimised, it always stops: it uses almost no processor then, and after 20 seconds gives back memory it can rebuild.');
        row('Music in the background', toggle('bgMusic'), 'A music link you are playing (Spotify, YouTube, SoundCloud, a file) keeps playing while the game is in the background. The game\'s own sounds always stop there.');
        row('Hit sound', toggle('hitSound'), 'A short tick when a shot lands on a person, a vehicle or a target.');
        if (this.soundRows) this.soundRows(f, row);

        section('Controls');
        row('Mouse sensitivity', range('sensitivity', 0.2, 3, 0.1, (v) => `${v.toFixed(1)}x`));
        row('Invert mouse Y', select('invertY', [false, true], ['No', 'Yes']));
        row('Crosshair', select('crossStyle', ['auto', 'cross', 'dot', 'circle'], ['By weapon: cross, ring for shotguns, dot for rifles', 'Cross', 'Dot', 'Circle']));
        row('Crosshair colour', select('crossColor', ['white', 'aqua', 'gold', 'pink', 'green'], ['White', 'Aqua', 'Gold', 'Pink', 'Green']));
        row('Crosshair size', range('crossSize', 0.7, 1.6, 0.1, pct));

        section('Interface');
        row('Interface animation', select('uiAnim', ['auto', true, false], ['As the system asks (reduce motion)', 'On', 'Off']),
            'Menus that slide and fade, notifications, the pulse of the stars. Off also stops the beat of the low-health warning.');
        // (round 30) reading and seeing
        section('Accessibility');
        row('Text size', select('uiText', [0.9, 1, 1.15, 1.3], ['Small', 'Normal', 'Large', 'Largest']),
            'The size of every menu and of the HUD: the speedometer, the minimap, money and prompts grow with it.');
        row('Subtitle size', select('subSize', [1, 1.2, 1.4], ['Normal', 'Large', 'Largest']), 'What people say in missions and on the phone, at the bottom of the screen.');
        row('Subtitle background', select('subBg', ['soft', 'solid', 'none'], ['A light shade (the default)', 'A solid dark box: easiest to read over a bright street', 'None: the words alone, with an outline']));
        row('Colour-blind markers', toggle('cbMarkers'), 'Map and minimap markers and the route lines in colours that stay apart for every kind of colour blindness; the objective\'s route is also dashed, the waypoint\'s solid.');
        // (round 31) the four optional packs: what each adds, installed or not, its size and version (assets/packs.js)
        section('Packs');
        packsSettingsRows(row, (label, fn, cls) => this.button(label, fn, cls), () => { if (this.handlers.restart) this.handlers.restart(); }, lookInstall);
        for (const hook of this.settingsHooks) { try { hook({ section, row, select, range, toggle, form: f }); } catch (e) { console.error(e); } }

        // the tabs
        // (round 30) grouped down the left: Graphics, Gameplay, Sound, Controls, Interface; a section a module adds
        // that no group names goes under Gameplay
        const tb = $('settingstabs');
        tb.innerHTML = '';
        const placed = new Set();
        const groups = TAB_GROUPS.map(([name, list]) => [name, list.filter((t) => tabs.includes(t))]);
        const rest = tabs.filter((t) => !TAB_GROUPS.some(([, list]) => list.includes(t)));
        if (rest.length) groups[1][1].push(...rest);
        for (const [name, list] of groups) {
            if (!list.length) continue;
            const h = this.el('div', 'tabgroup', name); h.setAttribute('aria-hidden', 'true'); tb.appendChild(h);
            for (const t of list) { if (placed.has(t)) continue; placed.add(t); const b = this.el('button', '', t); b.type = 'button'; b.dataset.tab = t; b.setAttribute('role', 'tab'); tb.appendChild(b); }
        }
        if (!tabs.includes(this.tab)) this.tab = tabs[0];
        this.settingsTab(this.tab, true);
    }
    // Show one section of the settings.
    settingsTab(name, quiet = false) {
        this.tab = name;
        for (const b of $('settingstabs').querySelectorAll('button')) { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
        const desc = $('settingsdesc');
        if (desc) { const g = TAB_GROUPS.find(([, list]) => list.includes(name)); desc.innerHTML = `<b>${esc(g && g[0] !== name ? `${g[0]} \u203a ${name}` : name)}</b><span>${esc(TAB_DESC[name] || '')}</span>`; }
        for (const el of $('settingsform').children) {
            const hide = el.dataset.sec !== name;
            // (the restart row has its own reason to hide)
            if (el.id === 'restartrow') el.classList.toggle('hidden', hide || !this.restartNeeded);
            else el.classList.toggle('hidden', hide);
        }
        if (!quiet) { const f = $('settingsform'); f.scrollTop = 0; f.style.animation = 'none'; void f.offsetWidth; f.style.animation = ''; }
    }
    setRestartNeeded(v) {
        this.restartNeeded = !!v;
        const el = $('restartrow');
        if (el) el.classList.toggle('hidden', !v || el.dataset.sec !== this.tab);
    }
    changed(key) {
        saveSettings(this.settings);
        if (key === 'uiAnim' || key === 'all') this.applyAnim();
        else if (key === 'uiText' || key === 'subSize' || key === 'subBg' || key === 'cbMarkers') this.applyLook();
        if (this.onSettingsChanged) this.onSettingsChanged(key);
    }
    // Interface animation: on, off, or as the system's "reduce motion" asks.
    applyAnim() {
        const v = this.settings.uiAnim;
        const c = document.documentElement.classList;
        c.toggle('noanim', v === false || v === 'false');
        c.toggle('anim', v === true || v === 'true');
        this.applyLook();
    }
    // (round 30) text size, the subtitles' size and background, colour-blind markers: CSS variables and classes on
    // the page, set when a setting changes (never on a frame); the HUD's canvases are sized again for the new text
    applyLook() {
        const s = this.settings, root = document.documentElement;
        const t = [0.9, 1, 1.15, 1.3].includes(Number(s.uiText)) ? Number(s.uiText) : 1;
        if (t !== this.lookText) { this.lookText = t; root.style.setProperty('--ui-text', String(t)); this.sized = false; this.stripDrawn = false; if (this.e) this.drawCompassStrip(); }
        root.style.setProperty('--sub-scale', String([1, 1.2, 1.4].includes(Number(s.subSize)) ? Number(s.subSize) : 1));
        root.dataset.subbg = s.subBg === 'solid' || s.subBg === 'none' ? s.subBg : 'soft';
        const cb = s.cbMarkers === true || s.cbMarkers === 'true';
        root.classList.toggle('cbsafe', cb);
        if (this.maps && this.maps.cb !== cb) { this.maps.cb = cb; this.maps.filtersChanged(); }
    }

    // ------------------------------------------------------------ keyboard and gamepad in the menus
    sound(kind) {
        const a = this.audio ? this.audio() : null;
        if (!a || !a.ok) return;
        if (kind === 'move') { if (a.tone) a.tone(1250, 0.035, 0.035, 'sine'); } else if (a.click) a.click();
    }
    root() { return this.current ? $(this.current) : null; }
    focusables() {
        const r = this.root();
        if (!r) return [];
        // (a box over the screen, marked data-modal, has the keys and the pad to itself: the title's list of cities)
        const m = r.querySelector('[data-modal]:not(.hidden)') || r;
        return Array.from(m.querySelectorAll('button, select, input[type=range], canvas[tabindex="0"]')).filter((el) => !el.disabled && el.offsetParent !== null);
    }
    focusFirst() {
        const r = this.root();
        if (!r) return;
        const el = r.querySelector('.menu:not(.row) button:not(.hidden), .tabs button.on, button.primary:not(.hidden)') || this.focusables()[0];
        if (el && el.offsetParent !== null) { try { el.focus({ preventScroll: true }); } catch (e) { /* not essential */ } }
    }
    // Move the focus to the nearest control in a direction (dx, dy are -1, 0 or 1).
    moveFocus(dx, dy) {
        const list = this.focusables();
        if (!list.length) return;
        const cur = document.activeElement;
        const i = list.indexOf(cur);
        if (i < 0) { list[0].focus(); this.sound('move'); return; }
        const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
        let best = null, bs = 1e18;
        for (const el of list) {
            if (el === cur) continue;
            const b = el.getBoundingClientRect();
            const ex = Math.max(b.left, Math.min(ax, b.right)), ey = Math.max(b.top, Math.min(ay, b.bottom));
            const along = dx ? (ex - ax) * dx : (ey - ay) * dy, across = dx ? Math.abs(ey - ay) : Math.abs(ex - ax);
            const lead = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : (dy > 0 ? b.top - a.bottom : a.top - b.bottom);
            if (lead < -2 || along <= 0) continue;
            const score = along + across * 3;
            if (score < bs) { bs = score; best = el; }
        }
        if (!best && dy) {
            // nothing further up or down: a long page (the criminal record) scrolls instead
            const scr = this.scrollerOf(cur, dy);
            if (scr) { scr.scrollBy({ top: dy * 120 }); return; }
        }
        if (!best) best = list[(i + (dx + dy > 0 ? 1 : -1) + list.length) % list.length];
        best.focus(); best.scrollIntoView({ block: 'nearest' });
        this.sound('move');
    }
    // The part of the current screen that scrolls and has room to go in direction dy, or null.
    scrollerOf(from, dy) {
        const root = (this.current && document.getElementById(this.current)) || (from && from.closest('.screen'));
        if (!root) return null;
        for (const el of root.querySelectorAll('*')) {
            if (el.scrollHeight <= el.clientHeight + 2) continue;
            const ov = getComputedStyle(el).overflowY;
            if (ov !== 'auto' && ov !== 'scroll') continue;
            if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return el;
        }
        return null;
    }
    // Left and right on a slider or a choice change it.
    adjust(el, dir) {
        if (el.tagName === 'INPUT' && el.type === 'range') {
            const step = Number(el.step) || 1, v = Math.max(Number(el.min), Math.min(Number(el.max), Number(el.value) + dir * step));
            if (v !== Number(el.value)) { el.value = String(Math.round(v / step) * step); el.dispatchEvent(new Event('input', { bubbles: true })); this.sound('move'); }
            return true;
        }
        if (el.tagName === 'SELECT') {
            const n = el.options.length, i = Math.max(0, Math.min(n - 1, el.selectedIndex + dir));
            if (i !== el.selectedIndex) {
                const label = el.closest('.form') ? el.previousElementSibling : null;
                el.selectedIndex = i; el.dispatchEvent(new Event('change', { bubbles: true })); this.sound('move');
                // (a choice can rebuild the form: the focus goes back to the same row)
                if (!el.isConnected && label) { const l = Array.from($('settingsform').querySelectorAll('label')).find((x) => x.textContent === label.textContent); const again = l && l.nextElementSibling; if (again && again.focus) again.focus(); }
            }
            return true;
        }
        return false;
    }
    // LB / RB, or left and right on a tab: the next tab of the screen.
    nextTab(dir) {
        const r = this.root();
        const bar = r && r.querySelector('.tabs, .shoptabs');
        if (!bar) return false;
        const tabs = Array.from(bar.querySelectorAll('button'));
        const i = tabs.findIndex((b) => b.classList.contains('on'));
        const t = tabs[(Math.max(0, i) + dir + tabs.length) % tabs.length];
        if (!t) return false;
        t.click();
        const again = Array.from((this.root() || document).querySelectorAll('.tabs button, .shoptabs button')).find((b) => b.classList.contains('on'));
        if (again) again.focus();
        return true;
    }
    back() {
        const r = this.root();
        if (!r) return;
        const m = r.querySelector('[data-modal]:not(.hidden)'), c = m && m.querySelector('[data-close]');
        if (c) { c.click(); return; }
        const b = r.querySelector('button[data-act="back"], button[data-act="resume"], button[data-act="leave"], button[data-act="leaveshop"]') || r.querySelector('.menu.row button');
        if (b) b.click();
    }
    bindMenuKeys() {
        window.addEventListener('keydown', (e) => {
            if (!this.current || this.current === 'loading' || e.ctrlKey || e.metaKey || e.altKey) return;
            const el = document.activeElement, onMap = el && el.id === 'bigmap';
            const k = e.code;
            const dir = k === 'ArrowLeft' ? [-1, 0] : k === 'ArrowRight' ? [1, 0] : k === 'ArrowUp' ? [0, -1] : k === 'ArrowDown' ? [0, 1] : null;
            if (onMap && this.maps.state) {
                if (dir) { this.maps.movePointer(dir[0], dir[1], 0.07); e.preventDefault(); return; }
                if (k === 'Enter' || k === 'Space') { this.maps.pickAtPointer(); this.sound('click'); e.preventDefault(); return; }
                if (k === 'Equal' || k === 'NumpadAdd') { this.maps.zoomAt(1.3); return; }
                if (k === 'Minus' || k === 'NumpadSubtract') { this.maps.zoomAt(1 / 1.3); return; }
            }
            if (dir) {
                e.preventDefault();
                this.padMove(dir[0], dir[1]);
            } else if (k === 'Tab') {
                const list = this.focusables();
                if (!list.length) return;
                const i = list.indexOf(el);
                list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus();
                this.sound('move');
                e.preventDefault();
            } else if (k === 'Space') {
                // (the game stops Space from scrolling the page, which also stops it pressing a button)
                if (el && el.tagName === 'BUTTON') { el.click(); e.preventDefault(); }
            }
        });
        // a tick when the pointer comes onto a button
        document.addEventListener('mouseover', (e) => {
            const b = e.target.closest && e.target.closest('button');
            if (b === this.hoverBtn) return;
            this.hoverBtn = b;
            if (b && this.current) this.sound('move');
        });
    }
    // The gamepad in the menus, once a frame while a screen is open. D-pad or left stick
    // moves, A chooses, B goes back, LB and RB change tabs; on the map the left stick
    // moves a pointer, A sets the waypoint, LT and RT zoom.
    padMenu(gp, dt) {
        if (!gp || !this.current || this.current === 'loading') { this.padPrev = null; return; }
        const bt = (i) => { const b = gp.buttons[i]; return b ? (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5) : false; };
        const ax = (i) => { const v = gp.axes[i] || 0; return Math.abs(v) < 0.35 ? 0 : v; };
        // (the first look at the pad after a screen opens only notes what is held, so a
        // button still down from the game chooses nothing)
        if (!this.padPrev) { this.padPrev = { held: 0, dir: '', b: [] }; for (let i = 0; i < gp.buttons.length; i++) this.padPrev.b[i] = bt(i); return; }
        const P = this.padPrev;
        const el = document.activeElement, onMap = el && el.id === 'bigmap' && this.maps.state;
        const edge = (i) => { const now = bt(i), was = !!P.b[i]; P.b[i] = now; return now && !was; };
        const lx = ax(0), ly = ax(1);
        if (onMap) {
            if (lx || ly) this.maps.movePointer(lx, ly, dt || 0.016);
            const z = (bt(7) ? 1 : 0) - (bt(6) ? 1 : 0);
            if (z) this.maps.zoomAt(1 + z * 1.2 * (dt || 0.016));
            if (edge(0)) { this.maps.pickAtPointer(); this.sound('click'); }
        } else if (edge(0)) { if (el && el.click && el !== document.body) el.click(); }
        if (edge(1)) this.back();
        if (edge(4)) this.nextTab(-1);
        if (edge(5)) this.nextTab(1);
        // directions, with a repeat while held
        let dx = bt(15) ? 1 : bt(14) ? -1 : 0, dy = bt(13) ? 1 : bt(12) ? -1 : 0;
        if (!onMap && !dx && !dy) { dx = lx > 0.5 ? 1 : lx < -0.5 ? -1 : 0; dy = ly > 0.5 ? 1 : ly < -0.5 ? -1 : 0; if (dx && dy) { if (Math.abs(lx) > Math.abs(ly)) dy = 0; else dx = 0; } }
        const d = dx || dy ? `${dx},${dy}` : '';
        if (d !== P.dir) { P.dir = d; P.held = 0; if (d) this.padMove(dx, dy); }
        else if (d) { P.held += dt || 0.016; if (P.held > 0.38) { P.held -= 0.11; this.padMove(dx, dy); } }
    }
    padMove(dx, dy) {
        const el = document.activeElement;
        if (dx && el && this.adjust(el, dx)) return;
        // on a row of tabs the arrows along the row change the tab; (round 30) the settings' tabs stand in a column
        // down the left, so there up and down change it and right goes into the section
        const bar = el && el.closest ? el.closest('.tabs, .shoptabs') : null;
        if (bar) {
            const vert = bar.getAttribute('aria-orientation') === 'vertical' && getComputedStyle(bar).flexDirection === 'column';
            const along = vert ? dy : dx;
            if (along && this.nextTab(along)) return;
        }
        this.moveFocus(dx, dy);
    }

    // ------------------------------------------------------------ messages
    message(text, secs = 3) { const el = this.e.msg; el.textContent = text; el.style.opacity = 1; this.msgTimer = secs; }
    big(text, secs = 2.5) {
        const el = this.e.big; el.textContent = text; el.style.opacity = 1; this.bigTimer = secs;
        el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    }
    // A prompt at the bottom of the screen. "E: start" shows the key as a key cap.
    hint(text) { this.hintText = this.hintReq = text || ''; this.hintReqHTML = null; }
    // (round 30) the prompt of places and crimes (#crimehint, crime/crimes.js prompt()): the same rule as hint()
    crimeHint(text) { this.crimeReq = text || ''; }
    // (round 30) The two prompt lines are written here, once a frame, not by each caller: a prompt that is asked
    // for on one frame and not the next (a system that runs every second frame) stays up for a moment instead of
    // flickering, a new prompt shows at once, and the HUD knows how many lines are up so they stack without
    // covering each other or the subtitles (a class on #hud, set only when it changes).
    commitPrompts(d) {
        const P = this.prompts || (this.prompts = [{ el: this.e.hint, shown: '', hold: 0, kbd: true }, { el: $('crimehint'), shown: '', hold: 0, kbd: false }]);
        const req = [this.hintReq || '', this.crimeReq || ''];
        let lines = 0;
        for (let i = 0; i < 2; i++) {
            const p = P[i], want = req[i];
            if (want) { p.hold = 0.28; if (want !== p.shown) this.writePrompt(p, want, i === 0 ? this.hintReqHTML : null); }
            else if (p.shown) { p.hold -= d; if (p.hold <= 0) this.writePrompt(p, ''); }
            if (p.shown) lines |= 1 << i;
        }
        if (lines !== this.promptLines) { this.promptLines = lines; this.hudEl.dataset.prompts = String(lines); }
    }
    writePrompt(p, text, html) {
        p.shown = text;
        if (html) { p.el.innerHTML = html; return; }
        if (p.kbd) { const m = /^([A-Z0-9]{1,5}): (.*)$/s.exec(text); if (m) { p.el.innerHTML = `<kbd>${esc(m[1])}</kbd>: ${esc(m[2])}`; return; } }
        p.el.textContent = text;
    }
    // The panel of a running mission or activity (HTML), or null to remove it.
    mission(text) {
        const el = this.e.mission;
        if (!text) { if (this.missionText) { this.missionText = ''; el.classList.add('hidden'); } return; }
        if (this.missionText === text) return;
        if (!this.missionText) el.classList.remove('hidden');
        this.missionText = text;
        el.innerHTML = text;
    }
    objective(text) { this.mission(text ? esc(text) : null); }
    // A line of speech at the bottom: ui.subtitle('We go at dawn.', 4, 'Marta').
    subtitle(text, secs = 4, who = '') {
        const el = this.e.subs;
        this.subCur = text;                                    // (what is up: speech.js clears only its own)
        if (!text) { el.classList.remove('show'); this.subTimer = 0; this.subRoom(0); return; }
        el.innerHTML = `${who ? `<b>${esc(who)}</b>` : ''}${esc(text)}`;
        el.classList.add('show');
        this.subTimer = secs;
        // (round 30) a tall subtitle (two lines, the larger sizes) lifts the weather radio's line above it: the height is
        // read once here, when a line is set, never on a frame
        this.subRoom(el.offsetHeight);
    }
    subRoom(h) {
        const rem = this.rem || parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const over = h > 0 ? Math.round((5.4 + 0.5) * rem + h - 8.6 * rem) : 0;
        const v = over > 0 ? `${-over}px` : '0px';
        if (v !== this.wxShift) { this.wxShift = v; this.hudEl.style.setProperty('--wx-shift', v); }
    }
    // A notification that slides in on the right and stacks under the others.
    //   kind: 'info', 'good', 'bad', 'money', 'wanted', 'mission', 'save', 'nav'
    //   icon: 'pin', 'flag', 'save', 'cash', 'star', 'info', 'warn', 'check'
    //   key:  a notification with the same key replaces the one on screen
    // Text between * is set in gold: 'Paid *$200*'.
    toast(text, opts = {}) {
        const kind = opts.kind || 'info', secs = opts.secs || 3.5;
        const icon = opts.icon || { good: 'check', bad: 'warn', money: 'cash', wanted: 'star', mission: 'flag', save: 'save', nav: 'pin' }[kind] || 'info';
        const html = `<i class="ico-${icon}"></i><span>${esc(text).replace(/\*([^*]+)\*/g, '<b>$1</b>')}</span>`;
        let t = opts.key ? this.toasts.find((x) => x.key === opts.key && !x.out) : null;
        if (t) { t.el.className = `toast ${kind}`; t.el.innerHTML = html; t.t = secs; return t; }
        const el = this.el('div', `toast ${kind}`);
        el.innerHTML = html;
        this.e.toasts.appendChild(el);
        t = { el, t: secs, key: opts.key || null, out: false };
        this.toasts.push(t);
        // five at most: the oldest goes
        const live = this.toasts.filter((x) => !x.out);
        if (live.length > 5) live[0].t = 0;
        return t;
    }
    // The saving mark: ui.saving(true) after a save that worked, ui.saving(false, why) after one that did not.
    saving(ok, why = '') {
        const el = this.e.save;
        el.classList.remove('hidden');
        el.classList.toggle('bad', !ok);
        el.lastElementChild.textContent = ok ? 'Saving' : 'Not saved';
        this.saveTimer = ok ? 1.3 : 4;
        if (!ok) this.toast(why || 'The game could not be saved in this browser', { kind: 'bad', key: 'savefail', secs: 7 });
    }
    showHud(v) { this.hudEl.classList.toggle('hidden', !v); if (v) this.maps.miniKey = ''; }
    // A line in the pause menu (the HUD's messages are hidden while paused).
    pauseNote(text, bad = false) {
        const el = $('pausenote');
        el.textContent = text || '';
        el.classList.toggle('bad', !!bad);
        this.pauseNoteTimer = text ? (bad ? 9 : 4) : 0;
    }
    // Fade the picture to night and back (a car that went into the sea is put back).
    fade(on) { $('fade').style.opacity = on ? 1 : 0; }

    tick(dt) {
        const d = dt || 0.016;
        if (this.msgTimer > 0) { this.msgTimer -= dt; if (this.msgTimer <= 0) this.e.msg.style.opacity = 0; }
        if (this.bigTimer > 0) { this.bigTimer -= dt; if (this.bigTimer <= 0) this.e.big.style.opacity = 0; }
        if (this.subTimer > 0) { this.subTimer -= dt; if (this.subTimer <= 0) { this.e.subs.classList.remove('show'); this.subRoom(0); } }
        this.commitPrompts(d);
        if (this.pauseNoteTimer > 0) { this.pauseNoteTimer -= d; if (this.pauseNoteTimer <= 0) $('pausenote').textContent = ''; }
        if (this.saveTimer > 0) { this.saveTimer -= d; if (this.saveTimer <= 0) this.e.save.classList.add('hidden'); }
        if (this.toasts.length) {
            for (let i = this.toasts.length - 1; i >= 0; i--) {
                const t = this.toasts[i];
                t.t -= d;
                if (!t.out && t.t <= 0) { t.out = true; t.el.classList.add('out'); t.t = 0.32; }
                else if (t.out && t.t <= 0) { t.el.remove(); this.toasts.splice(i, 1); }
            }
        }
        // money counts up (or down) to what it is
        if (this.moneyShown !== null && this.moneyShown !== this.moneyTarget) {
            const diff = this.moneyTarget - this.moneyShown;
            const step = Math.max(1, Math.abs(diff) * Math.min(1, d * 7));
            this.moneyShown = Math.abs(diff) <= step ? this.moneyTarget : this.moneyShown + Math.sign(diff) * step;
            this.writeMoney();
        }
        if (this.moneyFx > 0) { this.moneyFx -= d; if (this.moneyFx <= 0) this.e.money.className = ''; }
        // where the shots came from: the arcs fade
        for (const g of this.dmg) if (g.t > 0) { g.t -= d; if (g.t <= 0) g.el.style.opacity = '0'; }
    }

    // ------------------------------------------------------------ the HUD's values
    // The area, and the street when there is one: "12th Street · Downtown Core".
    setDistrict(name, street = '') {
        const t = street ? `${street} · ${name}` : name;
        if (t !== this.lastDistrict) { this.lastDistrict = t; this.e.district.textContent = t; }
    }
    setClock(hour, weather) {
        const h = Math.floor(hour), m = Math.floor((hour - h) * 60);
        const key = h * 60 + m;
        if (key === this.clockKey && weather === this.clockWeather) return;
        this.clockKey = key; this.clockWeather = weather;
        this.e.clock.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}  ${weather}`;
    }
    writeMoney() {
        const v = Math.round(this.moneyShown);
        if (v === this.moneyInt) return;
        this.moneyInt = v;
        this.e.money.textContent = `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`;
    }
    // The money on the HUD counts to the new value, and a notification says what was
    // gained or lost. ui.setMoney(v, true) sets it without either (a game just loaded).
    setMoney(v, quiet = false) {
        v = Math.round(v);
        if (this.moneyShown === null || quiet) { this.moneyShown = v; this.moneyTarget = v; this.moneySum = 0; this.writeMoney(); return; }
        if (v === this.moneyTarget) return;
        const diff = v - this.moneyTarget;
        this.moneyTarget = v;
        const el = this.e.money;
        // (two names for the same animation, taken in turn: it starts again without the page being laid out)
        this.moneyFlip = !this.moneyFlip;
        el.className = `${diff > 0 ? 'up' : 'down'} ${this.moneyFlip ? 'a' : 'b'}`;
        this.moneyFx = 0.9;
        // gains and losses within a few seconds add up in one notification
        const live = this.toasts.find((x) => x.key === 'money' && !x.out);
        this.moneySum = (live ? this.moneySum || 0 : 0) + diff;
        const s = this.moneySum;
        this.toast(`${s >= 0 ? '+' : '-'}$${Math.abs(s).toLocaleString('en-US')}`, { kind: s >= 0 ? 'money' : 'bad', icon: 'cash', key: 'money', secs: 3 });
    }
    // n stars; blink: the police have lost sight. A star that is new pops.
    setStars(n, blink) {
        const el = this.e.stars;
        if (this.starN === n && this.starBlink === blink) return;
        const was = this.starN || 0;
        this.starBlink = blink;
        if (n !== this.starN) {
            this.starN = n;
            let h = '';
            for (let i = 0; i < 5; i++) h += `<span class="${i < n ? (i >= was ? 'on new' : 'on') : 'off'}">&#9733;</span>`;
            el.innerHTML = n > 0 ? h : '';
            if (n > was) this.toast(`Wanted: ${'★'.repeat(n)}`, { kind: 'wanted', key: 'wanted', secs: 3 });
            else if (n === 0 && was > 0) this.toast('The police have lost you', { kind: 'good', key: 'wanted', secs: 3.5 });
        }
        el.classList.toggle('blink', !!blink);
    }
    setCards(n, total) { if (n === this.cardsN) return; this.cardsN = n; $('cards').textContent = `Postcards ${n}/${total}`; }
    setRadio(name) { const el = $('radio'); if (el.textContent !== name) el.textContent = name; }
    setFps(text) { this.fpsEl.textContent = text; }
    toggleFps(v) { this.fpsEl.classList.toggle('hidden', !v); }

    // The compass strip at the top: the heading (radians, 0 north, clockwise) and the
    // bearings of the waypoint and of the objective (radians, or null).
    setCompass(heading, wp, obj) {
        let deg = heading * 57.29578; deg -= Math.floor(deg / 360) * 360;
        const q = Math.round(deg * 4);
        if (q !== this.compassQ) {
            this.compassQ = q;
            this.e.strip.style.transform = `translateX(${(13 - (deg - STRIP0) * DEG).toFixed(3)}rem)`;
            const h = HEADINGS[Math.round(deg / 45) % 8];
            if (h !== this.headingText) { this.headingText = h; this.e.heading.textContent = h; }
        }
        this.tick1(this.e.cwp, wp, deg, 0);
        this.tick1(this.e.cobj, obj, deg, 1);
    }
    tick1(el, bearing, deg, i) {
        const K = this.tickKey || (this.tickKey = [-1e9, -1e9]);
        if (bearing === null || bearing === undefined) { if (K[i] !== -1e9) { K[i] = -1e9; el.classList.add('hidden'); } return; }
        let d = bearing * 57.29578 - deg; d -= Math.round(d / 360) * 360;
        d = Math.max(-58, Math.min(58, d));
        const q = Math.round(d * 4);
        if (q === K[i]) return;
        if (K[i] === -1e9) el.classList.remove('hidden');
        K[i] = q;
        el.style.transform = `translateX(${(d * DEG).toFixed(3)}rem) rotate(-45deg)`;
    }
    // The strip is drawn once (and again when the window's size changes): 480 degrees.
    drawCompassStrip() {
        const cv = this.e.strip, dpr = Math.min(2, window.devicePixelRatio || 1);
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        this.rem = rem;          // CSS pixels to a rem (the crosshair's gap is worked out in pixels)
        const W = Math.min(4096, Math.round(96 * rem * dpr)), H = Math.round(2.3 * rem * dpr);
        if (cv.width === W && cv.height === H && this.stripDrawn) return;
        cv.width = W; cv.height = H; this.stripDrawn = true;
        const ctx = cv.getContext('2d'), px = W / 480;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let d = 0; d <= 480; d += 5) {
            const a = ((d + STRIP0) % 360 + 360) % 360, x = d * px;
            const major = a % 45 === 0, mid = a % 15 === 0;
            ctx.fillStyle = major ? '#ffc23a' : 'rgba(255,246,238,0.75)';
            const h = major ? H * 0.3 : mid ? H * 0.22 : H * 0.12;
            ctx.fillRect(x - (major ? 1.2 : 0.7) * dpr, H - h, (major ? 2.4 : 1.4) * dpr, h);
            if (major) {
                ctx.font = `800 ${Math.round(H * (a % 90 === 0 ? 0.46 : 0.34))}px sans-serif`;
                ctx.fillStyle = a === 0 ? '#ff4fa3' : '#fff6ee';
                ctx.fillText(HEADINGS[a / 45], x, H * 0.36);
            } else if (mid) {
                ctx.font = `600 ${Math.round(H * 0.26)}px sans-serif`;
                ctx.fillStyle = 'rgba(255,246,238,0.6)';
                ctx.fillText(String(a), x, H * 0.38);
            }
        }
    }
    // The directions over the minimap: game.nav, or null.
    setNav(nav) {
        const el = this.e.nav;
        const t = nav && nav.target;
        if (!t && nav && nav.arrivedUntil > performance.now()) {
            // just arrived: "Arrived" and the place's name for a few seconds
            if (!this.navOn) { this.navOn = true; el.classList.remove('hidden'); }
            if (this.navText !== 'Arrived') { this.navText = 'Arrived'; this.e.navtext.textContent = 'Arrived'; }
            if (this.navIcon !== 'flag') { this.navIcon = 'flag'; this.e.navicon.className = 'navicon flag'; }
            const lab = nav.arrivedLabel || '';
            if (this.navDq !== lab) { this.navDq = lab; this.e.navdist.textContent = lab; }
            return;
        }
        if (!t) { if (this.navOn) { this.navOn = false; el.classList.add('hidden'); } return; }
        if (!this.navOn) { this.navOn = true; el.classList.remove('hidden'); this.navKey = ''; }
        const turn = nav.turn, text = turn.text || t.label, icon = turn.text ? turn.icon : 'flag';
        const d = nav.distance, dq = d < 1000 ? Math.round(d / 10) : 1000 + Math.round(d / 100);
        if (text !== this.navText) { this.navText = text; this.e.navtext.textContent = text; }
        if (icon !== this.navIcon) { this.navIcon = icon; this.e.navicon.className = `navicon ${icon}`; }
        if (dq !== this.navDq) { this.navDq = dq; this.e.navdist.textContent = fmtDist(d, !!this.settings.mph); }
        if (t.objective !== this.navObj) { this.navObj = t.objective; el.classList.toggle('obj', !!t.objective); }
    }
    // Hit from a direction: angle in radians round the player, 0 ahead, clockwise.
    damageFrom(angle) {
        let g = this.dmg[0];
        for (const x of this.dmg) if (x.t < g.t) g = x;
        g.t = 1.1; g.a = angle;
        g.el.style.transform = `rotate(${angle.toFixed(3)}rad)`;
        g.el.style.opacity = '1';
    }

    // The canvases of the HUD follow the size they are shown at. Once after the window
    // changes size, never on an ordinary frame.
    resizeHud() {
        if (this.sized) return;
        this.sized = true;
        this.maps.resize();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cv = this.speedo.canvas, css = cv.clientWidth || 208;
        const px = Math.max(160, Math.min(520, Math.round(css * dpr)));
        if (cv.width !== px) { cv.width = px; cv.height = px; }
        this.face = null; this.speedoKey = -1;
        this.stripDrawn = false; this.drawCompassStrip();
        const ch = document.getElementById('crosshair'), cpx = Math.max(200, Math.min(640, Math.round(12.5 * this.rem * dpr)));
        if (ch.width !== cpx) { ch.width = cpx; ch.height = cpx; }
        this.compassQ = -1;
    }

    // ------------------------------------------------------------ speedometer
    // The dial's face (ring, ticks, numbers) is drawn once into a picture; a frame
    // draws that picture, two arcs and three numbers, and only when one of them changed.
    drawSpeedo(v) {
        const E = this.e;
        if (!v) { if (this.speedoOn !== false) { this.speedoOn = false; E.vehicle.style.display = 'none'; } return; }
        if (this.speedoOn !== true) { this.speedoOn = true; E.vehicle.style.display = ''; this.speedoKey = -1; this.sized = false; }
        this.resizeHud();
        if (v.name !== this.vnameText) { this.vnameText = v.name; E.vname.textContent = v.name; }
        const mph = this.settings.mph;
        const speed = Math.abs(v.speed) * (mph ? 2.23694 : 3.6);
        const maxS = v.maxDial || (mph ? 200 : 320);
        const unit = v.unit || (mph ? 'MPH' : 'KM/H');
        const rf = v.rpm !== undefined ? Math.min(1, v.rpm / v.redline) : -1;
        const dmg = v.damage !== undefined && v.damage > 0.02 ? Math.min(1, v.damage) : 0;
        // (numbers, not strings: nothing is allocated on a frame where nothing changed)
        // (round 30: the speed as it is written, whole numbers, and the rev counter's lit segments: a redraw only when
        // what can be seen changes)
        const key = Math.round(speed) + (rf < 0 ? 0 : Math.round(rf * SP.segs) + 1 + (rf > 0.92 ? 32 : 0)) * 4096 + Math.round(dmg * 40) * 2097152;
        if (key === this.speedoKey && v.gear === this.gearText && v.extra === this.extraText && maxS === this.faceMax) return;
        // (round 30, Mini: at most about 22 redraws a second, a gear change at once: the dial reads the same and the
        // edition that holds 30 frames a second on a Chromebook gets the time back)
        if (MINI_ED && v.gear === this.gearText && maxS === this.faceMax) { const now = performance.now(); if (now - (this.speedoAt || 0) < 45) return; this.speedoAt = now; }
        this.speedoKey = key; this.gearText = v.gear; this.extraText = v.extra;
        const ctx = this.speedo, S = ctx.canvas.width, u = S / 220;
        if (!this.face || this.faceMax !== maxS || this.faceUnit !== unit || this.face.width !== S) this.drawFace(S, maxS, unit);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, S, S);
        ctx.drawImage(this.face, 0, 0);
        ctx.setTransform(u, 0, 0, u, 0, 0);
        const cx = SP.cx, cy = SP.cy, R = SP.R, a0 = SP.a0, a1 = SP.a1;
        ctx.lineCap = 'round';
        // (round 30) the rev counter: a ring of segments inside the dial, aqua, then gold, red at the top; all of them red
        // at the shift point
        if (rf >= 0) {
            // (one path a colour: three strokes at most, however many segments are lit)
            const lit = Math.round(rf * SP.segs), shift = rf > 0.92, da = (a1 - a0) / SP.segs;
            ctx.lineWidth = 5; ctx.lineCap = 'butt';
            for (let k = 0; k < 3; k++) {
                let any = false;
                ctx.beginPath();
                for (let i = 0; i < lit; i++) {
                    const f = i / SP.segs, grp = shift || f >= 0.86 ? 2 : f >= 0.68 ? 1 : 0;
                    if (grp !== k) continue;
                    const s0 = a0 + i * da + 0.012;
                    ctx.moveTo(cx + Math.cos(s0) * SP.rR, cy + Math.sin(s0) * SP.rR); ctx.arc(cx, cy, SP.rR, s0, a0 + (i + 1) * da - 0.022); any = true;
                }
                if (any) { ctx.strokeStyle = k === 2 ? '#ff4d5e' : k === 1 ? '#ffc23a' : '#5ee9e2'; ctx.stroke(); }
            }
            ctx.lineCap = 'round';
        }
        // the speed: a bright arc with a dot at its end
        const sf = Math.min(1, speed / maxS);
        if (sf > 0.002) {
            const ae = a0 + (a1 - a0) * sf;
            ctx.beginPath(); ctx.arc(cx, cy, R, a0, ae); ctx.strokeStyle = this.speedGrad; ctx.lineWidth = 8; ctx.stroke();
            ctx.beginPath(); ctx.arc(cx + Math.cos(ae) * R, cy + Math.sin(ae) * R, 5.5, 0, 7); ctx.fillStyle = '#fff6ee'; ctx.fill();
        }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff6ee'; ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(String(Math.round(speed)), cx, cy - 6);
        if (v.gear !== undefined && v.gear !== '') {
            const gtxt = String(v.gear), gw = Math.max(30, 12 + gtxt.length * 12);
            ctx.fillStyle = 'rgba(11,10,42,0.9)'; ctx.beginPath(); rrect(ctx, cx - gw / 2, cy + 33, gw, 24, 6); ctx.fill();
            ctx.lineWidth = 1.6; ctx.strokeStyle = gtxt === 'R' ? '#ff3d9a' : rf > 0.92 ? '#ff4d5e' : '#ffc23a'; ctx.stroke();
            ctx.font = '900 16px "Segoe UI", system-ui, sans-serif'; ctx.fillStyle = gtxt === 'R' ? '#ff7ab8' : gtxt === 'N' ? '#fff6ee' : '#ffc23a';
            ctx.fillText(gtxt, cx, cy + 45.5);
        }
        if (v.extra) { ctx.font = '700 11px "Segoe UI", system-ui, sans-serif'; ctx.fillStyle = '#fff6ee'; ctx.fillText(v.extra, cx, cy + 69); }
        if (dmg > 0) {
            // the bodywork's damage: a thin bar under the gear, gold then red
            ctx.fillStyle = 'rgba(255,246,238,0.2)'; ctx.beginPath(); rrect(ctx, cx - 34, cy + 80, 68, 4, 2); ctx.fill();
            ctx.fillStyle = dmg > 0.7 ? '#ff4d5e' : '#ffc23a'; ctx.beginPath(); rrect(ctx, cx - 34, cy + 80, Math.max(4, 68 * dmg), 4, 2); ctx.fill();
        }
    }
    // The dial's face, drawn once into a picture (again when the size, the unit or the top speed changes): the
    // glass disc, the ticks and numbers, the unlit rev segments and the unit.
    drawFace(S, maxS, unit) {
        const c = this.face && this.face.width === S ? this.face : document.createElement('canvas');
        c.width = S; c.height = S;
        const ctx = c.getContext('2d'), u = S / 220;
        ctx.setTransform(u, 0, 0, u, 0, 0);
        const cx = SP.cx, cy = SP.cy, R = SP.R, a0 = SP.a0, a1 = SP.a1;
        // a dark glass disc behind the gauge, so it reads over zebra stripes and tail lights
        const bg = ctx.createRadialGradient(cx, cy - 20, R * 0.1, cx, cy, R + 14);
        bg.addColorStop(0, 'rgba(27,21,82,0.9)'); bg.addColorStop(0.75, 'rgba(11,10,42,0.82)'); bg.addColorStop(1, 'rgba(11,10,42,0.35)');
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(cx, cy, R + 13, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx, cy, R + 13, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,246,238,0.16)'; ctx.lineWidth = 1.2; ctx.stroke();
        // the track of the speed arc
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.strokeStyle = 'rgba(255,246,238,0.13)'; ctx.lineWidth = 8; ctx.stroke();
        // ticks: long at each number, short between
        const step = maxS > 800 ? 200 : maxS > 250 ? 40 : 20;
        ctx.lineCap = 'butt';
        for (let s = 0; s <= maxS + 0.01; s += step / 2) {
            const a = a0 + (a1 - a0) * (s / maxS), major = Math.round(s / step) * step === s;
            const r0 = R - 7, r1 = major ? R - 15 : R - 11;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
            ctx.strokeStyle = major ? 'rgba(255,246,238,0.85)' : 'rgba(255,246,238,0.4)'; ctx.lineWidth = major ? 2 : 1.2; ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,246,238,0.88)'; ctx.font = '700 10px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let s = 0; s <= maxS; s += step) {
            const a = a0 + (a1 - a0) * (s / maxS);
            ctx.fillText(String(s), cx + Math.cos(a) * (R - 25), cy + Math.sin(a) * (R - 25));
        }
        // the rev counter's unlit segments
        const da = (a1 - a0) / SP.segs;
        ctx.lineWidth = 5;
        for (let i = 0; i < SP.segs; i++) {
            ctx.strokeStyle = i / SP.segs >= 0.86 ? 'rgba(255,77,94,0.28)' : 'rgba(255,246,238,0.1)';
            ctx.beginPath(); ctx.arc(cx, cy, SP.rR, a0 + i * da + 0.012, a0 + (i + 1) * da - 0.022); ctx.stroke();
        }
        ctx.font = '800 10px "Segoe UI", system-ui, sans-serif'; ctx.fillStyle = '#5ee9e2';
        ctx.fillText(unit, cx, cy + 20);
        ctx.font = '700 8px "Segoe UI", system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,246,238,0.5)';
        ctx.fillText('RPM', cx + Math.cos(a1 - 0.2) * (SP.rR - 11), cy + Math.sin(a1 - 0.2) * (SP.rR - 11));
        // the colours of the speed arc: aqua, gold, orange, pink round the dial
        const g = ctx.createConicGradient ? ctx.createConicGradient(a0 - 0.2, cx, cy) : null;
        if (g) { g.addColorStop(0, '#5ee9e2'); g.addColorStop(0.3, '#ffc23a'); g.addColorStop(0.55, '#ff8a3c'); g.addColorStop(0.8, '#ff3d9a'); g.addColorStop(1, '#ff3d9a'); }
        this.speedGrad = g || '#ff8a3c';
        this.face = c; this.faceMax = maxS; this.faceUnit = unit;
    }

    // ------------------------------------------------------------ maps (ui/maps.js)
    buildMap(plan, content) { this.maps.buildMap(plan, content); this.mapCanvas = this.maps.mapCanvas; this.mapScale = this.maps.mapScale; this.plan = plan; }
    toMap(x, z) { return this.maps.toMap(x, z); }
    drawMinimap(px, pz, heading, blips, zoom, policeCircle, nav, blipVersion) { this.resizeHud(); this.maps.drawMinimap(px, pz, heading, blips, zoom, policeCircle, nav && nav.path ? nav : null, blipVersion); }
    drawBigMap(px, pz, heading, blips, nav) { this.maps.drawBigMap(px, pz, heading, blips, nav); }
}

export { CATS, ICONS, fmtDist };
