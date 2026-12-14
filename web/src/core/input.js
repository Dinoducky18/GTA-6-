// Keyboard, mouse and gamepad, folded into one set of controls.
//
// Round 12 (controller): every button of the pad and every key can be moved to another
// in Settings, Controller (ui/padui.js). Moving is a swap: the game's code keeps reading
// its own names ('KeyE', button 2 ...), and a table between the device and those names
// says which physical key or button now stands for each (keyPhys / padPerm). So nothing
// else in the game changes when a player rebinds, and two actions never share a button.
//   input.layout              'xbox' or 'ps': the pad in hand (from its name; the setting overrides)
//   input.lastDevice          'keyboard' or 'gamepad': what was used last (the prompts follow it)
//   input.rumble(strong, weak, ms)   vibration where the browser and pad have it
//   input.bindPad(action, button) / input.bindKey(action, code) / input.resetBinds()
//   input.photo               the photo mode's controls this frame (see PHOTO below)
//   input.padRaw              the pad's buttons and sticks as read this frame, after rebinding

const EDGE_KEYS = {
    KeyF: 'enter', Enter: 'enter', KeyC: 'camera', KeyH: 'horn', KeyL: 'lights', KeyR: 'reset', Escape: 'pause', KeyP: 'pause',
    KeyM: 'map', Comma: 'radioPrev', Period: 'radioNext', F1: 'fps', F3: 'graph', KeyE: 'start', KeyY: 'later', Space: 'space',
    KeyT: 'phone',                         // the phone (game/phone.js); an hour earlier / later moved to [ and ] (Y still works)
    BracketLeft: 'earlier', BracketRight: 'later',
    KeyB: 'lookBack', KeyX: 'cancel',
    Digit1: 'slot1', Digit2: 'slot2', Digit3: 'slot3', Digit4: 'slot4', Digit5: 'slot5', Digit6: 'slot6', Digit7: 'slot7', Digit8: 'slot8', Digit9: 'slot9',
    KeyV: 'fireMode',
    Digit0: 'slot10', Minus: 'slot11',     // melee weapons, tools
    KeyG: 'act2',                          // the second thing on offer: force the door, threaten, light it
    KeyU: 'surrender', KeyJ: 'record', KeyK: 'greet',
    KeyN: 'throw',                         // a hand grenade (game/explosives.js)
    KeyO: 'missions',                      // the mission list (game/missions/screens.js)
    KeyI: 'detonate',                      // the remote: C-4 and sticky bombs go off (game/ordnance.js)
};

