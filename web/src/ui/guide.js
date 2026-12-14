// The Guide: help inside the game, for someone who has never played. "Guide" on the title screen and in
// the pause menu opens a screen of short pages, each one picture (ui/guide_art.js) and a few sentences:
// the cities and the flights between them, the characters, the phone, saving, the picture settings that
// matter, and the keys.
//
// What the pages say is read from the game when the screen opens, so it is true of this copy: the
// cities this file carries and the one being played, the characters' names, the phone's apps, how often
// the game saves, and the keys and controller buttons as they are bound now (core/input.js). The Mini
// edition, which has one city, one character and fixed picture settings, gets pages worded for it.
//
// Working it: the mouse; Left and Right change the page (so do the numbered dots, and LB / RB on a
// controller), Up, Down and Tab move between the buttons, Enter or A presses, Esc or B goes back to the
// menu the Guide was opened from (the title screen or the pause menu).
//
// Cost: nothing while it is closed. The constructor only names the screen and its menu button; the
// style and the elements are made the first time it opens, a page's picture when that page is shown.
//
//   new GuideScreen(ui, game)       game.guide; game.guide.open(), .go(page), .pages (after an open)

import { MINI } from '../core/edition.js';
import { cityCarried } from '../core/city.js';
import { BTN } from '../core/input.js';
import { glyph, keyName } from './padui.js';
import { APP_META } from '../game/phone/icons.js';
import { cityArt, islandArt, castArt, phoneArt, savesArt, settingsArt, keysArt } from './guide_art.js';
import { carCredits } from '../vehicles/carglb.js';
import { PROFILES } from '../vehicles/carprofiles.js';

const CSS = `
#guide .guidebox{width:min(66rem,94vw);max-width:min(66rem,94vw);height:min(46rem,92vh);display:flex;flex-direction:column;overflow:hidden;padding-bottom:1.1rem}
#guide .guidebox::before{flex:none}
#guide .ghead{display:flex;align-items:baseline;justify-content:space-between;gap:1rem}
#guide .ghead h2{margin-bottom:.6rem}
#guide .gcount{font-size:.82rem;color:var(--ink-dim);white-space:nowrap}
#guide .gpage{flex:1 1 auto;min-height:0;overflow-y:auto;display:grid;grid-template-columns:minmax(0,11fr) minmax(0,12fr);gap:1.6rem;align-items:start;padding-right:.3rem;scrollbar-width:thin;scrollbar-color:rgba(255,246,238,.35) transparent}
#guide .gpage.wide{grid-template-columns:minmax(0,9fr) minmax(0,13fr)}
#guide .gart{background:rgba(11,10,42,.55);border:1px solid var(--line);border-radius:var(--radius);padding:.7rem}
#guide .gsvg{display:block;width:100%;height:auto;max-height:52vh}
#guide .gtext h3{margin:.1rem 0 .7rem;font:800 1.25rem var(--font);color:var(--aqua);letter-spacing:.01em}
#guide .gtext p{margin:0 0 .7rem;font-size:.98rem;line-height:1.5;color:var(--ink)}
#guide .gtext p b{color:var(--gold);font-weight:700}
#guide .gtext kbd{margin:0 .1em}
#guide .gcredart{padding:2.2rem 1rem;text-align:center}
#guide .gcredbig{font:800 2.2rem var(--font);color:var(--aqua)}
#guide .gcredsmall{margin-top:.6rem;color:var(--ink-dim);font-size:.95rem}
#guide .gurl{font-size:.78rem;color:var(--ink-dim);word-break:break-all}
#guide .gkeys{width:100%;border-collapse:collapse;margin:0 0 .7rem;font-size:.86rem}
#guide .gkeys th{text-align:left;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-dim);font-weight:700;padding:0 .5rem .3rem 0}
#guide .gkeys td{padding:.16rem .6rem .16rem 0;border-top:1px solid var(--line);vertical-align:middle}
#guide .gkeys td:first-child{color:var(--ink);white-space:nowrap}
#guide .gdots{flex:none;display:flex;flex-wrap:wrap;justify-content:center;gap:.45rem;margin:.8rem 0 0;border:0}
#guide .gdots button{width:2rem;height:2rem;padding:0;border-radius:999px;border:1px solid var(--line-strong);background:rgba(255,246,238,.07);color:var(--ink-dim);font-size:.82rem;font-weight:800;letter-spacing:0;text-transform:none}
#guide .gdots button::after{display:none}
#guide .gdots button.on{background:var(--grad-sun);color:var(--night);border-color:transparent}
#guide .gdots button:hover,#guide .gdots button:focus-visible{border-color:var(--aqua);box-shadow:0 0 0 .14rem rgba(94,233,226,.35);color:#fff}
#guide .gdots button.on:hover,#guide .gdots button.on:focus-visible{color:var(--night)}
#guide .gfoot{flex:none;margin-top:.7rem}
#guide .gfoot button{min-width:8.5rem}
@media (max-width:760px){
#guide .gpage,#guide .gpage.wide{grid-template-columns:1fr;gap:.9rem}
#guide .gkeys td:first-child{white-space:normal}
#guide .gsvg{max-height:32vh}
#guide .gtext p{font-size:.92rem}
#guide .gfoot button{min-width:0;padding-left:.9rem;padding-right:.9rem}
}
`;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
// A paragraph from pieces: plain text, or elements (a key cap, a controller button, a bold name).
function para(...parts) {
    const p = el('p');
    for (const part of parts) { if (part === null || part === undefined || part === '') continue; p.appendChild(typeof part === 'string' ? document.createTextNode(part) : part); }
    return p;
}
const kbd = (label) => el('kbd', '', label);
const b = (text) => el('b', '', text);
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

