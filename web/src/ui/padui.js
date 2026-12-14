// The controller's and the keys' side of the interface (round 12, made whole in round 22):
//   - prompts that follow the device in use: "E: open" shows the key cap E with the keyboard and
//     the pad's X (Xbox) or Square (PlayStation) once the pad is touched, and back again when a
//     key is pressed or the mouse moves. A key or button that was moved shows where it is now.
//     Every text the game shows through ui.hint, ui.message, ui.toast, ui.mission and
//     ui.objective is read for the keys it names ("E: open", "press E", "(F)", "F to get out",
//     "left mouse"); other screens write their line with keyLine() below.
//   - Settings, Controller: the pad's family, vibration, aim assist, look speed, dead zone,
//     the look turned round on either axis, the sticks swapped
//   - Settings, Keys and buttons: every action in four groups with its key and its pad button;
//     each can be moved by pressing the new one (a swap, so nothing is ever left without one),
//     and put back, for the keys, for the pad, or both
//   - the pause menu's "More actions": what has a key but no button of its own on the pad
//   - the Controls screen: every action with the key and the button it is on now
//   - the pad in photo mode, vibration on crashes, shots, hits taken and explosions
//   - light aim assist with a pad: while aiming (LT) the view slows near a person and is
//     drawn a little towards them
//
//   installPadUi(game)                once, after the interface and the weapons exist
//   glyph(button, layout)             the HTML of a pad button's icon
//   keysHTML(game, text, ctx)         a text's HTML with its keys as key caps or pad buttons (null: it names none)
//   keyLine(game, keys, pad)          the HTML of a line written for each device: {KeyE} is the key that
//                                     does what E did, {b2} the pad button that does what X did, {b1h} with "hold"
//   padUi.assistLast                  what aim assist did last frame (the test reads it)

import { BTN, PAD_LABELS, KEY_ACTIONS, ACTIONS, GROUPS, MENU_ACTIONS, KEYS_FIXED } from '../core/input.js';

// ---------------------------------------------------------------- icons
const CSS = `
.padg{display:inline-flex;align-items:center;justify-content:center;min-width:1.45em;height:1.45em;padding:0 .25em;box-sizing:border-box;border-radius:999px;font:800 .78em/1 system-ui,Segoe UI,Arial,sans-serif;color:#fff;background:#2a2d36;border:1px solid rgba(255,255,255,.35);vertical-align:-.28em;letter-spacing:0;text-transform:none;box-shadow:0 1px 0 rgba(0,0,0,.4);white-space:nowrap}
.padg.face{width:1.45em;padding:0}
.padg.x-a{background:#2f9e44}.padg.x-b{background:#d63c3c}.padg.x-x{background:#2f6fd6}.padg.x-y{background:#d6a82f;color:#1a1a1a}
.padg.ps{background:#1d1f26}.padg.p-cross{color:#8fb4ff}.padg.p-circle{color:#ff7a8a}.padg.p-square{color:#ff9fd6}.padg.p-triangle{color:#5fe0c0}
.padg.bump{border-radius:.35em .35em .2em .2em;min-width:2em}.padg.trig{border-radius:.6em .6em .2em .2em;min-width:2em}
.padg.stick{border-radius:999px;background:#3a3e4a;min-width:1.9em}.padg.dpad{border-radius:.25em;background:#3a3e4a}.padg.sys{border-radius:.3em;background:#3a3e4a;font-size:.7em;min-width:2.6em}
.padhold{font-size:.8em;opacity:.8;margin-left:.2em}
.kp{white-space:nowrap}
#padctl{margin-top:1em}#padctl table{width:100%}#padctl td{vertical-align:middle}#padctl td:first-child{white-space:normal;width:auto}#padctl td:nth-child(2),#padctl td:nth-child(3){white-space:nowrap}
.form label.bindhead{margin-top:.7rem;font-weight:800;font-size:1rem;color:var(--aqua,#6fe)}
.bindpair.bindhead{margin-top:.7rem;color:var(--aqua,#6fe)}.bindpair.bindhead small{font-weight:700;text-align:center}
.bindpair{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;align-items:center}
.bindbtn{min-width:0;width:100%;min-height:2.1em}.bindbtn.wait{outline:2px solid #ffd34d;animation:padblink .8s infinite}
.bindbtn.changed{outline:2px solid #5fe0c0}
.bindfix{font-size:.82rem;opacity:.75;text-align:center}
#bindstatus{grid-column:1 / span 2;min-height:2.6em;padding:.45rem .7rem;border-radius:.5rem;background:#23215c;border:1px solid rgba(255,255,255,.14);font-size:.9rem;position:sticky;top:0;z-index:2}
#bindstatus.on{background:#4a4320;border-color:#ffd34d}
.bindresets{grid-column:1 / span 2;display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}
#padactlist button{display:flex;justify-content:space-between;gap:1.5rem;align-items:center}
#padactlist button small{opacity:.8}
@keyframes padblink{50%{opacity:.55}}
`;
const PS_SHAPES = ['✕', '◯', '▢', '△'];
export function glyph(b, layout = 'xbox') {
    const L = PAD_LABELS[layout] || PAD_LABELS.xbox;
    if (b <= 3) {
        if (layout === 'ps') return `<span class="padg face ps p-${['cross', 'circle', 'square', 'triangle'][b]}" title="${L[b]}">${PS_SHAPES[b]}</span>`;
        return `<span class="padg face x-${'abxy'[b]}" title="${L[b]}">${'ABXY'[b]}</span>`;
    }
    if (b === BTN.LB || b === BTN.RB) return `<span class="padg bump" title="${L[b]}">${L[b]}</span>`;
    if (b === BTN.LT || b === BTN.RT) return `<span class="padg trig" title="${L[b]}">${L[b]}</span>`;
    if (b === BTN.LS || b === BTN.RS) return `<span class="padg stick" title="${L[b]} (press the stick)">${L[b]}</span>`;
    if (b >= 12 && b <= 15) return `<span class="padg dpad" title="${L[b]}">${['▲', '▼', '◀', '▶'][b - 12]}</span>`;
    return `<span class="padg sys" title="${L[b]}">${L[b]}</span>`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// the label of a physical key code ('KeyE' -> 'E', 'ShiftLeft' -> 'Shift')
export function keyName(code) {
    if (!code) return '';
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit\d$/.test(code)) return code.slice(5);
    if (/^Numpad\d$/.test(code)) return 'Num ' + code.slice(6);
    return ({ Space: 'Space', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Comma: ',', Period: '.', Backspace: 'Backspace', Slash: '/', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', CapsLock: 'Caps Lock', NumpadEnter: 'Num Enter', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', Delete: 'Del', Insert: 'Ins', PageUp: 'Page Up', PageDown: 'Page Down' })[code] || code;
}

