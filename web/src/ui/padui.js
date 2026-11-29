// The controller's side of the interface (round 12):
//   - button prompts that follow the device in use: "E: open" shows the key cap E with the
//     keyboard and the pad's X (Xbox) or Square (PlayStation) once the pad is touched, and
//     back again when a key is pressed or the mouse moves; rebound keys and buttons show
//     where they now are
//   - the Controller tab of Settings: the pad's family, vibration, aim assist, look speed,
//     dead zone, inverted look, and every pad button and key rebindable (saved with the settings)
//   - a list of the pad's buttons on the Controls screen, in the family of the pad
//   - vibration on crashes, shots, hits taken and explosions
//   - light aim assist with a pad: while aiming (LT) the view slows near a person and is
//     drawn a little towards them
//
//   installPadUi(game)          once, after the interface and the weapons exist
//   glyph(button, layout)       the HTML of a pad button's icon
//   keyGlyph(game, keyLabel)    the HTML for a prompt's key: a key cap or the pad's button
//   padUi.assistLast            what aim assist did last frame (the test reads it)

import { BTN, PAD_LABELS, PAD_ACTIONS, KEY_ACTIONS } from '../core/input.js';

// ---------------------------------------------------------------- icons
const CSS = `
.padg{display:inline-flex;align-items:center;justify-content:center;min-width:1.45em;height:1.45em;padding:0 .25em;box-sizing:border-box;border-radius:999px;font:800 .78em/1 system-ui,Segoe UI,Arial,sans-serif;color:#fff;background:#2a2d36;border:1px solid rgba(255,255,255,.35);vertical-align:-.28em;letter-spacing:0;text-transform:none;box-shadow:0 1px 0 rgba(0,0,0,.4)}
.padg.face{width:1.45em;padding:0}
.padg.x-a{background:#2f9e44}.padg.x-b{background:#d63c3c}.padg.x-x{background:#2f6fd6}.padg.x-y{background:#d6a82f;color:#1a1a1a}
.padg.ps{background:#1d1f26}.padg.p-cross{color:#8fb4ff}.padg.p-circle{color:#ff7a8a}.padg.p-square{color:#ff9fd6}.padg.p-triangle{color:#5fe0c0}
.padg.bump{border-radius:.35em .35em .2em .2em;min-width:2em}.padg.trig{border-radius:.6em .6em .2em .2em;min-width:2em}
.padg.stick{border-radius:999px;background:#3a3e4a;min-width:1.9em}.padg.dpad{border-radius:.25em;background:#3a3e4a}.padg.sys{border-radius:.3em;background:#3a3e4a;font-size:.7em;min-width:2.6em}
.padg .hold{font-size:.72em;font-weight:700;opacity:.85;margin-left:.25em}
.padhold{font-size:.8em;opacity:.8;margin-left:.2em}
#padctl{margin-top:1em}#padctl table{width:100%}#padctl td:first-child{white-space:nowrap;width:9em}
.bindbtn{min-width:7.5em}.bindbtn.wait{outline:2px solid #ffd34d;animation:padblink .8s infinite}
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
    return ({ Space: 'Space', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Comma: ',', Period: '.', Backspace: 'Backspace', Slash: '/', Semicolon: ';', Quote: "'" })[code] || code;
}
// A prompt's key (as the game's text writes it) -> the game's key code, and the pad's button
// for it (the game's button; rebinding is applied when drawn) with "hold" where it is a long press.
const PROMPT_KEYS = {
    E: ['KeyE', BTN.X], F: ['KeyF', BTN.Y], G: ['KeyG', BTN.RB], X: ['KeyX', BTN.B, 1], T: ['KeyT', BTN.UP, 1], R: ['KeyR', BTN.DOWN], H: ['KeyH', BTN.RS], M: ['KeyM', BTN.BACK],
    C: ['KeyC', BTN.B], SPACE: ['Space', BTN.A], N: ['KeyN', BTN.LEFT, 1], B: ['KeyB', BTN.LS], L: ['KeyL', BTN.UP], V: ['KeyV', BTN.UP], Z: ['KeyZ', BTN.BACK, 1],
    TAB: ['Tab', BTN.LB, 1], Q: ['KeyQ', BTN.LB, 1], ESC: ['Escape', BTN.START], ENTER: ['Enter', BTN.A], I: ['KeyI', BTN.DOWN, 1], SHIFT: ['ShiftLeft', BTN.LS],
    U: ['KeyU', null], K: ['KeyK', null], J: ['KeyJ', null], O: ['KeyO', null], W: ['KeyW', null], A: ['KeyA', null], S: ['KeyS', null], D: ['KeyD', null],
};
export function keyGlyph(game, label) {
    const inp = game.input, P = PROMPT_KEYS[String(label).toUpperCase()];
    if (inp.lastDevice === 'gamepad' && P && P[1] !== null && P[1] !== undefined) {
        const b = inp.padButtonOf(P[1]);
        return glyph(b, inp.layout) + (P[2] ? '<span class="padhold">hold</span>' : '');
    }
    return `<kbd>${esc(P ? keyName(inp.keyOf(P[0])) : label)}</kbd>`;
}
// A prompt line: every "KEY: what" (and "KEY or ..."), also after " · ", gets its icon.
const TOKEN = /(^|\s·\s|\s\/\s)(Space|Enter|Esc|Tab|Shift|[A-Z0-9]{1,2})(?=(: | or ))/g;
export function promptHTML(game, text) {
    if (!text) return '';
    let out = '', last = 0, m, any = false;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text))) {
        out += esc(text.slice(last, m.index)) + esc(m[1]) + keyGlyph(game, m[2]);
        last = m.index + m[0].length; any = true;
    }
    return any ? out + esc(text.slice(last)) : null;
}

// ---------------------------------------------------------------- the installer
export function installPadUi(game) {
    const ui = game.ui, input = game.input, s = game.settings;
    if (!ui || !input || game.padUi) return game.padUi;
    if (typeof document !== 'undefined' && !document.getElementById('padui-css')) { const st = document.createElement('style'); st.id = 'padui-css'; st.textContent = CSS; document.head.appendChild(st); }
    // defaults of the new settings (kept with the others, see core/settings.js saveSettings)
    if (s) {
        s.padLayout ??= 'auto'; s.rumble ??= true; s.rumbleStrength ??= 1; s.aimAssist ??= 'light'; s.padLook ??= 1; s.deadzone ??= 0.15; s.padInvert ??= false;
        s.padBinds ??= {}; s.keyBinds ??= {};
    }
    input.settings = s;
    input.ctx = () => game.mode;
    input.phoneOpen = () => !!(game.phone && game.phone.isOpen);
    input.applyBinds(s);
    const P = game.padUi = { assistLast: null, rumbles: 0, refresh: null };

    // -- prompts: ui.hint draws the key or the button, and is drawn again when the device changes
    const baseHint = ui.hint.bind(ui);
    ui.hint = function (text) {
        const el = this.e && this.e.hint;
        text = text || '';
        const key = `${text}|${input.lastDevice}|${input.layout}|${input.bindKey_ || ''}`;
        if (this.hintKey === key) return;
        this.hintKey = key;
        this.hintText = text;
        const html = el ? promptHTML(game, text) : null;
        if (html !== null && el) el.innerHTML = html; else { this.hintText = null; baseHint(text); }
    };
    const refresh = P.refresh = () => {
        const t = ui.hintText; ui.hintKey = null;
        if (typeof t === 'string') ui.hint(t);
        buildControlsList();
        document.body.classList.toggle('pad-active', input.lastDevice === 'gamepad');
        document.body.dataset.padLayout = input.layout;
    };
    input.onDevice = () => refresh();
    let lastLayout = input.layout;
    game.systems.push({
        perfName: 'pad ui',
        update: () => { if (input.layout !== lastLayout) { lastLayout = input.layout; refresh(); } },
    });

    // -- the Controls screen: the pad's buttons, in the pad's family
    function buildControlsList() {
        const box = document.querySelector('#controls .controlsbox');
        if (!box) return;
        let el = document.getElementById('padctl');
        if (!el) { el = document.createElement('div'); el.id = 'padctl'; const foot = box.querySelector('.foot, .menu'); box.insertBefore(el, foot || null); }
        const lay = input.layout, name = lay === 'ps' ? 'PlayStation' : 'Xbox';
        const rows = [
            [glyph(BTN.RT, lay) + ' ' + glyph(BTN.LT, lay), 'Accelerate, brake (in a car); fire, aim (on foot); up, down (flying)'],
            ['Left stick', 'Steer, walk; flying: pitch and roll'], ['Right stick', 'Look round; picks on the wheels'],
            ...PAD_ACTIONS.map((a) => [glyph(input.padButtonOf(a.btn), lay), a.label]),
            [glyph(input.padButtonOf(BTN.LS), lay) + ' + ' + glyph(input.padButtonOf(BTN.RS), lay), 'Hands up'],
            [glyph(BTN.LB, lay) + ' ' + glyph(BTN.RB, lay), 'Flying: rudder. Menus: change tab'],
        ];
        el.innerHTML = `<table><tr><th colspan="2">Controller (${name}; change in Settings, Controller)</th></tr>${rows.map((r) => `<tr><td>${r[0]}</td><td>${esc(r[1])}</td></tr>`).join('')}</table>`;
    }
    buildControlsList();

    // -- Settings, Controller
    if (Array.isArray(ui.settingsHooks)) ui.settingsHooks.push(({ section, row, select, range }) => {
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
        const rng = (key, min, max, step, fmt) => { const w = range(key, min, max, step, fmt); w.querySelector('input').addEventListener('input', () => refresh()); return w; };
        const pct = (v) => `${Math.round(v * 100)}%`;
        row('Button icons', sel('padLayout', ['auto', 'xbox', 'ps'], ['From the controller (automatic)', 'Xbox (A B X Y)', 'PlayStation (cross, circle, square, triangle)']),
            'The prompts show the keyboard\'s keys or the controller\'s buttons, whichever you used last.');
        row('Vibration', sel('rumble', [true, false], ['On (crashes, shots, hits, explosions)', 'Off']), 'Where the browser and the controller have it (Chrome and Edge with most Xbox and PlayStation pads).');
        row('Vibration strength', rng('rumbleStrength', 0.2, 1, 0.1, pct));
        row('Aim assist (controller)', sel('aimAssist', ['off', 'light', 'standard'], ['Off', 'Light: the view slows near a person', 'Standard: slows and follows a little more']), 'Only with a controller, only while aiming (LT / L2). Never with the mouse.');
        row('Look speed (right stick)', rng('padLook', 0.4, 2.5, 0.1, (v) => `${v.toFixed(1)}x`));
        row('Invert look (right stick)', sel('padInvert', [false, true], ['No', 'Yes']));
        row('Stick dead zone', rng('deadzone', 0.05, 0.35, 0.01, pct), 'Raise it if the view or the character drifts with the sticks let go.');
        // rebinding: one button per action; press it, then the new button or key
        const lay = () => input.layout;
        for (const a of PAD_ACTIONS) {
            const b = ui.button('', null, 'btn bindbtn');
            b.dataset.bindPad = a.id;
            const show = () => { b.innerHTML = glyph(input.padButtonOf(a.btn), lay()); };
            show();
            b.addEventListener('click', () => waitPad(b, a.id, show));
            row(`Controller: ${a.label}`, b);
        }
        row('Controller buttons', ui.button('Back to the standard layout', () => { input.resetBinds('pad'); changed('padBinds'); ui.buildSettings(); ui.settingsTab('Controller', true); }, 'btn'));
        for (const [id, own, label] of KEY_ACTIONS) {
            const b = ui.button('', null, 'btn bindbtn');
            b.dataset.bindKey = id;
            const show = () => { b.innerHTML = `<kbd>${esc(keyName(input.keyOf(own)))}</kbd>`; };
            show();
            b.addEventListener('click', () => waitKey(b, id, show));
            row(`Key: ${label}`, b);
        }
        row('Keys', ui.button('Back to the standard keys', () => { input.resetBinds('keys'); changed('keyBinds'); ui.buildSettings(); ui.settingsTab('Controller', true); }, 'btn'));
    });
    // waiting for the button or key to bind (Esc, or 6 seconds, gives up)
    let waiting = null;
    function stopWait() { if (!waiting) return; const w = waiting; waiting = null; w.b.classList.remove('wait'); input.capturing = false; ui.padLocked = false; if (w.off) w.off(); w.show(); }
    function waitPad(b, id, show) {
        stopWait();
        b.classList.add('wait'); b.textContent = 'Press a button…';
        // (the button that chose this one is let go first)
        const held = new Set(); const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
        const gp0 = pads[0]; if (gp0) gp0.buttons.forEach((x, i) => { if (x && (x.pressed || x.value > 0.5)) held.add(i); });
        ui.padLocked = true;
        const t0 = performance.now();
        const tick = () => {
            if (!waiting || waiting.b !== b) return;
            const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p && p.connected) : null;
            if (gp) for (let i = 0; i < Math.min(17, gp.buttons.length); i++) {
                const on = gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5);
                if (!on) { held.delete(i); continue; }
                if (held.has(i) || i === BTN.LT || i === BTN.RT || i === BTN.HOME) continue;
                input.bindPad(id, i); ui.changed('padBinds'); refresh(); stopWait();
                return;
            }
            if (performance.now() - t0 > 6000) { stopWait(); return; }
            requestAnimationFrame(tick);
        };
        waiting = { b, show };
        requestAnimationFrame(tick);
    }
    function waitKey(b, id, show) {
        stopWait();
        b.classList.add('wait'); b.textContent = 'Press a key…';
        input.capturing = true;
        const on = (e) => {
            e.preventDefault(); e.stopPropagation();
            if (e.code === 'Escape') { stopWait(); return; }
            input.bindKey(id, e.code); ui.changed('keyBinds'); refresh(); stopWait();
        };
        window.addEventListener('keydown', on, true);
        waiting = { b, show, off: () => window.removeEventListener('keydown', on, true) };
        setTimeout(() => { if (waiting && waiting.b === b) stopWait(); }, 6000);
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
    input.poll = () => { poll(); try { assist(); } catch (e) { P.assistLast = null; } };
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
    refresh();
    return P;
}