// ---------------------------------------------------------------- round 12: the pad's buttons
// (standard mapping) and what the two families of pad call them
export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, HOME: 16 };
export const PAD_LABELS = {
    xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Xbox'],
    ps: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS'],
};
// The pad's actions that can be moved, each on its default button (the triggers and the
// sticks stay where they are: they are analogue).
export const PAD_ACTIONS = [
    { id: 'jump', btn: BTN.A, label: 'Jump; handbrake' },
    { id: 'camera', btn: BTN.B, label: 'Camera (tap); give up, swim down (hold)' },
    { id: 'start', btn: BTN.X, label: 'Use, talk, buy (E)' },
    { id: 'enter', btn: BTN.Y, label: 'Get in or out (F)' },
    { id: 'wheel', btn: BTN.LB, label: 'Weapon wheel (hold)' },
    { id: 'act2', btn: BTN.RB, label: 'Second action (G); handbrake' },
    { id: 'map', btn: BTN.BACK, label: 'Map (tap); character wheel (hold)' },
    { id: 'pause', btn: BTN.START, label: 'Pause menu' },
    { id: 'run', btn: BTN.LS, label: 'Run; in a car: look back' },
    { id: 'horn', btn: BTN.RS, label: 'Horn; crew orders on a job (hold)' },
    { id: 'phone', btn: BTN.UP, label: 'Lights, fire mode (tap); phone (hold)' },
    { id: 'reset', btn: BTN.DOWN, label: 'Reload, reset the car (tap); detonate (hold)' },
    { id: 'prev', btn: BTN.LEFT, label: 'Previous weapon or station (tap); grenade (hold)' },
    { id: 'next', btn: BTN.RIGHT, label: 'Next weapon or station (tap); minimap zoom (hold)' },
];
// The keys that can be moved: [action, the game's own key, what it does]
export const KEY_ACTIONS = [
    ['forward', 'KeyW', 'Forward, accelerate'], ['back', 'KeyS', 'Back, brake'], ['left', 'KeyA', 'Left, steer left'], ['right', 'KeyD', 'Right, steer right'],
    ['run', 'ShiftLeft', 'Run'], ['jump', 'Space', 'Jump, handbrake'], ['enter', 'KeyF', 'Get in or out'], ['start', 'KeyE', 'Use, talk, buy'],
    ['act2', 'KeyG', 'Second action'], ['camera', 'KeyC', 'Camera'], ['lookBack', 'KeyB', 'Look back'], ['horn', 'KeyH', 'Horn'], ['lights', 'KeyL', 'Lights'],
    ['reset', 'KeyR', 'Reload, reset the car'], ['map', 'KeyM', 'Map'], ['phone', 'KeyT', 'Phone'], ['cancel', 'KeyX', 'Give up, clear the waypoint'],
    ['throw', 'KeyN', 'Grenade, minimap zoom'], ['wheel', 'Tab', 'Weapon wheel'], ['charWheel', 'KeyZ', 'Character wheel'], ['fireMode', 'KeyV', 'Fire mode'],
    ['surrender', 'KeyU', 'Hands up'], ['missions', 'KeyO', 'Missions'], ['detonate', 'KeyI', 'Detonate'], ['record', 'KeyJ', 'Criminal record'], ['greet', 'KeyK', 'Greet'],
    ['pause2', 'KeyP', 'Pause menu (second key)'], ['radioPrev', 'Comma', 'Previous radio station'], ['radioNext', 'Period', 'Next radio station'],
    ['earlier', 'BracketLeft', 'An hour earlier'], ['later', 'BracketRight', 'An hour later'], ['swimDown', 'ControlLeft', 'Swim down'],
    ['yawLeft', 'KeyQ', 'Rudder left (flying)'], ['fps', 'F1', 'Frame counter'], ['graph', 'F3', 'Frame-time graph'],
];
// Keys that are never given to an action: Esc always pauses and goes back (so the menus can always be
// reached and left), and the browser's own keys.
export const KEYS_FIXED = ['Escape', 'F2', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'ContextMenu', 'PrintScreen'];
// Every action of the game with its key and its pad button, in the four groups of the binding screen
// (ui/padui.js) and of the Controls screen.
//   key   the game's own key code (one of KEY_ACTIONS: can be moved); keyFix: a text for what cannot move
//   btn   the game's own pad button (can be moved; hold 1: a long press, 0: a tap or a press); padFix: a text
//   menu  1: with the pad it is in the pause menu's "More actions" list
// Two actions on one button move together: the pad's buttons are swapped, never doubled.
const ACT = (id, g, label, key, btn, o) => ({ id, g, label, key: key || null, btn: btn === undefined ? null : btn, hold: 0, ...(o || {}) });
export const GROUPS = [['foot', 'On foot'], ['veh', 'Vehicles'], ['air', 'Aircraft and boats'], ['menu', 'Menus and phone']];
export const ACTIONS = [
    ACT('forward', 'foot', 'Walk forward', 'KeyW', null, { padFix: 'Left stick' }), ACT('back', 'foot', 'Walk back', 'KeyS', null, { padFix: 'Left stick' }),
    ACT('left', 'foot', 'Walk left', 'KeyA', null, { padFix: 'Left stick' }), ACT('right', 'foot', 'Walk right', 'KeyD', null, { padFix: 'Left stick' }),
    ACT('look', 'foot', 'Look round', null, null, { keyFix: 'Mouse', padFix: 'Right stick' }),
    ACT('run', 'foot', 'Run', 'ShiftLeft', 10), ACT('jump', 'foot', 'Jump', 'Space', 0),
    ACT('swimDown', 'foot', 'Swim under (hold; let go to come up)', 'ControlLeft', 1, { hold: 1 }),
    ACT('aim', 'foot', 'Aim', null, null, { keyFix: 'Right mouse', padFix: 'LT' }), ACT('fire', 'foot', 'Fire; hit, shove', null, null, { keyFix: 'Left mouse', padFix: 'RT' }),
    ACT('reload', 'foot', 'Reload', 'KeyR', 13), ACT('wheel', 'foot', 'Weapon wheel (hold)', 'Tab', 4, { hold: 1 }),
    ACT('weaponNext', 'foot', 'Next weapon', null, 15, { keyFix: 'Mouse wheel' }), ACT('weaponPrev', 'foot', 'Previous weapon', null, 14, { keyFix: 'Mouse wheel' }),
    ACT('slots', 'foot', 'Weapon class', null, null, { keyFix: '1 to 9, 0, -', padFix: 'Weapon wheel' }),
    ACT('fireMode', 'foot', 'Fire mode', 'KeyV', 12), ACT('throw', 'foot', 'Grenade', 'KeyN', 14, { hold: 1 }), ACT('detonate', 'foot', 'Detonate', 'KeyI', 13, { hold: 1 }),
    ACT('start', 'foot', 'Use, talk, buy', 'KeyE', 2), ACT('act2', 'foot', 'Second action', 'KeyG', 5), ACT('enter', 'foot', 'Get in or out', 'KeyF', 3),
    ACT('surrender', 'foot', 'Hands up', 'KeyU', null, { padFix: 'LS + RS', menu: 1 }), ACT('greet', 'foot', 'Greet', 'KeyK', null, { menu: 1 }),
    ACT('camera', 'foot', 'Camera', 'KeyC', 1), ACT('cancel', 'foot', 'Give up; clear the waypoint', 'KeyX', 1, { hold: 1 }),
    ACT('charWheel', 'foot', 'Character wheel (hold)', 'KeyZ', 8, { hold: 1 }), ACT('orders', 'foot', 'Crew orders on a job (hold)', null, 11, { keyFix: '` (left of 1)', hold: 1 }),
    ACT('zoom', 'foot', 'Minimap zoom', 'KeyN', 15, { hold: 1 }),
    ACT('accel', 'veh', 'Accelerate', 'KeyW', null, { padFix: 'RT' }), ACT('brake', 'veh', 'Brake, reverse', 'KeyS', null, { padFix: 'LT' }),
    ACT('steerL', 'veh', 'Steer left', 'KeyA', null, { padFix: 'Left stick' }), ACT('steerR', 'veh', 'Steer right', 'KeyD', null, { padFix: 'Left stick' }),
    ACT('handbrake', 'veh', 'Handbrake', 'Space', 0), ACT('handbrake2', 'veh', 'Handbrake (second button)', null, 5, { keyFix: '' }),
    ACT('horn', 'veh', 'Horn', 'KeyH', 11), ACT('lights', 'veh', 'Lights', 'KeyL', 12), ACT('lookBack', 'veh', 'Look back', 'KeyB', 10),
    ACT('vcamera', 'veh', 'Camera', 'KeyC', 1), ACT('radioNext', 'veh', 'Next radio station', 'Period', 15), ACT('radioPrev', 'veh', 'Previous radio station', 'Comma', 14),
    ACT('reset', 'veh', 'Back onto the road', 'KeyR', 13), ACT('exit', 'veh', 'Get out', 'KeyF', 3), ACT('vstart', 'veh', 'Start a race or a shift, open a garage', 'KeyE', 2),
    ACT('thrUp', 'air', 'Throttle up; helicopter: climb', 'KeyW', null, { padFix: 'RT' }), ACT('thrDown', 'air', 'Throttle down; helicopter: sink', 'KeyS', null, { padFix: 'LT' }),
    ACT('pitch', 'air', 'Nose down, nose up', null, null, { keyFix: 'Up, Down', padFix: 'Left stick' }), ACT('roll', 'air', 'Roll left, right', null, null, { keyFix: 'A D, Left Right', padFix: 'Left stick' }),
    ACT('yawLeft', 'air', 'Rudder left', 'KeyQ', 4), ACT('yawRight', 'air', 'Rudder right', 'KeyE', 5),
    ACT('boat', 'air', 'Boats, jet skis, quad bikes', null, null, { keyFix: 'as a car', padFix: 'as a car' }),
    ACT('pause', 'menu', 'Pause menu; back', null, 9, { keyFix: 'Esc' }), ACT('pause2', 'menu', 'Pause menu (second key)', 'KeyP', null, { padFix: '' }),
    ACT('map', 'menu', 'Map', 'KeyM', 8), ACT('phone', 'menu', 'Phone', 'KeyT', 12, { hold: 1 }),
    ACT('missions', 'menu', 'Mission list', 'KeyO', null, { menu: 1 }), ACT('record', 'menu', 'Criminal record', 'KeyJ', null, { menu: 1 }),
    ACT('earlier', 'menu', 'An hour earlier', 'BracketLeft', null, { menu: 1 }), ACT('later', 'menu', 'An hour later', 'BracketRight', null, { menu: 1 }),
    ACT('photo', 'menu', 'Photo mode', null, null, { keyFix: 'F2', menu: 1 }), ACT('fps', 'menu', 'Frame counter', 'F1', null, { menu: 1 }), ACT('graph', 'menu', 'Frame-time graph', 'F3', null, { menu: 1 }),
    ACT('mmove', 'menu', 'Menus, phone: move', null, null, { keyFix: 'Arrows', padFix: 'D-pad, left stick' }), ACT('mok', 'menu', 'Menus, phone: choose', null, null, { keyFix: 'Enter', padFix: 'A' }),
    ACT('mback', 'menu', 'Menus: back', null, null, { keyFix: 'Esc', padFix: 'B' }), ACT('pback', 'menu', 'Phone: back', null, null, { keyFix: 'Backspace', padFix: 'B' }),
    ACT('mtab', 'menu', 'Menus: next tab', null, null, { keyFix: 'Left, Right on a tab', padFix: 'LB, RB' }),
    ACT('mapzoom', 'menu', 'Map: zoom', null, null, { keyFix: '+ and -, mouse wheel', padFix: 'RT, LT' }), ACT('mapset', 'menu', 'Map: set or clear a waypoint', null, null, { keyFix: 'Enter, click', padFix: 'A' }),
];
// The actions the pad reaches from the pause menu's "More actions" list (they have no button of their own).
export const MENU_ACTIONS = ACTIONS.filter((a) => a.menu);
// The photo mode's controls (game/photomode.js reads input.photo every frame):
//   moveX, moveY        -1..1  fly sideways / forwards        (W A S D; left stick)
//   moveUp              -1..1  up and down                     (E / Q; RT / LT)
//   lookX, lookY        radians this frame                     (mouse; right stick)
//   roll                -1..1  tilt the horizon                (Z / C; LB / RB)
//   zoom                -1..1  narrower / wider lens           (mouse wheel, + / -; d-pad up / down)
//   fast                0 or 1 move faster                     (Shift; L3)
//   edges, true for the one frame they are pressed:
//   shutter (Enter, Space; A), exit (Esc; B), hideUi (H; Y), reset (R; X), nextFilter (]; d-pad right), prevFilter ([; d-pad left), focus (F; R3)
export const PHOTO_KEYS = { shutter: ['Enter', 'Space'], exit: ['Escape'], hideUi: ['KeyH'], reset: ['KeyR'], nextFilter: ['BracketRight'], prevFilter: ['BracketLeft'], focus: ['KeyF'] };
export const PHOTO_PAD = { shutter: BTN.A, exit: BTN.B, hideUi: BTN.Y, reset: BTN.X, nextFilter: BTN.RIGHT, prevFilter: BTN.LEFT, focus: BTN.RS };
const IDENT = () => Array.from({ length: 17 }, (_, i) => i);

