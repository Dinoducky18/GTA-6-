// Small games of skill, drawn on one canvas over the picture. They are abstractions:
// timing, matching and steadiness, nothing of how such things are really done.
//
//   lock    a marker sweeps to and fro: press E while it is over the green (a lock pick,
//           a door shim, a punch driver on an ignition cylinder)
//   hold    hold E until the bar is full; letting go loses ground (forcing a door, breaking
//           a cover off, pulling a panel away)
//   wire    tap A and D in turn until it fires (two wires touched together)
//   match   press the keys shown, in order, before the time runs out (a bypass box, a
//           programmer plugged into a port)
//   steady  keep the dot inside the ring with A and D while the bar fills (holding a
//           signal cloner near a key)
//
// The world goes on round them; the player stands, or sits, still. X gives up. Every
// game takes { title, hint, onDone(ok) }; `auto` plays it by itself (the tests).

import { keyName, padName } from '../ui/padui.js';
const $ = (id) => document.getElementById(id);
// The gamepad as the mini-games read it (the freeze of the crimes zeroes the movement the
// input works out, so the pad is read here): X held (the button that gives E), the d-pad or
// the left stick for the directions.
function padOf(input) {
    // (as the input read it this frame: a button the player has moved is where it now is)
    const R = input.padRaw;
    if (!input.gp || !R || !R.connected) return null;
    const bt = (i) => R.buttons[i] > 0.5;
    const x = R.axes[0] || 0, y = R.axes[1] || 0;
    return { hold: bt(2), up: bt(12) || y < -0.5, down: bt(13) || y > 0.5, left: bt(14) || x < -0.5, right: bt(15) || x > 0.5 };
}
// (the names of the buttons and keys as they are now: the pad in hand, and what the player has moved)
const padHint = (input, kind) => ({ lock: `${padName(input, 2)} (or ${padName(input, 5)}) on the green`, hold: `Hold ${padName(input, 2)}`, wire: 'Left and right on the d-pad in turn', match: 'The d-pad in the order shown', steady: 'Left and right on the d-pad: keep it steady' }[kind]);
const keyHint = (input, text) => String(text).replace(/\b([EADX])\b/g, (all, k) => { const own = 'Key' + k, now = input.keyOf ? input.keyOf(own) : own; return now === own ? all : keyName(now); });
const KEYS = [['KeyW', 'ArrowUp', 'W'], ['KeyA', 'ArrowLeft', 'A'], ['KeyS', 'ArrowDown', 'S'], ['KeyD', 'ArrowRight', 'D']];

export class MiniGame {
    constructor(game) {
        this.game = game;
        this.cv = $('minigame');
        this.ctx = this.cv.getContext('2d');
        this.cur = null;
    }
    get active() { return !!this.cur; }
    begin(c) {
        this.cur = c; this.cv.classList.remove('hidden');
        // (a headline still on the screen would lie across the panel: it has been read)
        const ui = this.game.ui;
        if (ui && ui.bigTimer > 0.05) ui.bigTimer = 0.05;
        return c;
    }

    // o: { pins, width (half width of the sweet spot, 0..0.5), speed, picks(): how many
    //      tries are left, onBreak(): a miss }
    lock(o) { return this.begin({ kind: 'lock', pin: 0, pins: 3, m: 0, dir: 1, speed: 0.75, width: 0.1, c: 0.3 + Math.random() * 0.5, flash: 0, bad: 0, title: 'PICKING THE LOCK', hint: 'E when the pick is over the green', ...o }); }
    // o: { secs (how long E must be held in all), onTick(k) }
    hold(o) { return this.begin({ kind: 'hold', k: 0, secs: 2, title: 'FORCING IT', hint: 'Hold E', ...o }); }
    // o: { rate (how much a tap adds) }
    wire(o) { return this.begin({ kind: 'wire', k: 0, last: '', sparks: 0, t: 0, rate: 0.085, title: 'TOUCHING THE WIRES', hint: 'Tap A and D in turn until it fires', ...o }); }
    // o: { n (how many keys), secs (time allowed), onMiss() }
    match(o) {
        const n = o.n || 4, seq = [];
        for (let i = 0; i < n; i++) { let k; do k = Math.floor(Math.random() * 4); while (i && k === seq[i - 1]); seq.push(k); }
        return this.begin({ kind: 'match', seq, i: 0, t: 0, secs: 8, bad: 0, held: -1, title: 'BYPASS', hint: 'Press the keys in order', ...o });
    }
    // o: { secs (time inside the ring that is needed), drift, ok(): false breaks it off (out of range) }
    steady(o) { return this.begin({ kind: 'steady', x: 0, v: 0, k: 0, t: 0, secs: 4, drift: 1, out: 0, title: 'CLONING', hint: 'A and D: keep the dot in the ring', ...o }); }