// the name of the pad button that does what the game's button `b` did ('X', 'Square', 'RB' ...), for texts drawn on a canvas
export function padName(input, b) { const L = PAD_LABELS[input.layout] || PAD_LABELS.xbox; return L[input.padButtonOf ? input.padButtonOf(b) : b] || ''; }

// ---------------------------------------------------------------- prompts
// A key as the game's texts write it -> the game's own key code, and what the pad has for it:
// a button (the game's own; where it is now is looked up when drawn), 'h' after it for a long
// press, or a word: ls (the left stick), both (both sticks pressed), menu (the pause menu's More actions).
const CODE_OF = { SPACE: 'Space', ENTER: 'Enter', ESC: 'Escape', TAB: 'Tab', SHIFT: 'ShiftLeft', CTRL: 'ControlLeft', BACKSPACE: 'Backspace', F1: 'F1', F2: 'F2', F3: 'F3', UP: 'ArrowUp', DOWN: 'ArrowDown', LEFT: 'ArrowLeft', RIGHT: 'ArrowRight' };
const PAD_OF = {
    KeyE: '2', KeyF: '3', KeyG: '5', KeyX: '1h', KeyT: '12h', KeyR: '13', KeyH: '11', KeyM: '8', KeyC: '1', Space: '0', KeyN: '14h', KeyB: '10', KeyL: '12', KeyV: '12', KeyZ: '8h',
    Tab: '4h', KeyQ: '4h', Escape: '9', KeyP: '9', Enter: '0', KeyI: '13h', ShiftLeft: '10', ControlLeft: '1h', Comma: '14', Period: '15',
    KeyU: 'both', KeyK: 'menu', KeyJ: 'menu', KeyO: 'menu', F1: 'menu', F2: 'menu', F3: 'menu', BracketLeft: 'menu', BracketRight: 'menu', KeyW: 'ls', KeyA: 'ls', KeyS: 'ls', KeyD: 'ls',
};
// (in a menu, on the phone, in a venue's game: Enter and Backspace are A and B, the arrows the d-pad, X is B held)
const PAD_MENU = { ...PAD_OF, Enter: '0', Backspace: '1', Escape: '1', ArrowUp: '12', ArrowDown: '13', ArrowLeft: '14', ArrowRight: '15', KeyT: '12h' };
const codeOf = (label) => { const u = String(label).toUpperCase(); return CODE_OF[u] || (/^[A-Z]$/.test(u) ? 'Key' + u : null); };
// One key of a prompt: a span the page fills in for the device in use (fill below), and fills
// again when the device changes or a key or button is moved.
//   o.pad   what the pad has (as PAD_OF), '' for nothing;  o.text  shown with the keyboard instead of a key cap
//   o.nh    no "hold" after the button (the text says it);  o.only 'k' or 'p': drawn for that device whatever is in use
function kp(game, code, o = {}) {
    const pad = o.pad !== undefined ? o.pad : (PAD_OF[code] || '');
    const at = `class="kp"${code ? ` data-code="${code}"` : ''}${pad ? ` data-btn="${pad}"` : ''}${o.text ? ` data-t="${esc(o.text)}"` : ''}${o.nh ? ' data-nh="1"' : ''}${o.only ? ` data-only="${o.only}"` : ''}`;
    return `<span ${at}>${kpInner(game.input, code, pad, o.text || '', !!o.nh, o.only || '')}</span>`;
}
function padHTML(inp, pad, nh) {
    const lay = inp.layout;
    if (pad === 'ls') return '<span class="padg sys" title="Left stick">Left stick</span>';
    if (pad === 'rs') return '<span class="padg sys" title="Right stick">Right stick</span>';
    if (pad === 'both') return glyph(inp.padButtonOf(BTN.LS), lay) + '+' + glyph(inp.padButtonOf(BTN.RS), lay);
    if (pad === 'menu') return glyph(inp.padButtonOf(BTN.START), lay) + '<span class="padhold">More actions</span>';
    if (pad === 'lt') return glyph(BTN.LT, lay);
    if (pad === 'rt') return glyph(BTN.RT, lay);
    const n = parseInt(pad, 10);
    if (!(n >= 0)) return '';
    return glyph(inp.padButtonOf(n), lay) + (/h$/.test(pad) && !nh ? '<span class="padhold">hold</span>' : '');
}
function kpInner(inp, code, pad, text, nh, only) {
    const usePad = only === 'p' || (only !== 'k' && inp.lastDevice === 'gamepad');
    if (usePad && pad) { const h = padHTML(inp, pad, nh); if (h) return h; }
    if (text) return esc(text);
    return code ? `<kbd>${esc(keyName(inp.keyOf(code)))}</kbd>` : '';
}
function fillAll(inp, root) {
    const list = (root || document).querySelectorAll('.kp, .kpl');
    for (const el of list) {
        if (el.classList.contains('kpl')) { const d = el.dataset, h = lineInner({ input: inp }, d.k || '', d.p || ''); if (el.innerHTML !== h) el.innerHTML = h; continue; }
        const d = el.dataset, h = kpInner(inp, d.code || '', d.btn || '', d.t || '', d.nh === '1', d.only || '');
        if (el.innerHTML !== h) el.innerHTML = h;
    }
}
// The keys a text names. In prose (ctx ''): "E: open" at the start, after a full stop, a comma, a
// bracket, a dot or a run of spaces; "press E", "hold Z", "tap E", "then E"; "F to get out", "Esc for
// the map", "Tab picks a weapon"; "(F)"; "left mouse", "right mouse"; "W A S D". A and I alone are words: they count as keys
// only before a colon. ctx 'menu' (the phone, a venue's game): Enter, Backspace and the arrows are the
// pad's A, B and d-pad.
const K1 = '(?:Space|Enter|Esc|Tab|Shift|Ctrl|Backspace|F[123]|[A-Z])', K2 = '(?:Space|Enter|Esc|Tab|Shift|Ctrl|Backspace|F[123]|[B-HJ-Z])';
const LEAD = '(^|[.!?:;,] |\\(|· | / |\\s{2,}|&middot; |\\bor )';
const RX = new RegExp(
    `${LEAD}(${K1})(?=: | or ${K1}\\b| \\(hold\\)|, ${K1}(?:: |, | or ))`
    + `|\\b([Pp]ress(?:ing)?|[Hh]old(?:ing)?|[Tt]ap|then|or) (${K2})(?![A-Za-z'’+-])`
    + `|${LEAD}(${K2}) (?=(?:to|for) [a-z]|(?:picks|changes|shows|opens|closes|starts|stops|sets|clears|throws|takes|puts|switches|aims|fires|pauses|gives|ends|leaves)\\b)`
    + `|\\((${K2})\\)`
    + '|([Rr]ight mouse(?: button)?|[Ll]eft mouse(?: button)?)'
    + '|\\b(W A S D|WASD)\\b', 'g');