export class GuideScreen {
    constructor(ui, game) {
        this.ui = ui; this.game = game;
        this.at = 0; this.pages = []; this.el = null;
        ui.screens.push('guide');
        ui.on('guide', () => this.open());
        // Left and Right (the arrow keys, the d-pad, the left stick) turn the page while the Guide shows;
        // everywhere else the menus move the focus as they always did
        const move = ui.moveFocus.bind(ui);
        ui.moveFocus = (dx, dy) => { if (ui.current === 'guide' && dx && this.el) { this.go(this.at + dx); return; } move(dx, dy); };
        game.guide = this;
    }

    // ------------------------------------------------------------------ the screen
    build() {
        if (!document.getElementById('guide-css')) { const st = document.createElement('style'); st.id = 'guide-css'; st.textContent = CSS; document.head.appendChild(st); }
        const root = this.el = el('div', 'screen panel hidden'); root.id = 'guide';
        const box = el('div', 'panelbox guidebox');
        const headRow = el('div', 'ghead');
        headRow.appendChild(el('h2', '', 'Guide'));
        this.count = el('div', 'gcount'); headRow.appendChild(this.count);
        const page = this.page = el('div', 'gpage');
        this.art = el('div', 'gart');
        const text = el('div', 'gtext');
        this.title = el('h3'); this.title.id = 'guidetitle';
        this.body = el('div', 'gbody');
        text.appendChild(this.title); text.appendChild(this.body);
        page.appendChild(this.art); page.appendChild(text);
        this.dots = el('div', 'tabs gdots'); this.dots.setAttribute('role', 'tablist'); this.dots.setAttribute('aria-label', 'Pages of the guide');
        const foot = el('div', 'menu row gfoot');
        const back = el('button', '', 'Back'); back.type = 'button'; back.dataset.act = 'back';
        this.prev = el('button', '', 'Previous'); this.prev.type = 'button'; this.prev.dataset.guide = 'prev';
        this.next = el('button', 'primary', 'Next'); this.next.type = 'button'; this.next.dataset.guide = 'next';
        foot.appendChild(back); foot.appendChild(this.prev); foot.appendChild(this.next);
        box.appendChild(headRow); box.appendChild(page); box.appendChild(this.dots); box.appendChild(foot);
        root.appendChild(box);
        root.addEventListener('click', (e) => {
            const btn = e.target.closest && e.target.closest('button');
            if (!btn || btn.disabled) return;
            if (btn.dataset.guide === 'prev') this.go(this.at - 1, true);
            else if (btn.dataset.guide === 'next') this.go(this.at + 1, true);
            else if (btn.dataset.page !== undefined) this.go(Number(btn.dataset.page), true);
            else if (btn.dataset.act && this.ui.handlers[btn.dataset.act]) this.ui.handlers[btn.dataset.act](btn);      // Back; the full list of controls
        });
        document.getElementById('app').appendChild(root);
    }