    stop(ok) {
        const c = this.cur;
        if (!c) return;
        this.cur = null;
        this.cv.classList.add('hidden');
        if (c.onDone) c.onDone(!!ok);
    }

    update(dt, input) {
        const c = this.cur;
        if (!c) return;
        // (B gives up with a gamepad: it has no 'cancel' of its own)
        if (input.consume('cancel') || (input.gp && input.lastDevice === 'gamepad' && input.consume('camera'))) { this.stop(false); return; }
        if (c.kind === 'lock') this.updateLock(c, dt, input);
        else if (c.kind === 'hold') this.updateHold(c, dt, input);
        else if (c.kind === 'wire') this.updateWire(c, dt, input);
        else if (c.kind === 'match') this.updateMatch(c, dt, input);
        else this.updateSteady(c, dt, input);
    }

    updateLock(c, dt, input) {
        c.m += c.dir * c.speed * dt;
        if (c.m > 1) { c.m = 1; c.dir = -1; } else if (c.m < 0) { c.m = 0; c.dir = 1; }
        c.flash = Math.max(0, c.flash - dt); c.bad = Math.max(0, c.bad - dt);
        const press = input.consume('start') || input.consume('act2') || (c.auto && Math.abs(c.m - c.c) < c.width * 0.5);
        const a = this.game.audio;
        if (press) {
            if (Math.abs(c.m - c.c) <= c.width) {
                c.pin++; c.flash = 0.25;
                if (a && a.ok) a.tone(900 + c.pin * 180, 0.12, 0.08, 'triangle');
                if (c.onHit) c.onHit(c.pin);
                if (c.pin >= c.pins) { this.draw(c); this.stop(true); return; }
                c.c = 0.15 + Math.random() * 0.7; c.speed *= 1.25;
            } else {
                c.bad = 0.3;
                if (a && a.ok) a.burst(0.2, 2400, 0.04, 'bandpass', 3);
                if (c.onBreak) c.onBreak();
                if (c.picks && c.picks() <= 0) { this.draw(c); this.stop(false); return; }
            }
        }
        this.draw(c);
    }

    updateHold(c, dt, input) {
        const pad = padOf(input);
        const down = input.down('KeyE') || (pad && pad.hold) || c.auto;
        input.consume('start');
        c.k = Math.max(0, Math.min(1, c.k + (down ? dt / c.secs : -dt * 0.6)));
        c.down = down;
        if (down && c.onTick) c.onTick(c.k, dt);
        this.draw(c);
        if (c.k >= 1) this.stop(true);
    }

    updateWire(c, dt, input) {
        c.t += dt;
        c.k = Math.max(0, c.k - dt * 0.07);
        c.sparks = Math.max(0, c.sparks - dt * 4);
        const pad = padOf(input);
        const a = input.down('KeyA') || input.down('ArrowLeft') || (pad && pad.left), d = input.down('KeyD') || input.down('ArrowRight') || (pad && pad.right);
        const key = a && !d ? 'a' : d && !a ? 'd' : '';
        if ((key && key !== c.last && key !== c.held) || c.auto) {
            if (key) c.last = key;
            c.k += c.auto ? dt * 0.8 : c.rate; c.sparks = 1;
            if (c.onSpark) c.onSpark();
            const au = this.game.audio;
            if (au && au.ok && Math.random() < 0.7) au.burst(0.12, 3000 + Math.random() * 3000, 0.02, 'highpass', 1);
        }
        c.held = key;
        this.draw(c);
        if (c.k >= 1) this.stop(true);
    }