const cache = new Map();
export function keysHTML(game, text, ctx = '') {
    if (!text || typeof text !== 'string') return null;
    const inp = game.input, ck = `${ctx}|${inp.lastDevice}|${inp.layout}|${inp.bindKey_ || ''}|${text}`;
    if (cache.has(ck)) return cache.get(ck);
    const html = ctx === 'html';
    const E = html ? (x) => x : esc;
    const padMap = ctx === 'menu' ? PAD_MENU : PAD_OF;
    // (N is the grenade, and the minimap's zoom: on the pad those are two buttons)
    const zoomN = /minimap|zoom/i.test(text);
    const one = (label, o = {}) => { const code = codeOf(label); return code ? kp(game, code, { pad: code === 'KeyN' && zoomN ? '15h' : padMap[code] || '', ...o }) : E(label); };
    let out = '', last = 0, any = false, m;
    RX.lastIndex = 0;
    while ((m = RX.exec(text))) {
        let rep = null;
        if (m[2]) rep = E(m[1]) + one(m[2], { nh: /^ \(hold\)/.test(text.slice(m.index + m[0].length)) });
        else if (m[4]) { if (m[3] === 'or' && !any) continue; rep = E(m[3]) + ' ' + one(m[4], { nh: /^hold/i.test(m[3]) }); }
        else if (m[6]) rep = E(m[5]) + one(m[6]) + ' ';
        else if (m[7]) rep = '(' + one(m[7]) + ')';
        else if (m[8]) rep = kp(game, '', { pad: /^r/i.test(m[8]) ? 'lt' : 'rt', text: m[8] });
        else if (m[9]) rep = kp(game, '', { pad: 'ls', text: m[9] });
        if (rep === null) continue;
        out += E(text.slice(last, m.index)) + rep;
        last = m.index + m[0].length; any = true;
    }
    const res = any ? out + E(text.slice(last)) : null;
    if (cache.size > 400) cache.clear();
    cache.set(ck, res);
    return res;
}
// (HTML: only the text between the tags is read)
export function keysInHTML(game, html) {
    if (!html || typeof html !== 'string' || html.indexOf('class="kp"') >= 0) return html;
    let any = false;
    const out = html.split(/(<[^>]*>)/).map((part) => { if (!part || part[0] === '<') return part; const h = keysHTML(game, part, 'html'); if (h === null) return part; any = true; return h; }).join('');
    return any ? out : html;
}
// (a part of the page already drawn: its texts are read where they stand)
export function keysInDOM(game, root) {
    if (!root || typeof document === 'undefined') return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    while (w.nextNode()) { const n = w.currentNode, p = n.parentNode; if (n.nodeValue.length > 3 && p && !(p.closest && p.closest('.kp, .kpl, textarea, input, select, script, style'))) list.push(n); }
    for (const n of list) {
        const h = keysHTML(game, n.nodeValue);
        if (h === null) continue;
        const sp = document.createElement('span'); sp.innerHTML = h;
        n.replaceWith(...sp.childNodes);
    }
}
// A prompt line of the old kind: every "KEY: what" (and "KEY or ..."), also after " · ", gets its icon.
export function promptHTML(game, text) { return keysHTML(game, text); }
export function keyGlyph(game, label) { const code = codeOf(label); return code ? kp(game, code) : `<kbd>${esc(label)}</kbd>`; }
// A line written for each device. In `keys`: {KeyE} is the key that does what E did (after a rebind the
// new one). In `pad`: {b2} is the button that does what X did, {b1h} with "hold" after it, {ls} and {rs}
// the sticks, {lt} and {rt} the triggers, {p0} the pad's own button 0 whatever was moved (the menus, the map
// and the phone always take A and B themselves). The line changes by itself with the device in use.
function lineInner(game, keys, pad) {
    const inp = game.input, usePad = inp.lastDevice === 'gamepad' && pad;
    const tpl = usePad ? pad : keys;
    return esc(tpl).replace(/\{([A-Za-z0-9]+)\}/g, (all, t) => {
        if (/^b\d+h?$/.test(t)) return padHTML(inp, t.slice(1), false);
        if (/^p\d+$/.test(t)) return glyph(Number(t.slice(1)), inp.layout);      // (the button itself, wherever the actions are: the menus and the phone read it so)
        if (t === 'ls' || t === 'rs' || t === 'lt' || t === 'rt' || t === 'both') return padHTML(inp, t, false);
        return `<kbd>${esc(keyName(inp.keyOf(t)))}</kbd>`;
    });
}
export function keyLine(game, keys, pad = '') {
    return `<span class="kpl" data-k="${esc(keys)}" data-p="${esc(pad)}">${lineInner(game, keys, pad)}</span>`;
}