    open() {
        if (!this.el) this.build();
        this.pages = this.makePages();
        this.at = Math.max(0, Math.min(this.pages.length - 1, this.at));
        this.dots.textContent = '';
        this.pages.forEach((p, i) => {
            const d = el('button', '', String(i + 1)); d.type = 'button'; d.dataset.page = String(i);
            d.setAttribute('role', 'tab'); d.setAttribute('aria-label', `Page ${i + 1}: ${p.title}`);
            this.dots.appendChild(d);
        });
        this.ui.push('guide');
        this.show();
        try { (this.next.disabled ? this.prev : this.next).focus({ preventScroll: true }); } catch (e) { /* not essential */ }
    }

    // Turn to page i (kept inside the pages). quiet: no tick (a click has its own).
    go(i, quiet) {
        const n = Math.max(0, Math.min(this.pages.length - 1, i));
        if (n === this.at) return;
        this.at = n;
        this.show();
        if (!quiet) this.ui.sound('move');
    }

    show() {
        const p = this.pages[this.at], n = this.pages.length;
        this.title.textContent = p.title;
        this.count.textContent = `Page ${this.at + 1} of ${n}`;
        this.art.textContent = ''; this.body.textContent = '';
        try { this.art.appendChild(p.art()); } catch (e) { console.warn('guide picture:', e && e.message); }
        for (const node of p.body()) this.body.appendChild(node);
        Array.from(this.dots.children).forEach((d, i) => { d.classList.toggle('on', i === this.at); d.setAttribute('aria-selected', String(i === this.at)); });
        const had = document.activeElement;
        this.prev.disabled = this.at === 0; this.next.disabled = this.at === n - 1;
        // (a button that has just gone grey cannot keep the focus)
        if (had === this.prev && this.prev.disabled) this.next.focus(); else if (had === this.next && this.next.disabled) this.prev.focus();
        this.page.classList.toggle('wide', !!p.wide);
        this.page.scrollTop = 0;
    }

    // ------------------------------------------------------------------ the pages
    // The key a player presses now for what the game calls `code` ('KeyT' -> 'T', or where it was moved to).
    key(code) { const inp = this.game.input; return keyName(inp && inp.keyOf ? inp.keyOf(code) : code); }
    // The controller's button for the game's button `btn`, as an icon in the family of the pad in hand.
    pad(btn, fixed) {
        const inp = this.game.input, e = el('span');
        e.innerHTML = glyph(fixed || !inp || !inp.padButtonOf ? btn : inp.padButtonOf(btn), (inp && inp.layout) || 'xbox');
        return e;
    }

    // True where this edition never lets the phone out (the phone asks the roster, game/phone.js refusal(), and a
    // roster that refuses every switch for the edition's sake refuses the phone with it): no page about it then.
    phoneOff() {
        const g = this.game, R = g.roster;
        if (!MINI || !R || !R.chars || !g.phone) return !g.phone;
        const other = R.chars.find((c) => c.i !== g.who);
        try { return !!other && R.refusal(other.i, true) === 'One character in the Mini edition'; } catch (e) { return false; }
    }

