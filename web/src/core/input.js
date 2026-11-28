// Keyboard, mouse and gamepad, folded into one set of controls.

const EDGE_KEYS = {
    KeyF: 'enter', Enter: 'enter', KeyC: 'camera', KeyH: 'horn', KeyL: 'lights', KeyR: 'reset', Escape: 'pause', KeyP: 'pause',
    KeyM: 'map', Comma: 'radioPrev', Period: 'radioNext', F1: 'fps', KeyE: 'start', KeyY: 'later', Space: 'space',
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
        this.state = {
            throttle: 0, brake: 0, steer: 0, handbrake: 0, moveX: 0, moveY: 0, run: 0, jump: 0,
            lookX: 0, lookY: 0, pitch: 0, roll: 0, yaw: 0, horn: 0, up: 0, down: 0,
            fire: 0, aim: 0, wheel: 0, pickX: 0, pickY: 0, stick: 0, charWheel: 0,
        };
        window.addEventListener('keydown', (e) => {
            if (e.repeat) { if ((EDGE_KEYS[e.code] && e.code !== 'Space') || e.code === 'Tab') e.preventDefault(); return; }
            this.lastDevice = 'keyboard';
            this.keys.add(e.code);
            const a = EDGE_KEYS[e.code];
            if (a) this.edges.add(a);
            if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'Tab'].includes(e.code)) e.preventDefault();
        });
        window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
        window.addEventListener('blur', () => { this.keys.clear(); this.buttons = 0; this.mouseDown = false; });
        canvas.addEventListener('mousedown', (e) => {
            this.mouseDown = true;
            this.lastDevice = 'keyboard';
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
        window.addEventListener('gamepadconnected', () => { this.lastDevice = 'gamepad'; });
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

    down(code) { return this.keys.has(code); }
    pressed(action) { return this.edges.has(action); }
    consume(action) { const had = this.edges.has(action); this.edges.delete(action); return had; }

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
    }

    pollGamepad(s) {
        let pads = [];
        try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
        let gp = null;
        for (const p of pads) if (p && p.connected) { gp = p; break; }
        this.gp = gp;
        if (!gp) return;
        const ax = (i) => { const v = gp.axes[i] || 0; return Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85; };
        const bt = (i) => { const b = gp.buttons[i]; return b ? (typeof b === 'object' ? (b.pressed ? Math.max(b.value, 0.5) : b.value) : b) : 0; };
        const lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3);
        const rtv = bt(7), ltv = bt(6);
        let used = Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) + rtv + ltv > 0.1;
        if (used) this.lastDevice = 'gamepad';
        if (this.lastDevice === 'gamepad') {
            s.throttle = Math.max(s.throttle, rtv);
            s.brake = Math.max(s.brake, ltv);
            if (Math.abs(lx) > Math.abs(s.steer)) s.steer = lx;
            if (Math.abs(lx) > 0) { s.moveX = lx; s.roll = lx; }
            if (Math.abs(ly) > 0) { s.moveY = -ly; s.pitch = ly; }
            s.handbrake = Math.max(s.handbrake, bt(0), bt(5));
            s.jump = Math.max(s.jump, bt(0));
            s.run = Math.max(s.run, bt(10) || (Math.hypot(lx, ly) > 0.9 ? 1 : 0));
            s.lookX += rx * 0.045 * this.sensitivity;
            s.lookY += ry * 0.035 * this.sensitivity * (this.invertY ? -1 : 1);
            s.up = Math.max(s.up, rtv); s.down = Math.max(s.down, ltv);
            s.yaw += bt(5) - bt(4);
            s.horn = Math.max(s.horn, bt(11));
            // weapons: LT aims, RT fires, LB holds the wheel and the right stick picks
            s.aim = Math.max(s.aim, ltv > 0.3 ? 1 : 0);
            s.fire = Math.max(s.fire, rtv > 0.3 ? 1 : 0);
            s.wheel = Math.max(s.wheel, bt(4) > 0.5 ? 1 : 0);
            if (Math.hypot(rx, ry) > 0.5) { s.pickX = rx; s.pickY = ry; s.stick = 1; }
        }
        // Back: a tap opens the map, held it is the character wheel (the right stick picks)
        {
            const back = bt(8) > 0.5, now = performance.now();
            if (back) { if (!this.backAt) this.backAt = now; if (now - this.backAt > 350) { s.charWheel = 1; this.backLong = true; this.lastDevice = 'gamepad'; } }
            else { if (this.backAt && !this.backLong) { this.edges.add('map'); this.lastDevice = 'gamepad'; } this.backAt = 0; this.backLong = false; }
            if (bt(11) > 0.5 && bt(10) > 0.5 && !this.gpPrev.both) this.edges.add('surrender');      // both sticks pressed: hands up
            this.gpPrev.both = bt(11) > 0.5 && bt(10) > 0.5;
        }
        // d-pad up: a tap is the lights (in a car) and the fire mode (on foot), held it takes the phone out (game/phone.js)
        {
            const up = bt(12) > 0.5, now = performance.now();
            if (up) { if (!this.upAt) this.upAt = now; if (!this.upLong && now - this.upAt > 350) { this.upLong = true; this.edges.add('phone'); this.lastDevice = 'gamepad'; } }
            else { if (this.upAt && !this.upLong) { this.edges.add('lights'); this.edges.add('fireMode'); this.lastDevice = 'gamepad'; } this.upAt = 0; this.upLong = false; }
        }
        // d-pad down held: the remote (C-4, sticky bombs: game/ordnance.js); a tap still reloads
        {
            const dn = bt(13) > 0.5, now = performance.now();
            if (dn) { if (!this.dnAt) this.dnAt = now; if (!this.dnLong && now - this.dnAt > 450) { this.dnLong = true; this.edges.add('detonate'); this.lastDevice = 'gamepad'; } }
            else { this.dnAt = 0; this.dnLong = false; }
        }
        const map = { 3: 'enter', 2: 'start', 1: 'camera', 9: 'pause', 15: 'radioNext', 14: 'radioPrev', 13: 'reset', 5: 'act2' };
        for (const [i, a] of Object.entries(map)) {
            const now = bt(Number(i)) > 0.5;
            if (now && !this.gpPrev[i]) {
                this.edges.add(a); this.lastDevice = 'gamepad';
                // on foot the d-pad's left and right change the weapon
                // (up, a tap: the fire mode; see above)
                if (a === 'radioNext') this.edges.add('weaponNext'); else if (a === 'radioPrev') this.edges.add('weaponPrev');
            }
            this.gpPrev[i] = now;
        }
    }

    endFrame() { this.edges.clear(); }
}