// ---------------------------------------------------------------- the installer
export function installPadUi(game) {
    const ui = game.ui, input = game.input, s = game.settings;
    if (!ui || !input || game.padUi) return game.padUi;
    if (typeof document !== 'undefined' && !document.getElementById('padui-css')) { const st = document.createElement('style'); st.id = 'padui-css'; st.textContent = CSS; document.head.appendChild(st); }
    // defaults of the new settings (kept with the others, see core/settings.js saveSettings)
    if (s) {
        s.padLayout ??= 'auto'; s.rumble ??= true; s.rumbleStrength ??= 1; s.aimAssist ??= 'light'; s.padLook ??= 1; s.deadzone ??= 0.15; s.padInvert ??= false;
        s.padInvertX ??= false; s.padSwap ??= false;
        s.padBinds ??= {}; s.keyBinds ??= {};
    }
    input.settings = s;
    input.ctx = () => game.mode;
    input.playing = () => game.state === 'playing' && game.lastState === 'playing';
    input.phoneOpen = () => !!(game.phone && game.phone.isOpen);
    input.applyBinds(s);
    const P = game.padUi = { assistLast: null, rumbles: 0, refresh: null, keysHTML: (t, c) => keysHTML(game, t, c), keyLine: (k, p) => keyLine(game, k, p) };

    // -- prompts: the texts the game shows are read for the keys they name
    // (round 30: the prompt is asked for here and written by the interface once a frame, ui.commitPrompts: the keys it
    // names are read only when its text changes)
    ui.hint = function (text) {
        text = text || '';
        if (this.hintFilter) text = this.hintFilter(text) || '';       // (round 28: the phone's cab prompt, game/phone.js hook)
        if (this.hintKey !== text) { this.hintKey = text; this.hintKeyHTML = text ? keysHTML(game, text) : null; }
        this.hintText = this.hintReq = text;
        this.hintReqHTML = this.hintKeyHTML;
    };
    const baseMessage = ui.message.bind(ui);
    ui.message = function (text, secs) {
        const r = baseMessage(text, secs);
        const h = keysHTML(game, text);
        if (h !== null && this.e && this.e.msg) this.e.msg.innerHTML = h;
        return r;
    };
    const baseToast = ui.toast.bind(ui);
    ui.toast = function (text, opts) {
        const t = baseToast(text, opts);
        const h = keysHTML(game, text), sp = h !== null && t && t.el ? t.el.querySelector('span') : null;
        if (sp) sp.innerHTML = h.replace(/\*([^*]+)\*/g, '<b>$1</b>');
        return t;
    };
    const baseMission = ui.mission.bind(ui);
    let mIn = null, mOut = null;
    ui.mission = function (html) {
        if (!html) return baseMission(html);
        if (html !== mIn) { mIn = html; mOut = keysInHTML(game, html); }
        return baseMission(mOut);
    };
    // (a screen that opens, a shop, the record, a board: what it has written by then is read once, where it stands)
    const baseShow = ui.show.bind(ui);
    ui.show = function (id) {
        const r = baseShow(id);
        if (id && !['loading', 'settings', 'controls', 'padactions'].includes(id)) setTimeout(() => { const el = document.getElementById(id); if (el && !el.classList.contains('hidden')) { try { keysInDOM(game, el); } catch (e) { /* the prompts are not the game */ } } }, 0);
        return r;
    };
    // (the tips of the loading screen are set by the interface itself: read them as they change)
    const tip = document.getElementById('loadtip');
    if (tip && typeof MutationObserver !== 'undefined') {
        const fix = () => { if (tip.querySelector('.kp')) return; const h = keysHTML(game, tip.textContent); if (h !== null) tip.innerHTML = h; };
        new MutationObserver(fix).observe(tip, { childList: true });
        fix();
    }
    const refresh = P.refresh = () => {
        fillAll(input);
        buildControlsList();
        for (const f of rowShow) f();
        document.body.classList.toggle('pad-active', input.lastDevice === 'gamepad');
        document.body.dataset.padLayout = input.layout;
    };
    const rowShow = [];
    input.onDevice = () => refresh();
    let lastLayout = input.layout, lastBinds = input.bindKey_;
    // (the pad's family, and a binding changed by anything: the prompts follow)
    const watch = () => { if (input.layout !== lastLayout || input.bindKey_ !== lastBinds) { lastLayout = input.layout; lastBinds = input.bindKey_; refresh(); } };
    game.systems.push({ perfName: 'pad ui', update: watch });

    // -- the Controls screen: every action with the key and the button it is on now
    const keyCell = (a) => (a.key ? `<kbd>${esc(keyName(input.keyOf(a.key)))}</kbd>` : esc(a.keyFix || ''));
    const padCell = (a) => {
        const lay = input.layout;
        if (a.btn !== null) return glyph(input.padButtonOf(a.btn), lay) + (a.hold ? '<span class="padhold">hold</span>' : '');
        if (a.padFix === 'LT') return glyph(BTN.LT, lay);
        if (a.padFix === 'RT') return glyph(BTN.RT, lay);
        if (a.padFix === 'LS + RS') return padHTML(input, 'both', false);
        if (a.padFix === 'A') return glyph(BTN.A, lay);
        if (a.padFix === 'B') return glyph(BTN.B, lay);
        if (a.padFix === 'LB, RB') return glyph(BTN.LB, lay) + ' ' + glyph(BTN.RB, lay);
        if (a.padFix === 'RT, LT') return glyph(BTN.RT, lay) + ' ' + glyph(BTN.LT, lay);
        if (a.padFix) return esc(a.padFix);
        return a.menu ? padHTML(input, 'menu', false) : '';
    };
    function buildControlsList() {
        const box = document.querySelector('#controls .controlsbox');
        if (!box) return;
        let el = document.getElementById('padctl');
        if (!el) { el = document.createElement('div'); el.id = 'padctl'; const cols = box.querySelector('.cols'); if (cols) box.insertBefore(el, cols); else box.insertBefore(el, box.querySelector('.foot, .menu') || null); }
        const name = input.layout === 'ps' ? 'PlayStation' : 'Xbox';
        let h = `<table><tr><th>Every action (change them in Settings, Keys and buttons)</th><th>Keyboard, mouse</th><th>Controller (${name})</th></tr>`;
        for (const [g, title] of GROUPS) {
            h += `<tr><th colspan="3">${esc(title)}</th></tr>`;
            for (const a of ACTIONS) if (a.g === g) h += `<tr data-act="${a.id}"><td>${esc(a.label)}</td><td>${keyCell(a)}</td><td>${padCell(a)}</td></tr>`;
        }
        el.innerHTML = h + '</table>';
    }
    // (the screen's own tables, written for the keyboard: their keys follow a rebind; the old rows for the
    // gamepad go, the table above has them)
    (function staticControls() {
        const cols = document.querySelector('#controls .cols');
        if (!cols) return;
        let pad = false;
        for (const tr of Array.from(cols.querySelectorAll('tr'))) {
            const th = tr.querySelector('th');
            if (th) { pad = /gamepad|controller/i.test(th.textContent); if (pad) tr.remove(); continue; }
            if (pad) { tr.remove(); continue; }
            const td = tr.querySelector('td');
            if (!td || td.querySelector('.kp')) continue;
            // every word of the cell that is a key the player can move
            td.innerHTML = esc(td.textContent).replace(/(^|[\s/,(])(Space|Shift|Tab|Esc|[A-Z]|\[|\]|F[13])(?=$|[\s/,)])/g, (all, lead, k) => {
                const code = k === '[' ? 'BracketLeft' : k === ']' ? 'BracketRight' : codeOf(k);
                return code ? lead + kp(game, code, { only: 'k' }) : all;
            });
        }
    }());

    // (the map's two lines of help and the phone camera's: one text for each device)
    (function staticHelp() {
        const mh = document.querySelectorAll('.maphelp');
        if (mh[0] && /close the map/.test(mh[0].textContent)) mh[0].innerHTML = keyLine(game, '{KeyM} or Esc closes the map. The arrow keys move the pointer, Enter sets the waypoint, + and - zoom.', '{b8} or {p1} closes the map. {ls} moves the pointer, {p0} sets the waypoint, {rt} and {lt} zoom.') + ' The legend\'s first row hides or shows whole groups of places, on the minimap too.';
        if (mh[1] && /Click the map/.test(mh[1].textContent)) mh[1].innerHTML = keyLine(game, 'Click the map to set a waypoint, click the waypoint to clear it. Wheel: zoom. Drag: move.', '{p0} on the map sets a waypoint, {p0} on the waypoint clears it. The d-pad goes to the legend and the buttons.');
        const pc = document.getElementById('phonecam-help');
        if (pc) pc.innerHTML = keyLine(game, 'Mouse: look  ·  Wheel or W S: zoom  ·  F: selfie  ·  Enter or click: take it  ·  Backspace: back', '{rs}: look  ·  {p12} {p13}: zoom  ·  {p14} {p15}: selfie  ·  {p0}: take it  ·  {p1}: back');
    }());

    // -- the pause menu's "More actions": what the pad has no button of its own for
    (function moreActions() {
        const pm = document.getElementById('pausemenu'), pause = document.getElementById('pause');
        if (!pm || !pause || document.getElementById('padactions')) return;
        const scr = document.createElement('div');
        scr.id = 'padactions'; scr.className = 'screen panel hidden';
        const what = { missions: 'Mission list', record: 'Criminal record', greet: 'Say hello to one of your characters nearby', surrender: 'Hands up: give yourself up', earlier: 'An hour earlier', later: 'An hour later', photo: 'Photo mode', fps: 'Frame counter', graph: 'Frame-time graph' };
        const rows = MENU_ACTIONS.map((a) => `<button type="button" data-pa="${a.id}"><span>${esc(what[a.id] || a.label)}</span><small>${a.key ? kp(game, a.key, { only: 'k' }) : esc(a.keyFix || '')}</small></button>`).join('');
        scr.innerHTML = `<div class="panelbox withfoot"><h2>More actions</h2><div class="note">What has a key but no controller button of its own. Choose one: the game goes on and does it.</div><div class="menu" id="padactlist">${rows}</div><div class="menu row sticky"><button type="button" data-act="back">Back</button></div></div>`;
        pause.parentNode.insertBefore(scr, pause.nextSibling);
        if (!ui.screens.includes('padactions')) ui.screens.push('padactions');
        scr.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.act === 'back') { ui.pop(); return; }
            const id = b.dataset.pa;
            if (!id) return;
            ui.stack.length = 0;
            if (game.resume) game.resume();
            if (id === 'photo') { if (game.photo) game.photo.wantToggle = true; } else if (id === 'record') input.inject('record'); else input.inject(id);
        });
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.act = 'padactions'; b.textContent = 'More actions';
        // (the Controls button may sit in a row of two with Guide: then after that row)
        let after = pm.querySelector('button[data-act="controls"]');
        while (after && after.parentNode !== pm) after = after.parentNode;
        pm.insertBefore(b, after ? after.nextSibling : null);
        ui.on('padactions', () => ui.push('padactions'));
    }());

    // -- Settings, Controller
    let status = null;
    const say = (text, on = false) => { if (status) { status.innerHTML = text; status.classList.toggle('on', on); } };
    if (Array.isArray(ui.settingsHooks)) ui.settingsHooks.push(({ section, row, range, form }) => {
        section('Controller');
        const changed = (k) => { ui.changed(k); refresh(); };
        const sel = (key, vals, labels) => {
            const el = document.createElement('select');
            vals.forEach((v, i) => { const o = document.createElement('option'); o.value = String(v); o.textContent = labels[i]; el.appendChild(o); });
            el.value = String(s[key]);
            el.addEventListener('change', () => { const v = el.value; s[key] = v === 'true' ? true : v === 'false' ? false : v; changed(key); });
            el.dataset.pad = key;
            return el;
        };
        const rng = (key, min, max, step, fmt) => { const w = range(key, min, max, step, fmt); const i = w.querySelector('input'); i.dataset.pad = key; i.addEventListener('input', () => refresh()); return w; };
        const pct = (v) => `${Math.round(v * 100)}%`;
        row('Button icons', sel('padLayout', ['auto', 'xbox', 'ps'], ['From the controller (automatic)', 'Xbox (A B X Y)', 'PlayStation (cross, circle, square, triangle)']),
            'The prompts show the keyboard\'s keys or the controller\'s buttons, whichever you used last.');
        row('Vibration', sel('rumble', [true, false], ['On (crashes, shots, hits, explosions)', 'Off']), 'Where the browser and the controller have it (Chrome and Edge with most Xbox and PlayStation pads).');
        row('Vibration strength', rng('rumbleStrength', 0.2, 1, 0.1, pct));
        row('Aim assist (controller)', sel('aimAssist', ['off', 'light', 'standard'], ['Off', 'Light: the view slows near a person', 'Standard: slows and follows a little more']), 'Only with a controller, only while aiming (LT / L2). Never with the mouse.');
        row('Look speed (right stick)', rng('padLook', 0.4, 2.5, 0.1, (v) => `${v.toFixed(1)}x`));
        row('Invert look up and down (stick)', sel('padInvert', [false, true], ['No', 'Yes: stick back looks up']));
        row('Invert look left and right (stick)', sel('padInvertX', [false, true], ['No', 'Yes']));
        row('Sticks', sel('padSwap', [false, true], ['Left stick moves, right stick looks', 'Swapped: right stick moves, left stick looks']), 'The sticks and the triggers are analogue and stay where they are; the sticks can change places. In the menus the d-pad always moves.');
        row('Stick dead zone', rng('deadzone', 0.05, 0.35, 0.01, pct), 'Raise it if the view or the character drifts with the sticks let go.');

        // ---- every key and button, to move by pressing the new one
        section('Keys and buttons');
        const put = (el) => { el.dataset.sec = 'Keys and buttons'; form.appendChild(el); return el; };
        status = put(document.createElement('div'));
        status.id = 'bindstatus'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
        const idle = 'Choose a key or a button, then press the new one. Two that meet change places, so nothing is left without one. Esc always pauses and goes back; in the menus A chooses and B goes back.';
        say(idle);
        rowShow.length = 0;
        const btnOf = {}, keyOf = {};
        for (const [g, title] of GROUPS) {
            // (the group's name over its rows, and what the two columns are; the buttons fill the column, so
            // that going down from the tabs with the d-pad or the arrows lands on the first of them)
            const h = document.createElement('div');
            h.className = 'bindpair bindhead'; h.innerHTML = '<small>Key</small><small>Controller</small>';
            row(title, h);
            h.previousElementSibling.classList.add('bindhead'); h.previousElementSibling.dataset.group = g;
            for (const a of ACTIONS) {
                if (a.g !== g) continue;
                const pair = document.createElement('div'); pair.className = 'bindpair';
                if (a.key) {
                    const b = ui.button('', null, 'btn bindbtn'); b.dataset.bindKey = a.id; b.dataset.own = a.key; b.setAttribute('aria-label', `${a.label}: key`);
                    const show = () => { b.innerHTML = `<kbd>${esc(keyName(input.keyOf(a.key)))}</kbd>`; };
                    show(); rowShow.push(show); (keyOf[a.key] || (keyOf[a.key] = [])).push(b);
                    b.addEventListener('click', () => waitKey(b, a, show));
                    pair.appendChild(b);
                } else { const f = document.createElement('span'); f.className = 'bindfix'; f.textContent = a.keyFix || ''; pair.appendChild(f); }
                if (a.btn !== null) {
                    const b = ui.button('', null, 'btn bindbtn'); b.dataset.bindPad = a.id; b.dataset.btn = String(a.btn); b.setAttribute('aria-label', `${a.label}: controller button`);
                    const show = () => { b.innerHTML = glyph(input.padButtonOf(a.btn), input.layout) + (a.hold ? '<span class="padhold">hold</span>' : ''); };
                    show(); rowShow.push(show); (btnOf[a.btn] || (btnOf[a.btn] = [])).push(b);
                    b.addEventListener('click', () => waitPad(b, a, show));
                    pair.appendChild(b);
                } else { const f = document.createElement('span'); f.className = 'bindfix'; rowShow.push(() => { f.innerHTML = a.padFix !== undefined && !/^(LT|RT|A|B|LS \+ RS|LB, RB|RT, LT)$/.test(a.padFix) ? esc(a.padFix) : padCell(a); }); rowShow[rowShow.length - 1](); pair.appendChild(f); }
                row(a.label, pair);
            }
        }
        P.rows = { btnOf, keyOf };
        // back to the standard keys and buttons (asked first)
        const rs = put(document.createElement('div')); rs.className = 'bindresets';
        const reset = (label, which, done) => {
            const b = ui.button(label, () => ui.confirm(b, `${label}?`, () => {
                input.resetBinds(which); ui.changed('padBinds'); refresh(); say(done); b.focus();
            }), 'btn');
            b.dataset.bindReset = which;
            rs.appendChild(b);
        };
        reset('Reset the keys', 'keys', 'The keys are back on the standard layout.');
        reset('Reset the controller buttons', 'pad', 'The controller\'s buttons are back on the standard layout.');
        reset('Reset both', 'all', 'The keys and the controller\'s buttons are back on the standard layout.');
    });
    // The rows whose key or button changed light up, and the line at the top says what moved.
    const names = (list) => { const seen = []; for (const b of list) { const a = ACTIONS.find((x) => x.id === (b.dataset.bindKey || b.dataset.bindPad)); if (a && !seen.includes(a.label)) seen.push(a.label); } return seen; };
    function flash(list) { for (const b of list) { b.classList.add('changed'); setTimeout(() => b.classList.remove('changed'), 3500); } }
    // waiting for the button or key to bind (Esc or B gives up, and so do 10 seconds)
    let waiting = null;
    function stopWait(note) {
        if (!waiting) return;
        const w = waiting; waiting = null;
        w.b.classList.remove('wait'); input.capturing = false; ui.padLocked = false;
        if (w.off) w.off();
        w.show();
        if (note !== undefined) say(note);
        try { w.b.focus({ preventScroll: true }); } catch (e) { /* not essential */ }
    }
    const padNow = () => { try { return navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p && p.connected) || null : null; } catch (e) { return null; } };
    const bdown = (gp, i) => !!(gp && gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    // (both kinds of wait watch both devices: Esc and a tap of B give up)
    function startWait(b, show, text, onKey, onPad) {
        stopWait();
        b.classList.add('wait'); b.textContent = '…';
        say(text, true);
        input.capturing = true; ui.padLocked = true;
        const key = (e) => {
            e.preventDefault(); e.stopPropagation();
            if (e.repeat) return;
            if (e.code === 'Escape') { stopWait('Nothing changed.'); return; }
            if (onKey) onKey(e.code);
        };
        window.addEventListener('keydown', key, true);
        // (the buttons held when the row was chosen are let go first)
        const held = new Set(); const gp0 = padNow();
        if (gp0) gp0.buttons.forEach((x, i) => { if (x && (x.pressed || x.value > 0.5)) held.add(i); });
        const t0 = performance.now(); let bAt = 0;
        const me = waiting = { b, show, off: () => window.removeEventListener('keydown', key, true) };
        const tick = () => {
            if (waiting !== me) return;
            const gp = padNow(), now = performance.now();
            if (gp) {
                for (let i = 0; i < Math.min(17, gp.buttons.length); i++) if (!bdown(gp, i)) held.delete(i);
                // B: a tap gives up; held for a second it is the button chosen
                const bd = bdown(gp, BTN.B) && !held.has(BTN.B);
                if (bd && !bAt) bAt = now;
                if (bAt && !bd) { stopWait('Nothing changed.'); return; }
                if (bAt && now - bAt > 900 && onPad) { if (onPad(BTN.B) !== false) return; bAt = 0; held.add(BTN.B); }
                if (!bAt && onPad) for (let i = 0; i < Math.min(17, gp.buttons.length); i++) {
                    if (i === BTN.B || held.has(i) || !bdown(gp, i)) continue;
                    if (onPad(i) !== false) return;
                    held.add(i);
                }
            }
            if (now - t0 > 10000) { stopWait('Nothing changed.'); return; }
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }
    function waitPad(b, a, show) {
        const before = input.padPerm.slice();
        startWait(b, show, `${esc(a.label)}: press a controller button… (Esc or a tap of B cancels; hold B to choose B)`, null, (i) => {
            if (i === BTN.LT || i === BTN.RT) { say('The triggers are analogue and stay where they are. Press another button…', true); return false; }
            if (i === BTN.HOME) return false;
            input.bindPad(a.btn, i); ui.changed('padBinds'); refresh();
            const moved = []; for (let k = 0; k < 16; k++) if (input.padPerm[k] !== before[k]) moved.push(...((P.rows && P.rows.btnOf[k]) || []));
            const others = names(moved.filter((x) => Number(x.dataset.btn) !== a.btn)), same = names(moved.filter((x) => Number(x.dataset.btn) === a.btn && x !== b));
            flash(moved);
            stopWait(moved.length ? `${esc(a.label)} is now on ${glyph(i, input.layout)}.${same.length ? ` With it, on the same button: ${esc(same.join(', '))}.` : ''}${others.length ? ` Moved to ${glyph(before[a.btn], input.layout)} in exchange: ${esc(others.join(', '))}.` : ''}` : `${esc(a.label)} was already on ${glyph(i, input.layout)}.`);
        });
    }
    function waitKey(b, a, show) {
        const shown = (own) => input.keyOf(own);
        startWait(b, show, `${esc(a.label)}: press a key… (Esc, or B on the controller, cancels)`, (code) => {
            if (KEYS_FIXED.includes(code)) { say(`<kbd>${esc(keyName(code))}</kbd> cannot be used: it belongs to the browser or always pauses. Press another key…`, true); return; }
            const owns = KEY_ACTIONS.map((k) => k[1]), before = owns.map(shown), id = KEY_ACTIONS.find((k) => k[1] === a.key)[0];
            input.bindKey(id, code); ui.changed('keyBinds'); refresh();
            const moved = []; owns.forEach((own, k) => { if (shown(own) !== before[k]) moved.push(...((P.rows && P.rows.keyOf[own]) || [])); });
            const others = names(moved.filter((x) => x.dataset.own !== a.key)), same = names(moved.filter((x) => x.dataset.own === a.key && x !== b));
            flash(moved);
            const old = before[owns.indexOf(a.key)];
            stopWait(moved.length ? `${esc(a.label)} is now on <kbd>${esc(keyName(code))}</kbd>.${same.length ? ` With it, on the same key: ${esc(same.join(', '))}.` : ''}${others.length ? ` Moved to <kbd>${esc(keyName(old))}</kbd> in exchange: ${esc(others.join(', '))}.` : ''}` : `${esc(a.label)} was already on <kbd>${esc(keyName(code))}</kbd>.`);
        }, null);
    }
    // the menus' pad handling waits while a button is being bound
    // and B closes a window over the running game (a heist board, a panel indoors) as Esc does
    let bWas = false;
    if (ui.padMenu) {
        const pm = ui.padMenu.bind(ui);
        ui.padMenu = function (gp, dt) {
            if (this.padLocked) { this.padPrev = null; bWas = true; return; }
            const b = !!(gp && gp.buttons[1] && (gp.buttons[1].pressed || gp.buttons[1].value > 0.5)), fresh = b && !bWas && this.padPrev;
            bWas = b;
            const before = game.state, cur = this.current;
            const r = pm(gp, dt);
            if (fresh && before === 'modal' && game.state === 'modal' && this.current === cur && game.modal && game.modal.close) { try { game.modal.close(); } catch (e) { /* the window closes itself */ } }
            return r;
        };
    }

    // -- the pad in photo mode (game/photomode.js takes a frame of controls), and a slow-motion moment ended by any button
    let anyWas = false, clipWas = -1;
    function padExtras() {
        const R = input.padRaw, ph = game.photo;
        if (!R.connected || input.lastDevice !== 'gamepad') { anyWas = false; return; }
        if (ph && ph.on) {
            const p = input.photo;
            input.edges.delete('weaponNext'); input.edges.delete('weaponPrev');      // (the d-pad's left and right are the filter here, not the lens)
            ph.control({ moveX: p.moveX * (p.fast ? 3 : 1), moveY: p.moveY * (p.fast ? 3 : 1), up: p.moveUp, lookX: R.axes[2] * (s.padInvertX ? -1 : 1), lookY: -R.axes[3] * (s.padInvert ? -1 : 1), roll: p.roll, zoom: -p.zoom });
            if (p.shutter) ph.wantShot = true;
            if (p.hideUi) ph.togglePanel();
            if (p.reset) ph.roll = 0;
            if (p.nextFilter) { ph.cycle('look', 1); if (ph.syncPanel) ph.syncPanel(['look']); }
            if (p.prevFilter) { ph.cycle('look', -1); if (ph.syncPanel) ph.syncPanel(['look']); }
            if (p.exit) ph.exit();
        }
        // a clip of the social feed being watched (game/social/replay.js: Space, the arrows, R, Backspace on the keyboard):
        // A stops and starts it, d-pad left and right go back and on, X plays it again, B closes it
        const v = game.state === 'modal' ? game.modal : null;
        if (v && v.active && typeof v.seek === 'function' && typeof v.close === 'function') {
            let bits = 0;
            for (const i of [0, 1, 2, 14, 15]) if (R.buttons[i] > 0.5) bits |= 1 << i;
            const fresh = clipWas < 0 ? 0 : bits & ~clipWas;
            clipWas = bits;
            if (fresh & 1) { v.paused = !v.paused; if (v.root) v.root.classList.toggle('paused', v.paused); }
            if (fresh & (1 << 14)) v.seek(-2);
            if (fresh & (1 << 15)) v.seek(2);
            if (fresh & 4) { v.t = v.start(); v.paused = false; if (v.root) v.root.classList.remove('paused'); }
            if (fresh & 2) v.close();
        } else clipWas = -1;
        let any = false;
        for (let i = 0; i < 16; i++) if (i !== 6 && i !== 7 && R.buttons[i] > 0.5) any = true;
        if (any && !anyWas && game.slowmo && game.slowmo.on && game.slowmo.skip) game.slowmo.skip();
        anyWas = any;
    }

    // -- vibration: crashes and explosions shake the camera; shots; hits taken
    if (game.rig && game.rig.addShake) {
        const add = game.rig.addShake.bind(game.rig);
        game.rig.addShake = (a, ...rest) => { const r = add(a, ...rest); const k = Math.min(1, Math.max(0, a)); if (k > 0.05) { input.rumble(0.25 + 0.75 * k, 0.4 + 0.6 * k, 120 + 260 * k); P.rumbles++; } return r; };
    }
    const W = game.weapons;
    if (W && W.fire) {
        const fire = W.fire.bind(W);
        W.fire = (...a) => {
            const it = W.item && W.item(), m0 = it ? it.mag : 0;
            const r = fire(...a);
            const it2 = W.item && W.item();
            if (it2 && it2.mag < m0) { const st = W.stats || {}, big = st.shells || (st.dmg || 0) > 40; input.rumble(big ? 0.7 : 0.3, big ? 0.5 : 0.6, big ? 110 : 60); P.rumbles++; }
            return r;
        };
    }
    if (ui.damageFrom) { const df = ui.damageFrom.bind(ui); ui.damageFrom = (...a) => { input.rumble(0.6, 0.3, 140); P.rumbles++; return df(...a); }; }

    // -- light aim assist (the pad only, while aiming on foot)
    const poll = input.poll.bind(input);
    input.poll = () => {
        poll();
        if (waiting) input.edges.delete('pause');       // (a key or a button is being chosen: Start is one of them, not the way out)
        try { padExtras(); } catch (e) { /* the photo mode is not the game */ }
        try { assist(); } catch (e) { P.assistLast = null; }
    };
    const _v = { x: 0, y: 0, z: 0 };
    function assist() {
        P.assistLast = null;
        const st = input.state, lvl = s && s.aimAssist;
        if (!lvl || lvl === 'off' || input.lastDevice !== 'gamepad' || st.aim < 0.5 || game.mode !== 'foot' || game.state !== 'playing') return;
        const cam = game.camera;
        if (!cam) return;
        cam.updateMatrixWorld();
        const e = cam.matrixWorldInverse.elements, cp = cam.position;
        const cone = lvl === 'standard' ? 0.13 : 0.085;      // radians either side of the cross
        const fov = (cam.fov || 60) * Math.PI / 180, tanH = Math.tan(fov / 2);
        let best = null, bd = 1e9;
        const look = (list) => {
            if (!list) return;
            for (const p of list) {
                if (!p || p.mode === 'down' || p.mode === 'dead' || p.dead) continue;
                const h = (p.look && p.look.height) || 1, x = p.x, y = (p.y || 0) + 1.25 * h, z = p.z;
                const dx = x - cp.x, dy = y - cp.y, dz = z - cp.z, d = Math.hypot(dx, dy, dz);
                if (d < 1.5 || d > 70) continue;
                // into the camera's space: -z ahead
                _v.x = e[0] * x + e[4] * y + e[8] * z + e[12]; _v.y = e[1] * x + e[5] * y + e[9] * z + e[13]; _v.z = e[2] * x + e[6] * y + e[10] * z + e[14];
                if (_v.z > -0.5) continue;
                const ax = Math.atan2(_v.x, -_v.z), ay = Math.atan2(_v.y, -_v.z), a = Math.hypot(ax, ay);
                if (a < cone && a < bd) { bd = a; best = { ax, ay, d }; }
            }
        };
        look(game.peds && game.peds.list); look(game.officers && game.officers.list);
        if (!best) return;
        // slower near the target, and drawn a little towards it (positive look turns right and down)
        const slow = lvl === 'standard' ? 0.45 : 0.6, pull = (lvl === 'standard' ? 0.12 : 0.07) * Math.min(1, game.rawDt * 60 || 1);
        const lx0 = st.lookX, ly0 = st.lookY;
        st.lookX = st.lookX * slow + best.ax * pull;
        st.lookY = st.lookY * slow - best.ay * pull;
        P.assistLast = { ax: best.ax, ay: best.ay, d: best.d, lookX: [lx0, st.lookX], lookY: [ly0, st.lookY], tanH };
    }
    if (ui.buildSettings) ui.buildSettings();
    refresh();
    return P;
}