export class Input {
    constructor(canvas) {
        this.canvas = canvas;
        this.keys = new Set();
        this.edges = new Set();
        this.mouseDX = 0; this.mouseDY = 0;
        this.mouseDown = false;
        this.buttons = 0;            // mouse buttons held on the game: 1 left, 2 right
        this.fireBlocked = false;    // the click that captured the mouse does not fire
        this.lockFailed = false;
        this.rawDX = 0; this.rawDY = 0;   // mouse movement whether captured or not (the weapon wheel)
        this.locked = false;
        this.enabled = true;
        this.gp = null;
        this.gpPrev = [];
        this.sensitivity = 1;
        this.invertY = false;
        this.lastDevice = 'keyboard';
        // round 12: rebinding (see the top of the file), the pad's family, vibration, photo mode
        this.padPerm = IDENT();          // the game's button i is the pad's button padPerm[i]
        this.keyPhys = {};               // a physical key code -> the game's key code it stands for
        this.keyShown = {};              // the game's key code -> the physical key that stands for it
        this.layout = 'xbox'; this.padId = '';
        this.settings = null;            // the game's settings (ui/padui.js): layout, vibration, dead zone, look speed
        this.ctx = null;                 // () => the game's mode ('foot', 'drive' ...) for the pad's look-back
        this.phoneOpen = null;           // () => true while the phone is out (ui/padui.js)
        this.padKeys = new Set();        // keys the pad holds down for the game (E held, B to look back, N, Ctrl)
        this.lastRumble = null; this.rumbleAt = 0;
        this.padRaw = { buttons: new Float32Array(17), axes: new Float32Array(4), id: '', connected: false };
        this.hold = {};
        this.photo = { moveX: 0, moveY: 0, moveUp: 0, lookX: 0, lookY: 0, roll: 0, zoom: 0, fast: 0, shutter: false, exit: false, hideUi: false, reset: false, nextFilter: false, prevFilter: false, focus: false };
        this.onDevice = null;            // called when the device in use changes (the prompts)
        this.photoPrevK = {}; this.photoPrevP = {};
        this.state = {
            throttle: 0, brake: 0, steer: 0, handbrake: 0, moveX: 0, moveY: 0, run: 0, jump: 0,
            lookX: 0, lookY: 0, pitch: 0, roll: 0, yaw: 0, horn: 0, up: 0, down: 0,
            fire: 0, aim: 0, wheel: 0, pickX: 0, pickY: 0, stick: 0, charWheel: 0,
        };
        window.addEventListener('keydown', (e) => {
            if (this.capturing) return;                 // (Settings is waiting for a key to bind)
            const code = this.keyPhys[e.code] || e.code;
            if (e.repeat) { if ((EDGE_KEYS[code] && code !== 'Space') || code === 'Tab') e.preventDefault(); return; }
            this.setDevice('keyboard');
            this.keys.add(code);
            this.physDown.add(e.code);
            const a = EDGE_KEYS[code];
            if (a) this.edges.add(a);
            if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'F3', 'Tab'].includes(code)) e.preventDefault();
        });
        this.physDown = new Set();
        window.addEventListener('keyup', (e) => { this.keys.delete(this.keyPhys[e.code] || e.code); this.physDown.delete(e.code); });
        window.addEventListener('blur', () => { this.keys.clear(); this.physDown.clear(); this.buttons = 0; this.mouseDown = false; });
        canvas.addEventListener('mousedown', (e) => {
            this.mouseDown = true;
            this.setDevice('keyboard');
            if (e.button === 0) this.buttons |= 1; else if (e.button === 2) this.buttons |= 2;
            // (not while a wheel is open with a free cursor: that click picks on the wheel)
            if (this.wantLock && !this.locked && !this.holdLock && canvas.requestPointerLock) {
                // this click captures the mouse: it must not also fire a shot (unless
                // the browser cannot capture the mouse at all)
                if (e.button === 0 && !this.lockFailed) this.fireBlocked = true;
                // (refused: this click still does not fire; the next one will, until a capture works again)
                try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { this.lockFailed = true; }); } catch (err) { this.lockFailed = true; }
            }
            e.preventDefault();
        });
        window.addEventListener('mouseup', (e) => {
            this.mouseDown = false;
            if (e.button === 0) { this.buttons &= ~1; this.fireBlocked = false; } else if (e.button === 2) this.buttons &= ~2;
        });
        this.mouseX = -1; this.mouseY = -1;
        this.holdLock = false;                   // true while the weapon wheel is open: a click does not capture the mouse      // where the free (unlocked) cursor is, in page pixels
        window.addEventListener('mousemove', (e) => {
            this.mouseX = e.clientX; this.mouseY = e.clientY;
            // (a real move of the mouse, not a tremble, brings the keyboard's prompts back)
            if (this.lastDevice !== 'keyboard' && Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) > 6) this.setDevice('keyboard');
            this.rawDX += e.movementX || 0;
            this.rawDY += e.movementY || 0;
            // (look: with the mouse captured, while a button is held, or, when the capture is
            // not there in play, with the plain mouse: walking then still follows the view)
            if (this.locked || this.mouseDown || (this.wantLock && !this.holdLock)) {
                this.mouseDX += e.movementX || 0;
                this.mouseDY += e.movementY || 0;
            }
        });
        // The mouse wheel: one notch is one step. A trackpad swipe or a free-spinning wheel
        // is a stream of small events: the first steps at once, then one step for every 100
        // pixels scrolled and at most one every 150 ms. Sideways scrolling is nothing.
        this.wheelAt = -1e9; this.wheelStepAt = -1e9; this.wheelAcc = 0; this.wheelDir = 0;
        // (on the window: while the weapon wheel is open the cursor may be over the wheel's
        // picture or the HUD rather than the game's canvas, and the scroll still belongs to it)
        window.addEventListener('wheel', (e) => {
            if (e.target !== canvas && !this.holdLock) return;
            e.preventDefault();
            const dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1);
            if (!dy) return;
            const now = performance.now(), dir = dy > 0 ? 1 : -1;
            let stepNow = false;
            if (now - this.wheelAt > 200 || dir !== this.wheelDir) { stepNow = true; this.wheelAcc = 0; }      // a new gesture
            else {
                this.wheelAcc = Math.min(200, this.wheelAcc + Math.abs(dy));
                if (this.wheelAcc >= 100 && now - this.wheelStepAt >= 150) { this.wheelAcc -= 100; stepNow = true; }
            }
            this.wheelAt = now; this.wheelDir = dir;
            if (stepNow) { this.wheelStepAt = now; this.edges.add(dir > 0 ? 'weaponNext' : 'weaponPrev'); }
        }, { passive: false });
        // (a capture the game asked for by itself that is refused says nothing about clicks: capture())
        document.addEventListener('pointerlockerror', () => { if (this.asked > 0) { this.asked--; return; } this.lockFailed = true; });
        document.addEventListener('pointerlockchange', () => {
            const was = this.locked;
            this.locked = document.pointerLockElement === canvas;
            this.asked = 0;
            if (this.locked) this.lockFailed = false;      // the mouse can be captured after all
            // lost without the game asking (the player pressed Esc, or switched windows)
            if (was && !this.locked && !this.releasing && this.onLockLost) this.onLockLost();
            this.releasing = false;
        });
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        this.canvas = canvas;
        window.addEventListener('gamepadconnected', (e) => { this.setDevice('gamepad'); if (e && e.gamepad) this.padId = e.gamepad.id || ''; });
        this.wantLock = false;
    }

    // Capture the mouse now (from the click on Play, Continue or Resume: the browser allows
    // it only right after a click; refused, the plain mouse still turns the view).
    capture() {
        const c = this.canvas;
        if (!c || this.locked || !c.requestPointerLock || this.holdLock) return;
        // (counted: Resume and the frame that comes back into play may both ask, and each refusal is one event)
        this.asked = (this.asked || 0) + 1;
        try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { this.asked--; /* refused: the plain mouse turns the view */ }
    }

    releaseLock() {
        try {
            if (document.pointerLockElement) { this.releasing = true; document.exitPointerLock(); }
        } catch (e) { this.releasing = false; }
    }

    // Nothing held over from before a menu: no shot when the game comes back.
    // (the state already polled this frame is cleared too)
    clearButtons() {
        this.buttons = 0; this.mouseDown = false; this.fireBlocked = false; this.rawDX = 0; this.rawDY = 0;
        this.state.fire = 0; this.state.aim = 0;
    }

    down(code) { return this.keys.has(code) || this.padKeys.has(code); }
    pressed(action) { return this.edges.has(action); }
    consume(action) { const had = this.edges.has(action); this.edges.delete(action); return had; }

    // ---------------------------------------------------------------- round 12
    setDevice(d) {
        if (this.lastDevice === d) return;
        this.lastDevice = d;
        if (this.onDevice) { try { this.onDevice(d); } catch (e) { /* the prompts are not the game */ } }
    }
    // The pad's family: the setting, else its name (Sony's vendor id 054c, DualShock, DualSense).
    detectLayout(id) {
        const set = this.settings && this.settings.padLayout;
        if (set === 'xbox' || set === 'ps') return set;
        const n = id || '';
        if (/xbox|045e|xinput/i.test(n)) return 'xbox';
        return /054c|playstation|dualsense|dualshock|ps[345]|^wireless controller/i.test(n) ? 'ps' : 'xbox';
    }
    // Rebinding (swaps). A binding is saved in the settings as the game's button -> the pad's
    // button (settings.padBinds) and the game's key -> the physical key (settings.keyBinds).
    applyBinds(s = this.settings) {
        const perm = IDENT();
        const pb = s && s.padBinds && typeof s.padBinds === 'object' ? s.padBinds : {};
        for (const [lg, ph] of Object.entries(pb)) { const L = Number(lg), P = Number(ph); if (L >= 0 && L < 17 && P >= 0 && P < 17) perm[L] = P; }
        // (only a true permutation is used: a saved table that is not one is ignored)
        if (new Set(perm).size === 17) this.padPerm = perm; else this.padPerm = IDENT();
        const kb = s && s.keyBinds && typeof s.keyBinds === 'object' ? s.keyBinds : {};
        const phys = {}, shown = {};
        for (const [own, ph] of Object.entries(kb)) {
            if (typeof ph !== 'string' || !ph || own === ph) continue;
            phys[ph] = own; shown[own] = ph;
        }
        // the key that was moved away from stands for what the new one did (a swap)
        for (const [own, ph] of Object.entries(shown)) if (!(own in phys)) { phys[own] = ph; if (!shown[ph]) shown[ph] = own; }
        this.keyPhys = phys; this.keyShown = shown;
        this.bindKey_ = JSON.stringify(pb) + JSON.stringify(kb);
    }
    // the pad's button that does what the game calls button i
    padButtonOf(i) { return this.padPerm[i] ?? i; }
    // the physical key that does what the game calls `code`
    keyOf(code) { return this.keyShown[code] || code; }
    // An action asked for from a menu (the pad's "More actions"): acted on in the first frame of play.
    inject(action) { (this.pending || (this.pending = [])).push(action); }
    // (action: one of PAD_ACTIONS, one of ACTIONS that has a button, or the game's own button number;
    // the triggers stay where they are: they are analogue)
    bindPad(action, phys) {
        const A = typeof action === 'number' ? { btn: action } : PAD_ACTIONS.find((a) => a.id === action) || ACTIONS.find((a) => a.id === action && a.btn !== null);
        if (!A || !this.settings || !(phys >= 0 && phys < 16) || phys === 6 || phys === 7 || A.btn === 6 || A.btn === 7) return false;
        const perm = this.padPerm.slice(), L = A.btn, other = perm.indexOf(phys);
        if (other >= 0) perm[other] = perm[L];
        perm[L] = phys;
        const pb = {};
        perm.forEach((p, i) => { if (p !== i) pb[i] = p; });
        this.settings.padBinds = pb;
        this.applyBinds();
        return true;
    }
    bindKey(action, phys) {
        const A = KEY_ACTIONS.find((a) => a[0] === action);
        if (!A || !this.settings || typeof phys !== 'string' || !phys || KEYS_FIXED.includes(phys)) return false;
        const own = A[1];
        const kb = { ...(this.settings.keyBinds || {}) };
        // a key that already stands for another of the game's keys gives that one this one's old key
        for (const [o, p] of Object.entries(kb)) if (p === phys && o !== own) delete kb[o];
        const before = this.keyOf(own);
        const taken = Object.entries(this.keyShown).find(([o, p]) => p === phys && o !== own);
        if (phys === own) delete kb[own]; else kb[own] = phys;
        if (taken) kb[taken[0]] = before; else if (!kb[phys] && phys !== own && KEY_ACTIONS.some((k) => k[1] === phys)) kb[phys] = before;
        for (const [o, p] of Object.entries(kb)) if (o === p) delete kb[o];
        this.settings.keyBinds = kb;
        this.applyBinds();
        return true;
    }
    resetBinds(which = 'all') {
        if (!this.settings) return;
        if (which !== 'keys') this.settings.padBinds = {};
        if (which !== 'pad') this.settings.keyBinds = {};
        this.applyBinds();
    }
    // Vibration (strong and weak motors 0..1, for ms), if the browser and pad have it and
    // the setting allows. A request inside 60 ms of a stronger one is dropped.
    rumble(strong = 0.5, weak = 0.5, ms = 120) {
        const s = this.settings;
        if (s && s.rumble === false) return false;
        const k = s && Number.isFinite(s.rumbleStrength) ? s.rumbleStrength : 1;
        strong = Math.min(1, Math.max(0, strong * k)); weak = Math.min(1, Math.max(0, weak * k));
        if (strong + weak < 0.02) return false;
        const now = performance.now();
        if (this.lastRumble && now - this.rumbleAt < 60 && strong + weak <= this.lastRumble.strong + this.lastRumble.weak) return false;
        this.lastRumble = { strong, weak, ms, at: now }; this.rumbleAt = now;
        const gp = this.gp;
        if (!gp || this.lastDevice !== 'gamepad') return false;
        try {
            const va = gp.vibrationActuator;
            if (va && va.playEffect) { const p = va.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak }); if (p && p.catch) p.catch(() => {}); return true; }
            const h = gp.hapticActuators && gp.hapticActuators[0];
            if (h && h.pulse) { const p = h.pulse(Math.max(strong, weak), ms); if (p && p.catch) p.catch(() => {}); return true; }
        } catch (e) { /* no motor: nothing */ }
        return false;
    }
    // tap or hold of the game's button i (true while held): calls tap() on a short press's
    // release and long() once when held past ms
    tapHold(name, down, ms, tap, long, now) {
        // (a press read on one frame only is always a tap, however long that frame took)
        const h = this.hold[name] || (this.hold[name] = { at: 0, long: false, polls: 0 });
        if (down) { if (!h.at) { h.at = now; h.polls = 0; } h.polls++; if (!h.long && h.polls > 1 && now - h.at > ms) { h.long = true; if (long) long(); this.setDevice('gamepad'); } }
        else { if (h.at && !h.long && tap) { tap(); this.setDevice('gamepad'); } h.at = 0; h.long = false; h.polls = 0; }
        return h.long;
    }

    // Called once per frame before the game reads the state.
    poll() {
        const k = (c) => (this.keys.has(c) ? 1 : 0);
        const s = this.state;
        const up = Math.max(k('KeyW'), k('ArrowUp')), dn = Math.max(k('KeyS'), k('ArrowDown'));
        const lf = Math.max(k('KeyA'), k('ArrowLeft')), rt = Math.max(k('KeyD'), k('ArrowRight'));
        s.throttle = up; s.brake = dn; s.steer = rt - lf;
        s.handbrake = k('Space');
        s.moveX = Math.max(k('KeyD'), k('ArrowRight')) - Math.max(k('KeyA'), k('ArrowLeft'));
        s.moveY = Math.max(k('KeyW'), k('ArrowUp')) - Math.max(k('KeyS'), k('ArrowDown'));
        s.run = Math.max(k('ShiftLeft'), k('ShiftRight'));
        s.jump = k('Space');
        s.horn = k('KeyH');
        // flying: W/S throttle, arrows pitch (up arrow = nose down), A/D roll, Q/E yaw
        s.pitch = k('ArrowDown') - k('ArrowUp');
        s.roll = rt - lf;
        s.yaw = k('KeyE') - k('KeyQ');
        s.up = k('KeyW'); s.down = k('KeyS');
        // (sbs-hd-vehicles) a helicopter: the arrows are the cyclic (pitch and roll), A and D (and Q, E) the pedals
        s.heliRoll = k('ArrowRight') - k('ArrowLeft');
        s.heliYaw = k('KeyD') - k('KeyA') + k('KeyE') - k('KeyQ');
        const sens = 0.0024 * this.sensitivity;
        s.lookX = this.mouseDX * sens;
        s.lookY = this.mouseDY * sens * (this.invertY ? -1 : 1);
        this.mouseDX = 0; this.mouseDY = 0;
        // weapons (on foot): left mouse fires, right mouse aims, Tab or Q holds the wheel
        s.fire = (this.buttons & 1) && !this.fireBlocked ? 1 : 0;
        s.aim = this.buttons & 2 ? 1 : 0;
        s.wheel = Math.max(k('Tab'), k('KeyQ'));
        s.charWheel = k('KeyZ');           // the character wheel (game/charwheel.js)
        s.pickX = this.rawDX; s.pickY = this.rawDY; s.stick = 0;
        // (the weapon wheel follows the free cursor when the mouse is not locked to the game)
        s.cursorX = this.locked ? -1 : this.mouseX; s.cursorY = this.locked ? -1 : this.mouseY;
        s.click = this.buttons & 1 ? 1 : 0;
        this.rawDX = 0; this.rawDY = 0;
        this.pollGamepad(s);
        if (this.pending && this.pending.length && (!this.playing || this.playing())) { for (const a of this.pending) this.edges.add(a); this.pending.length = 0; }
    }

    pollGamepad(s) {
        let pads = [];
        try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
        // (round 30 fix) a real game pad ('standard' layout) first; other devices Windows reports as pads (wheels, tablets'
        // motion sensors, drawing tablets, virtual pads) only when no standard pad is there
        let gp = null;
        for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
        if (!gp) for (const p of pads) if (p && p.connected) { gp = p; break; }
        this.gp = gp;
        if (this.settings && this.bindKey_ !== JSON.stringify(this.settings.padBinds || {}) + JSON.stringify(this.settings.keyBinds || {})) this.applyBinds();
        const R = this.padRaw;
        R.connected = !!gp;
        this.padKeys.clear();
        this.photoFrame(s, null);
        if (!gp) { R.buttons.fill(0); R.axes.fill(0); return; }
        if (gp.id !== R.id) { R.id = gp.id; this.padId = gp.id; }
        // (round 30 fix: "the car reverses and the camera looks back with nothing pressed") a button or stick counts only once
        // it has been seen at rest since this pad appeared: a device that reports a button held or a stick pushed all the
        // time (its rest is not 0, or a non-standard layout puts a stuck input on LT or L3) is ignored there, not driven by
        const restKey = gp.id + '|' + gp.index;
        if (!this.padRest || this.padRest.key !== restKey) this.padRest = { key: restKey, b: new Uint8Array(32), a: new Uint8Array(16) };
        const rest = this.padRest;
        this.layout = this.detectLayout(gp.id);
        const set = this.settings || {};
        const dz = Number.isFinite(set.deadzone) ? set.deadzone : 0.15, look = Number.isFinite(set.padLook) ? set.padLook : 1, inv = set.padInvert ? -1 : 1;
        const ax = (i) => { const v = gp.axes[i] || 0; if (Math.abs(v) < dz) { rest.a[i] = 1; return 0; } return rest.a[i] ? (v - Math.sign(v) * dz) / (1 - dz) : 0; };
        const perm = this.padPerm;
        const raw = (i) => { const b = gp.buttons[i], v = b ? (typeof b === 'object' ? (b.pressed ? Math.max(b.value, 0.5) : b.value) : b) : 0; if (v < 0.1) { rest.b[i] = 1; return 0; } return rest.b[i] ? v : 0; };
        // the game's button i, wherever the player has put it (the triggers are never moved)
        const bt = (i) => raw(perm[i] ?? i);
        for (let i = 0; i < 17; i++) R.buttons[i] = bt(i);
        // (Settings, Controller: the sticks can change places, and the look can be turned round on either axis)
        const sw = set.padSwap === true, invX = set.padInvertX ? -1 : 1;
        const lx = ax(sw ? 2 : 0), ly = ax(sw ? 3 : 1), rx = ax(sw ? 0 : 2), ry = ax(sw ? 1 : 3);
        R.axes[0] = lx; R.axes[1] = ly; R.axes[2] = rx; R.axes[3] = ry;
        const rtv = bt(7), ltv = bt(6);
        let used = Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) + rtv + ltv > 0.1;
        for (let i = 0; i < 17 && !used; i++) if (i !== 6 && i !== 7 && R.buttons[i] > 0.5) used = true;
        if (used) this.setDevice('gamepad');
        const now = performance.now();
        const mode = this.ctx ? this.ctx() : '';
        const driving = mode === 'drive';
        if (this.lastDevice === 'gamepad') {
            s.throttle = Math.max(s.throttle, rtv);
            s.brake = Math.max(s.brake, ltv);
            if (Math.abs(lx) > Math.abs(s.steer)) s.steer = lx;
            if (Math.abs(lx) > 0) { s.moveX = lx; s.roll = lx; }
            if (Math.abs(ly) > 0) { s.moveY = -ly; s.pitch = ly; }
            s.handbrake = Math.max(s.handbrake, bt(0), bt(5));
            s.jump = Math.max(s.jump, bt(0));
            // L3: run on foot; in a car it looks back (B on the keyboard)
            if (driving) { if (bt(10) > 0.5) this.padKeys.add('KeyB'); }
            else s.run = Math.max(s.run, bt(10) || (Math.hypot(lx, ly) > 0.9 ? 1 : 0));
            s.lookX += rx * 0.045 * this.sensitivity * look * invX;
            s.lookY += ry * 0.035 * this.sensitivity * look * (this.invertY ? -1 : 1) * inv;
            s.up = Math.max(s.up, rtv); s.down = Math.max(s.down, ltv);
            s.yaw += bt(5) - bt(4);
            // (sbs-hd-vehicles: the left stick is the helicopter's cyclic, LB and RB its pedals, the triggers its collective)
            if (Math.abs(lx) > 0) s.heliRoll = lx;
            s.heliYaw += bt(5) - bt(4);
            s.horn = Math.max(s.horn, bt(11));
            // weapons: LT aims, RT fires, LB holds the wheel and the right stick picks
            s.aim = Math.max(s.aim, ltv > 0.3 ? 1 : 0);
            s.fire = Math.max(s.fire, rtv > 0.3 ? 1 : 0);
            s.wheel = Math.max(s.wheel, bt(4) > 0.5 ? 1 : 0);
            if (Math.hypot(rx, ry) > 0.5) { s.pickX = rx; s.pickY = ry; s.stick = 1; }
            // X held is E held (holding a door, the minigames, a long interaction)
            if (bt(2) > 0.5) this.padKeys.add('KeyE');
        }
        // Back: a tap opens the map, held it is the character wheel (the right stick picks)
        if (this.tapHold('back', bt(8) > 0.5, 350, () => this.edges.add('map'), null, now)) s.charWheel = 1;
        if (bt(11) > 0.5 && bt(10) > 0.5 && !this.gpPrev.both) this.edges.add('surrender');      // both sticks pressed: hands up
        this.gpPrev.both = bt(11) > 0.5 && bt(10) > 0.5;
        // d-pad up: a tap is the lights (in a car) and the fire mode (on foot), held it takes the phone out (game/phone.js)
        this.tapHold('up', bt(12) > 0.5, 350, () => { this.edges.add('lights'); this.edges.add('fireMode'); }, () => this.edges.add('phone'), now);
        // d-pad down held: the remote (C-4, sticky bombs: game/ordnance.js); a press still reloads (below)
        // (in a vehicle the tap acts when let go, so that holding it for the remote does not also put the car back on the road)
        this.tapHold('down', bt(13) > 0.5, 450, driving ? () => this.edges.add('reset') : null, () => this.edges.add('detonate'), now);
        // B: a tap is the camera; held, give up what is under way (X on the keyboard), and
        // under water it is Ctrl (swim down) while held
        if (this.tapHold('b', bt(1) > 0.5, 450, () => this.edges.add('camera'), () => this.edges.add('cancel'), now) || (bt(1) > 0.5 && now - this.hold.b.at > 200)) this.padKeys.add('ControlLeft');
        // d-pad left and right: a tap the weapon (on foot) and the station (in a car); left
        // held is the grenade (N: pin out while held, thrown on release), right held the minimap's zoom
        // (not while the phone is out: it reads the d-pad itself, and a let-go would be one more step of its list)
        const phone = this.phoneOpen && this.phoneOpen();
        if (this.tapHold('left', bt(14) > 0.5, 350, phone ? null : () => { this.edges.add('radioPrev'); this.edges.add('weaponPrev'); }, phone ? null : () => this.edges.add('throw'), now) && !phone) this.padKeys.add('KeyN');
        this.tapHold('right', bt(15) > 0.5, 450, phone ? null : () => { this.edges.add('radioNext'); this.edges.add('weaponNext'); }, phone ? null : () => this.edges.add('mapZoom'), now);
        // (A is also Space where the game asks for a press of it: the venue games, a scene skipped)
        const map = { 3: 'enter', 2: 'start', 9: 'pause', 13: 'reset', 5: 'act2', 0: 'space' };
        for (const [i, a] of Object.entries(map)) {
            const on = bt(Number(i)) > 0.5;
            if (on && !this.gpPrev[i] && !(driving && a === 'reset')) { this.edges.add(a); this.setDevice('gamepad'); }
            this.gpPrev[i] = on;
        }
        this.photoFrame(s, R);
    }

    // The photo mode's controls for this frame (see PHOTO at the top), from the keys and, when given, the pad.
    photoFrame(s, R) {
        const P = this.photo, k = (c) => (this.keys.has(c) ? 1 : 0);
        if (!R) {
            P.moveX = k('KeyD') - k('KeyA'); P.moveY = k('KeyW') - k('KeyS'); P.moveUp = k('KeyE') - k('KeyQ');
            P.lookX = s.lookX; P.lookY = s.lookY; P.roll = k('KeyC') - k('KeyZ');
            P.zoom = (k('Equal') || k('NumpadAdd') ? 1 : 0) - (k('Minus') || k('NumpadSubtract') ? 1 : 0) + (this.edges.has('weaponPrev') ? 1 : 0) - (this.edges.has('weaponNext') ? 1 : 0);
            P.fast = Math.max(k('ShiftLeft'), k('ShiftRight'));
            for (const [e, list] of Object.entries(PHOTO_KEYS)) P[e] = list.some((c) => this.keys.has(c) && !this.photoPrevK[c]);
            for (const list of Object.values(PHOTO_KEYS)) for (const c of list) this.photoPrevK[c] = this.keys.has(c);
            return;
        }
        if (this.lastDevice !== 'gamepad') return;
        const b = R.buttons;
        if (R.axes[0] || R.axes[1]) { P.moveX = R.axes[0]; P.moveY = -R.axes[1]; }
        if (b[7] || b[6]) P.moveUp = b[7] - b[6];
        P.lookX = s.lookX; P.lookY = s.lookY;
        if (b[4] > 0.5 || b[5] > 0.5) P.roll = (b[5] > 0.5 ? 1 : 0) - (b[4] > 0.5 ? 1 : 0);
        if (b[12] > 0.5 || b[13] > 0.5) P.zoom = (b[12] > 0.5 ? 1 : 0) - (b[13] > 0.5 ? 1 : 0);
        if (b[10] > 0.5) P.fast = 1;
        for (const [e, i] of Object.entries(PHOTO_PAD)) { const on = b[i] > 0.5; if (on && !this.photoPrevP[i]) P[e] = true; }
        for (const i of Object.values(PHOTO_PAD)) this.photoPrevP[i] = b[i] > 0.5;
    }

    endFrame() { this.edges.clear(); }
}