    updateMatch(c, dt, input) {
        c.t += dt;
        c.bad = Math.max(0, c.bad - dt);
        let pressed = -1;
        const pad = padOf(input), dir = pad ? [pad.up, pad.left, pad.down, pad.right] : null;
        for (let k = 0; k < 4; k++) if (input.down(KEYS[k][0]) || input.down(KEYS[k][1]) || (dir && dir[k])) pressed = k;
        if (c.auto) { c.autoT = (c.autoT || 0) + dt; if (c.autoT > 0.15) { c.autoT = 0; pressed = c.seq[c.i]; c.held = -1; } else pressed = -1; }
        const a = this.game.audio;
        if (pressed >= 0 && pressed !== c.held) {
            if (pressed === c.seq[c.i]) { c.i++; if (a && a.ok) a.tone(700 + c.i * 90, 0.1, 0.06, 'square'); }
            else { c.i = 0; c.bad = 0.35; if (a && a.ok) a.tone(160, 0.14, 0.15, 'sawtooth'); if (c.onMiss) c.onMiss(); }
        }
        c.held = pressed;
        this.draw(c);
        if (c.i >= c.seq.length) this.stop(true);
        else if (c.t > c.secs) this.stop(false);
    }

    updateSteady(c, dt, input) {
        c.t += dt;
        if (c.ok && !c.ok()) { this.stop(false); return; }
        const pad = padOf(input);
        const a = input.down('KeyA') || input.down('ArrowLeft') || (pad && pad.left), d = input.down('KeyD') || input.down('ArrowRight') || (pad && pad.right);
        // the dot wanders; the keys push it back
        c.v += (Math.sin(c.t * 2.3) * 1.6 + Math.sin(c.t * 5.1 + 1) * 1.1) * c.drift * dt + ((d ? 1 : 0) - (a ? 1 : 0)) * 3.2 * dt;
        c.v *= 1 - Math.min(1, dt * 1.5);
        c.x = Math.max(-1, Math.min(1, c.x + c.v * dt));
        if (c.auto) { c.x *= 0.5; c.v = 0; }
        const inside = Math.abs(c.x) < 0.3;
        if (inside) { c.k += dt / c.secs; c.out = 0; } else { c.out += dt; c.k = Math.max(0, c.k - dt * 0.15); }
        this.draw(c);
        if (c.k >= 1) this.stop(true);
        else if (c.out > 2.5) this.stop(false);
    }