    makePages() {
        const g = this.game, pages = [];
        const cities = g.cities, flights = !!(cities && cities.on);
        const cityRows = (cities ? cities.list : []).map((c) => ({ id: c.id, name: c.name, here: cities.here && c.id === cities.here.id, ok: !!(c.native || (c.ready && cityCarried(c.id))) }));
        const hereName = cities && cities.here ? cities.here.name : 'Miami';
        const R = g.roster, chars = R && R.chars ? R.chars : [];
        const who = chars[g.who] || chars[0];

        // 1: the cities
        if (flights) {
            const ok = cityRows.filter((c) => c.ok), coming = cityRows.filter((c) => !c.ok);
            pages.push({
                id: 'cities', title: 'The cities, and flying between them',
                art: () => cityArt({ cities: cityRows, flights: true }),
                body: () => [
                    para(`The game has ${ok.length} cities: ${list(ok.map((c) => c.name))}. Each one is a whole map of its own. Right now you are in `, b(hereName), '.',
                        coming.length ? ` (${list(coming.map((c) => c.name))} ${coming.length > 1 ? 'are' : 'is'} not in this copy of the game.)` : ''),
                    para(b('Before you play: '), 'on the title screen press the button that says "City", just under "Load game", and pick a city from the list. The game loads again in that city.'),
                    para(b('While you play: '), 'take out the phone (', kbd(this.key('KeyT')), '), open the app called "Flights" and pick a city. You can do this anywhere. The yellow dots on the map are airports and heliports.'),
                    para('Your game is saved before you leave. Every city keeps its own saved games, so what you earn and own in one city stays in that city, and it is waiting for you when you fly back.'),
                ],
            });
        } else {
            pages.push({
                id: 'cities', title: MINI ? 'Your city: a small island' : 'Your city',
                art: () => (MINI ? islandArt({ name: hereName }) : cityArt({ cities: [{ id: cities && cities.here ? cities.here.id : 'miami', name: hereName, here: true, ok: true }], flights: false })),
                body: () => (MINI ? [
                    para('The Mini edition is made for small laptops. It has one small island: the middle of downtown ', b('Miami'), ' and its waterfront, with the sea all round.'),
                    para('There are no other cities and no flights in this edition. Everything there is to do is on the island.'),
                ] : [
                    para('This edition has one city: ', b(hereName), '. There are no flights to other cities in it.'),
                ]),
            });
        }

        // 2: the characters
        const castRows = chars.map((c, i) => ({ name: c.def.short || c.name, look: R.lookOf ? R.lookOf(c) : c.def.look, me: i === g.who }));
        if (MINI || chars.length < 2) {
            pages.push({
                id: 'characters', title: 'Your character',
                art: () => castArt({ chars: who ? [{ name: who.name, look: R.lookOf ? R.lookOf(who) : who.def.look, me: true }] : [], single: true }),
                body: () => [
                    para('You play one person', who ? ': ' : '', who ? b(who.name) : '', '. The money, the car and the guns you collect are theirs.'),
                    para('This edition has no switching between characters.'),
                ],
            });
        } else {
            pages.push({
                id: 'characters', title: 'Your four characters',
                art: () => castArt({ chars: castRows, key: this.key('KeyZ') }),
                body: () => [
                    para(`You can play as four people: ${list(chars.map((c) => c.name))}. Each has their own money, home, car, guns and skills. Right now you are `, b(who.name), '.'),
                    para(b('To switch: '), 'hold ', kbd(this.key('KeyZ')), ' (on a controller hold ', this.pad(BTN.BACK), '). A wheel with the four of them opens and the world slows down. Point at one with the mouse or the right stick, or press ', kbd('1'), ' to ', kbd('4'), ', then let go.'),
                    para('The camera flies across the city to that person. The other three get on with their day while you are away.'),
                    para('At some moments you cannot switch: in a police chase with three stars or more, in the air, in a race, or in some missions. The game tells you why.'),
                ],
            });
        }

        // 3: the phone
        const apps = g.phone && g.phone.apps ? g.phone.apps : [];
        if (apps.length && !this.phoneOff()) {
            const has = (id) => apps.find((a) => a.id === id);
            const FIRST = ['flights', 'map', 'contacts', 'messages', 'jobs', 'bank', 'camera', 'weather', 'stats'];
            const order = FIRST.map(has).filter(Boolean).concat(apps.filter((a) => !FIRST.includes(a.id)));
            const what = [['map', 'finds the nearest place of each kind and shows you the way there'], ['contacts', 'rings people and services, such as a taxi'], ['messages', 'is where job offers and tips arrive'],
                ['jobs', 'lists races and other things to do near you'], ['bank', 'shows your money'], ['stats', 'has a "Save now" button'], ['flights', 'takes you to another city']].filter(([id]) => has(id));
            const uses = [];
            what.forEach(([id, text], i) => { uses.push(b(has(id).name), ` ${text}${i < what.length - 1 ? '. ' : '.'}`); });
            pages.push({
                id: 'phone', title: 'The phone',
                art: () => phoneArt({ apps: order.map((a) => ({ name: a.name, color: (APP_META[a.id] && APP_META[a.id][3]) || '#4a5060' })), key: this.key('KeyT') }),
                body: () => [
                    para('Press ', kbd(this.key('KeyT')), ' to take out the phone, on foot or in a car. Press ', kbd(this.key('KeyT')), ' or ', kbd('Esc'), ' to put it away. On a controller hold ', this.pad(BTN.UP), '. The world runs at half speed while the phone is out.'),
                    para('Move over the apps with the arrow keys, open one with ', kbd('Enter'), ', go back with ', kbd('Backspace'), '. Clicking with the mouse works too. On a controller: the d-pad or the left stick moves, ', this.pad(BTN.A, true), ' chooses, ', this.pad(BTN.B, true), ' goes back.'),
                    para(`The phone has ${apps.length} apps. The ones you will use most: `, ...uses),
                    para('At a few moments the phone will not come out, for example when you are down. The game says why.'),
                ],
            });
        }

        // 4: saving
        const every = g.settings ? g.settings.autosave : 1;
        const auto = every === 0
            ? [b('The game can save by itself, '), 'but that is switched off in your settings at the moment: "Autosave" in Settings, Game turns it back on. Until then use "Save game" in the pause menu. "Continue" on the title screen carries on from your newest save.']
            : [b('The game saves by itself '), `${every === 1 ? 'every minute' : `every ${every} minutes`} while you play, and also after a race, after you buy something and when you close the game. "Autosave" in Settings, Game changes how often. "Continue" on the title screen carries on from your newest save.`];
        pages.push({
            id: 'saving', title: 'Saving your game',
            art: () => savesArt(),
            body: () => [
                para(...auto),
                para(b('To keep a copy of your own: '), 'pause, open "Save slots" and press "Save here" on Slot 1, 2 or 3. The game never writes over those by itself. "Load" on a slot brings that game back. "Save game" in the pause menu saves into the Autosave slot at once.'),
                para(b('To keep a save safe, or move it to another computer: '), 'press "Export" on a slot. It becomes a file in your downloads folder. "Import from a file" on the same screen puts such a file into the first empty slot.'),
                para('Starting a new game with "Play" does not throw the old one away: it is copied into a free save slot first, if there is one.'),
            ],
        });

        // 5: the picture settings
        if (MINI) {
            pages.push({
                id: 'settings', title: 'Picture settings',
                art: () => settingsArt({ mini: true }),
                body: () => [
                    para('The Mini edition is made for small laptops, so it sets the picture to its lightest level by itself every time it starts. There is nothing you need to choose.'),
                    para('"Settings" on the title screen and in the pause menu still has the sound, the controls and other choices.'),
                ],
            });
        } else {
            pages.push({
                id: 'settings', title: 'The picture settings that matter',
                art: () => settingsArt({ mini: false }),
                body: () => [
                    para('Open "Settings" from the title screen or the pause menu. Its first tab, Picture, has four buttons that each set everything in one press. You can try one and go back to another at any time.'),
                    para(b('Recommended: '), 'sets the picture to what the game measured as right for this computer. Pick it if you are not sure, or to undo your own changes.'),
                    para(b('Max quality, locked 30: '), 'the best picture the game has, with everything switched on, at a steady 30 pictures a second. The game then never takes detail away by itself; in a busy scene only the sharpness drops a little for a moment. Pick it on a strong computer with a graphics card. Part of it needs the game to be restarted.'),
                    para(b('Potato: '), 'the lightest settings: the lowest picture quality, fewer cars and people, cars that do not bend in a crash. Pick it if the game stutters on an old or weak laptop. ', b('Smoothness first: '), 'a steady 30 pictures a second, with the picture size changing by itself to hold it. Pick it if the game looks fine but feels jerky.'),
                ],
            });
        }

        // 6: the keys
        pages.push({
            id: 'keys', title: 'The keys', wide: true,
            art: () => keysArt({ lit: this.litKeys(), layout: (g.input && g.input.layout) || 'xbox' }),
            body: () => {
                const t = el('table', 'gkeys');
                const hr = el('tr'); hr.appendChild(el('th', '', 'To do this')); hr.appendChild(el('th', '', 'Keyboard and mouse')); hr.appendChild(el('th', '', 'Controller')); t.appendChild(hr);
                for (const [what, keys, pad] of this.keyRows()) {
                    const tr = el('tr'); tr.dataset.key = what;
                    tr.appendChild(el('td', '', what));
                    const k = el('td'), p = el('td');
                    for (const x of keys) k.appendChild(typeof x === 'string' ? document.createTextNode(x) : x);
                    for (const x of pad) p.appendChild(typeof x === 'string' ? document.createTextNode(x) : x);
                    tr.appendChild(k); tr.appendChild(p); t.appendChild(tr);
                }
                const full = el('button', 'btn', 'Open the full list of controls'); full.type = 'button'; full.dataset.act = 'controls'; full.id = 'guide-controls';
                return [
                    para('The keys you need most, as they are set right now. A controller works too: plug it in and press a button. Keys and buttons can be moved in Settings, Controller; this page follows.'),
                    t,
                    full,
                ];
            },
        });
        // 7 (round 29): the credits of the car models made from other people's work (CC BY 4.0 asks for them)
        const cars = carCredits();
        if (cars.length) {
            pages.push({
                id: 'credits', title: 'Credits: car models', wide: true,
                art: () => {
                    const box = el('div', 'gcredart');
                    box.appendChild(el('div', 'gcredbig', 'CC BY 4.0'));
                    box.appendChild(el('div', 'gcredsmall', `${cars.length} car model${cars.length > 1 ? 's' : ''} from Sketchfab, made smaller for the game`));
                    return box;
                },
                body: () => {
                    const t = el('table', 'gkeys');
                    const hr = el('tr'); for (const h of ['In the game', 'Model', 'By', 'Licence']) hr.appendChild(el('th', '', h)); t.appendChild(hr);
                    for (const c of cars) {
                        const P = PROFILES[c.id], tr = el('tr');
                        tr.appendChild(el('td', '', P ? `${P.make} ${P.model}` : c.bike || c.id));
                        const m = el('td'); m.appendChild(el('div', '', c.title)); if (c.url) m.appendChild(el('div', 'gurl', c.url)); tr.appendChild(m);
                        tr.appendChild(el('td', '', c.author));
                        tr.appendChild(el('td', '', c.licence || 'CC BY 4.0'));
                        t.appendChild(tr);
                    }
                    return [
                        para('These cars are drawn from models that their makers share under the Creative Commons Attribution licence (CC BY 4.0, creativecommons.org/licenses/by/4.0). They were made lighter for the game: fewer triangles, the materials merged, the colours of their pictures baked into the model, the wheels separated, a simpler copy added for far away. The makers do not endorse this game.'),
                        t,
                    ];
                },
            });
        }
        return pages;
    }