    draw(c) {
        const x = this.ctx, W = this.cv.width, H = this.cv.height;
        if (!this.col) {
            // (the menus' own colours, from style.css, so a new palette reaches these too)
            const cs = getComputedStyle(document.documentElement), v = (n, d) => (cs.getPropertyValue(n) || '').trim() || d;
            this.col = { yellow: v('--gold', '#ffc23a'), sky: v('--aqua', '#5ee9e2'), white: v('--ink', '#fff6ee') };
        }
        const K = this.col;
        x.clearRect(0, 0, W, H);
        x.fillStyle = 'rgba(13,11,44,0.9)'; x.strokeStyle = 'rgba(255,246,238,0.34)'; x.lineWidth = 2;
        x.beginPath(); if (x.roundRect) x.roundRect(4, 4, W - 8, H - 8, 10); else x.rect(4, 4, W - 8, H - 8); x.fill(); x.stroke();
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillStyle = K.yellow; x.font = '900 18px sans-serif';
        x.fillText(c.title, W / 2, 26);
        const bx = 40, bw = W - 80;
        const track = (y, h, k, col) => { x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(bx, y, bw, h); x.fillStyle = col; x.fillRect(bx, y, bw * Math.max(0, Math.min(1, k)), h); };
        let hint = c.hint;
        // (with a gamepad, its buttons)
        const inp = this.game.input;
        if (inp.lastDevice === 'gamepad') hint = `${padHint(inp, c.kind) || c.hint}   ·   ${padName(inp, 1)} gives up`;
        else hint = keyHint(inp, hint);
        if (c.kind === 'lock') {
            const by = 70, bh = 26;
            x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(bx, by, bw, bh);
            x.fillStyle = c.flash > 0 ? '#ffffff' : '#6dffb0';
            x.fillRect(bx + (c.c - c.width) * bw, by, c.width * 2 * bw, bh);
            x.fillStyle = c.bad > 0 ? '#ff5a4a' : K.yellow;
            x.fillRect(bx + c.m * bw - 3, by - 8, 6, bh + 16);
            for (let i = 0; i < c.pins; i++) { x.beginPath(); x.arc(W / 2 + (i - (c.pins - 1) / 2) * 34, 128, 10, 0, 7); x.fillStyle = i < c.pin ? '#6dffb0' : 'rgba(255,255,255,0.2)'; x.fill(); x.strokeStyle = K.sky; x.stroke(); }
            if (c.picks) hint += `  ·  left: ${c.picks()}`;
        } else if (c.kind === 'hold') {
            track(78, 24, c.k, c.down ? K.yellow : '#9fb4d8');
        } else if (c.kind === 'wire') {
            track(66, 20, c.k, K.yellow);
            // two wires and the spark between them
            x.lineWidth = 4;
            x.strokeStyle = '#ff5a4a'; x.beginPath(); x.moveTo(W / 2 - 80, 118); x.lineTo(W / 2 - 8, 118); x.stroke();
            x.strokeStyle = '#39d0ff'; x.beginPath(); x.moveTo(W / 2 + 80, 118); x.lineTo(W / 2 + 8, 118); x.stroke();
            if (c.sparks > 0.2) { x.fillStyle = '#ffffff'; x.beginPath(); x.arc(W / 2, 118, 4 + c.sparks * 7, 0, 7); x.fill(); }
        } else if (c.kind === 'match') {
            const n = c.seq.length, s = Math.min(44, (bw - (n - 1) * 8) / n);
            for (let i = 0; i < n; i++) {
                const px = W / 2 + (i - (n - 1) / 2) * (s + 8) - s / 2;
                x.fillStyle = i < c.i ? '#6dffb0' : i === c.i ? (c.bad > 0 ? '#ff5a4a' : K.yellow) : 'rgba(255,255,255,0.16)';
                x.fillRect(px, 56, s, s);
                x.fillStyle = i <= c.i ? '#0b0a2a' : K.white; x.font = '900 20px sans-serif';
                x.fillText(KEYS[c.seq[i]][2], px + s / 2, 56 + s / 2 + 1);
            }
            track(116, 8, 1 - c.t / c.secs, c.t > c.secs * 0.7 ? '#ff5a4a' : K.sky);
        } else {
            const cy = 92;
            x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 2; x.beginPath(); x.moveTo(bx, cy); x.lineTo(bx + bw, cy); x.stroke();
            x.strokeStyle = '#6dffb0'; x.lineWidth = 3; x.beginPath(); x.arc(W / 2, cy, bw * 0.15, 0, 7); x.stroke();
            x.fillStyle = Math.abs(c.x) < 0.3 ? K.yellow : '#ff5a4a'; x.beginPath(); x.arc(W / 2 + c.x * bw * 0.5, cy, 9, 0, 7); x.fill();
            track(128, 8, c.k, K.yellow);
        }
        x.fillStyle = K.white; x.font = '600 13px sans-serif';
        x.fillText(inp.lastDevice === 'gamepad' ? hint : `${hint}  ·  ${keyName(inp.keyOf ? inp.keyOf('KeyX') : 'KeyX')} gives up`, W / 2, 162);
    }
}