    // The rows of the keys page: [what, keyboard pieces, controller pieces]. Read from the bindings now.
    keyRows() {
        const K = (code) => kbd(this.key(code)), P = (btn, fixed) => this.pad(btn, fixed);
        const rows = [
            ['Walk, or drive', [K('KeyW'), ' ', K('KeyA'), ' ', K('KeyS'), ' ', K('KeyD')], ['Left stick; driving: ', P(BTN.RT, true), ' go, ', P(BTN.LT, true), ' brake']],
            ['Look round', ['Move the mouse'], ['Right stick']],
            ['Run', [K('ShiftLeft')], [P(BTN.LS)]],
            ['Jump; handbrake', [K('Space')], [P(BTN.A)]],
            ['Get in or out of a car', [K('KeyF')], [P(BTN.Y)]],
            ['Use, talk, buy', [K('KeyE')], [P(BTN.X)]],
            ['Aim, then fire', ['Right, then left mouse button'], [P(BTN.LT, true), ' ', P(BTN.RT, true)]],
            ['Choose a weapon', ['Hold ', K('Tab')], ['Hold ', P(BTN.LB)]],
        ];
        if (!this.phoneOff()) rows.push(['Phone', [K('KeyT')], ['Hold ', P(BTN.UP)]]);
        if (!MINI) {
            rows.push(['Map', [K('KeyM')], [P(BTN.BACK)]]);
            rows.push(['Switch character', ['Hold ', K('KeyZ')], ['Hold ', P(BTN.BACK)]]);
        }
        rows.push(['Pause menu', [kbd('Esc')], [P(BTN.START)]]);
        return rows;
    }
    // The keys coloured on the picture of the keyboard: the key pressed now -> its group.
    litKeys() {
        const inp = this.game.input, of = (c) => (inp && inp.keyOf ? inp.keyOf(c) : c), lit = {};
        for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) lit[of(c)] = 'move';
        for (const c of ['ShiftLeft', 'Space', 'KeyF', 'KeyE', 'Tab']) lit[of(c)] = 'act';
        for (const c of MINI ? (this.phoneOff() ? [] : ['KeyT']) : ['KeyT', 'KeyM', 'KeyZ']) lit[of(c)] = 'menu';
        lit.Escape = 'menu';
        return lit;
    }
}
