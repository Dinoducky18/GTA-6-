// The character wheel and the flight between characters. Hold Z (or the gamepad's Back
// button) and a wheel of the four people opens, like the weapon wheel: the mouse (or the
// right stick) points at one, letting go switches to them. The world runs slow while it
// is open. A switch that cannot be made says why.
//
// The switch itself: the camera lifts off the character being left, flies up and across
// the map and comes down on the other (about three seconds; any key or a click skips it).

import { MINI } from '../core/edition.js';
import { CITYMAP } from '../core/city.js';
import * as THREE from 'three';

const C = 320, R0 = 96, R1 = 300;
const UP = 0.85, ACROSS = 1.25, DOWN = 0.9;
const ss = (v) => { const t = v < 0 ? 0 : v > 1 ? 1 : v; return t * t * (3 - 2 * t); };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _l = new THREE.Vector3();

export class CharWheel {
    constructor(game, roster) {
        this.game = game;
        this.roster = roster;
        this.el = document.getElementById('charwheel');
        this.cv = document.getElementById('charwheelcv');
        this.ctx = this.cv.getContext('2d');
        this.open = false;
        this.k = 0;
        this.vx = 0; this.vy = 0; this.hot = -1; this.key = '';
        this.fly = null;            // the flight between two characters
    }

    reset() { this.open = false; this.el.classList.add('hidden'); this.k = 0; this.fly = null; }

    // Once a frame while playing (before the world moves). Returns how fast the world runs.
    update(dt, input) {
        const g = this.game, s = input.state;
        const can = g.state === 'playing' && !(g.weapons && (g.weapons.down || g.weapons.wheelOpen));
        const want = can && s.charWheel > 0.5 && (!MINI || CITYMAP);      // (round 15: one character in the Mini edition; round 24: four in a Content pack city)
        if (want && !this.open) { this.open = true; this.vx = 0; this.vy = 0; this.hot = -1; this.key = ''; this.el.classList.remove('hidden'); this.palette(); }
        else if (!want && this.open) {
            this.open = false; this.el.classList.add('hidden');
            if (can && this.hot >= 0) this.roster.request(this.hot);
        }
        this.k = Math.max(0, Math.min(1, this.k + (this.open ? dt : -dt) * 7));
        if (!this.open) return 1 - 0.85 * this.k;
        if (s.stick) { this.vx = s.pickX * 150; this.vy = s.pickY * 150; }
        else {
            this.vx += s.pickX; this.vy += s.pickY;
            const l = Math.hypot(this.vx, this.vy);
            if (l > 150) { this.vx *= 150 / l; this.vy *= 150 / l; }
        }
        s.lookX = 0; s.lookY = 0; s.fire = 0; s.aim = 0;
        if (Math.hypot(this.vx, this.vy) > 34) {
            const a = Math.atan2(this.vx, -this.vy);
            this.hot = ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4;
        }
        // the number keys point too
        for (let i = 0; i < 4; i++) if (input.consume('slot' + (i + 1))) { this.hot = i; const a = i * Math.PI / 2; this.vx = Math.sin(a) * 110; this.vy = -Math.cos(a) * 110; }
        this.draw();
        return 1 - 0.85 * this.k;
    }

    draw() {
        const g = this.game, R = this.roster;
        if (!this.col) this.palette();
        const K = this.col;
        const why = this.hot >= 0 ? R.refusal(this.hot) : null;
        const key = `${this.hot}|${g.who}|${Math.round(this.vx / 8)}|${Math.round(this.vy / 8)}|${why}|${Math.round(g.money)}`;
        if (key === this.key) return;
        this.key = key;
        const x = this.ctx;
        x.clearRect(0, 0, 640, 640);
        x.textAlign = 'center'; x.textBaseline = 'middle';
        const SEG = Math.PI / 2;
        for (let i = 0; i < 4; i++) {
            const c = R.chars[i], a = i * SEG - Math.PI / 2, a0 = a - SEG / 2 + 0.014, a1 = a + SEG / 2 - 0.014;
            const hot = i === this.hot, me = i === g.who;
            x.beginPath(); x.arc(C, C, R1, a0, a1); x.arc(C, C, R0, a1, a0, true); x.closePath();
            x.fillStyle = hot ? 'rgba(255,61,154,0.94)' : 'rgba(27,21,82,0.9)';
            x.fill();
            x.lineWidth = hot || me ? 4 : 2; x.strokeStyle = hot || me ? K.yellow : 'rgba(94,233,226,0.6)';
            x.stroke();
            const mx = C + Math.cos(a) * 200, my = C + Math.sin(a) * 200;
            const ink = hot ? K.navy : K.white;
            this.portrait(x, mx, my - 38, R.lookOf(c), 1.5);
            x.font = '900 17px sans-serif'; x.fillStyle = ink;
            x.fillText(c.name, mx, my + 26);
            x.font = '700 13px sans-serif'; x.fillStyle = hot ? K.navy : '#6dffb0';
            x.fillText(`$${Math.round(me ? g.money : c.money).toLocaleString('en-US')}`, mx, my + 46);
            x.font = '600 11px sans-serif'; x.fillStyle = hot ? K.navy : 'rgba(255,246,238,0.74)';
            const doing = me ? 'you' : c.away ? c.away.doing : '';
            wrap(x, doing, mx, my + 63, 190, 13, 2);
        }
        x.beginPath(); x.arc(C, C, R0 - 8, 0, 7); x.fillStyle = 'rgba(11,10,42,0.95)'; x.fill();
        x.lineWidth = 2; x.strokeStyle = 'rgba(94,233,226,0.7)'; x.stroke();
        const hc = this.hot >= 0 ? R.chars[this.hot] : R.cur;
        x.fillStyle = K.yellow; x.font = '900 15px sans-serif';
        x.fillText(hc.def.short, C, C - 40);
        x.font = '600 11px sans-serif'; x.fillStyle = why ? '#ff9a8a' : K.white;
        if (why) wrap(x, why, C, C - 20, 150, 13, 4);
        else {
            const s = hc.def.skills;
            const rows = [['Driving', s.driving], ['Shooting', s.shooting], ['Stealth', s.stealth], ['Strength', s.strength]];
            rows.forEach(([n, v], k) => {
                const y = C - 18 + k * 17;
                x.textAlign = 'right'; x.fillStyle = 'rgba(255,246,238,0.74)'; x.fillText(n, C - 8, y);
                x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(C - 2, y - 4, 62, 8);
                x.fillStyle = K.sky; x.fillRect(C - 2, y - 4, 62 * v, 8);
            });
            x.textAlign = 'center';
        }
        const l = Math.hypot(this.vx, this.vy);
        if (l > 6) { const a = Math.atan2(this.vy, this.vx); x.beginPath(); x.arc(C, C, R0 - 4, a - 0.3, a + 0.3); x.lineWidth = 6; x.strokeStyle = K.yellow; x.stroke(); }
    }

    // The colours of the menus (style.css), so that a new palette reaches the wheel too.
    palette() {
        const cs = getComputedStyle(document.documentElement);
        const v = (n, d) => (cs.getPropertyValue(n) || '').trim() || d;
        this.col = { yellow: v('--gold', '#ffc23a'), sky: v('--aqua', '#5ee9e2'), navy: v('--night', '#0b0a2a'), white: v('--ink', '#fff6ee') };
    }

    // A small figure in the character's colours.
    portrait(x, cx, cy, look, s) {
        const hex = (h) => `#${h.toString(16).padStart(6, '0')}`;
        const r = (px, py, w, h, col) => { x.fillStyle = col; x.fillRect(cx + px * s, cy + py * s, w * s, h * s); };
        const wide = look.build > 1.15 ? 1.2 : look.build < 0.9 ? 0.86 : 1;
        r(-9 * wide, -8, 18 * wide, 24, hex(look.shirt));                // trunk
        r(-14 * wide, -8, 5, 20, look.sleeves ? hex(look.shirt) : hex(look.skin)); r(9 * wide, -8, 5, 20, look.sleeves ? hex(look.shirt) : hex(look.skin));
        r(-9 * wide, 16, 8 * wide, 22, hex(look.pants)); r(1 * wide, 16, 8 * wide, 22, hex(look.pants));
        r(-7, -24, 14, 15, hex(look.skin));                              // head
        if (look.hairStyle !== 2) { r(-8, -27, 16, 6, hex(look.hairStyle >= 3 ? look.hat : look.hair)); if (look.hairStyle === 1) { r(-9, -24, 3, 14, hex(look.hair)); r(6, -24, 3, 14, hex(look.hair)); } if (look.hairStyle >= 3) r(-8, -22, 20, 2, '#0a0a0c'); }
        // (what style.js says they have on: no shirt, an open jacket, bare shins, glasses, a mask, gloves)
        const K = look.style && look.style.blk;
        if (!K) return;
        if (K.bare) { r(-9 * wide, -8, 18 * wide, 24, hex(look.skin)); r(-14 * wide, -8, 5, 20, hex(look.skin)); r(9 * wide, -8, 5, 20, hex(look.skin)); }
        else if (K.sleeves < 0) { r(-14 * wide, -8, 5, 20, hex(look.skin)); r(9 * wide, -8, 5, 20, hex(look.skin)); }
        if (K.jacket && !K.bare) { r(-2 * wide, -8, 4 * wide, 24, hex(K.under)); if (K.jacket === 2) r(-0.7, -6, 1.4, 14, hex(K.tie)); }
        if (K.bib && !K.bare) { r(-9 * wide, -8, 18 * wide, 8, hex(K.under)); r(-6 * wide, -8, 2, 8, hex(look.shirt)); r(4 * wide, -8, 2, 8, hex(look.shirt)); }
        if (K.legs !== 'long') { r(-9 * wide, K.legs === 'hot' ? 22 : 28, 8 * wide, K.legs === 'hot' ? 16 : 10, hex(look.skin)); r(1 * wide, K.legs === 'hot' ? 22 : 28, 8 * wide, K.legs === 'hot' ? 16 : 10, hex(look.skin)); if (K.legs === 'skirt') r(-10 * wide, 16, 20 * wide, 12, hex(look.pants)); }
        r(-9 * wide, 36, 8 * wide, 3, hex(look.shoes)); r(1 * wide, 36, 8 * wide, 3, hex(look.shoes));
        if (K.gloves !== null) { r(-14 * wide, 9, 5, 4, hex(K.gloves)); r(9 * wide, 9, 5, 4, hex(K.gloves)); }
        if (K.glasses) r(-6, -19, 12, K.glasses.kind === 'shades' ? 3 : 1.4, hex(K.glasses.a));
        if (K.mask) { if (K.mask.kind === 'balaclava') { r(-8, -27, 16, 7, hex(K.mask.a)); r(-7, -16, 14, 7, hex(K.mask.a)); } else r(-7, -15, 14, 6, hex(K.mask.a)); }
        else if (K.beard !== 'none' && K.beard !== 'stubble') r(-5, K.beard === 'moustache' ? -15 : -13, 10, K.beard === 'moustache' ? 1.6 : 4, hex(K.hairC));
        if (K.hat && K.hat.kind === 'fedora') r(-12, -23, 24, 2, hex(K.hat.a));
    }

    // ------------------------------------------------------------------ the flight
    begin(i) {
        const g = this.game, cam = g.camera;
        this.open = false; this.el.classList.add('hidden');
        g.weapons.hide();
        g.input.clearButtons();
        const from = g.playerPos();
        // (the place they are at may not be loaded: ask for it now, if the world can be asked)
        const at = this.roster.whereabouts(i), world = g.world;
        if (at && world.requestArea) { try { world.requestArea(at.x, at.z, 300); } catch (e) { /* not that kind of world */ } }
        this.fly = { to: i, t: 0, done: false, at, wait: 0, from: new THREE.Vector3(from.x, from.y, from.z), cam0: cam.position.clone(), look0: new THREE.Vector3(), dest: new THREE.Vector3(), swapped: false, fov: cam.fov };
        cam.getWorldDirection(this.fly.look0).multiplyScalar(20).add(cam.position);
        g.state = 'switch';
        g.ui.showHud(false);
        g.ui.message('', 0.01);
        g.ui.hint('');
    }

    // Called every frame while the game is in the 'switch' state.
    updateFly(dt, input) {
        const g = this.game, f = this.fly, cam = g.camera;
        if (!f) { g.state = 'playing'; return; }
        // any key or a click: straight there
        let skip = input.edges.size > 0 || input.state.fire > 0.5;
        if (f.t < 0.25) skip = false;
        f.t += dt;
        const total = UP + ACROSS + DOWN;
        if (skip) f.t = total;
        // high above the one being left: now the other is the one played (a moment's wait
        // up there, at most, if the world where they are is still being built)
        if (!f.swapped && f.t >= UP && !skip && f.at && g.world.areaReady && f.wait < 0.9) {
            let ready = true;
            try { ready = g.world.areaReady(f.at.x, f.at.z); } catch (e) { ready = true; }
            if (!ready) { f.wait += dt; f.t = UP; }
        }
        if (!f.swapped && f.t >= UP) {
            f.swapped = true;
            const w = this.roster.apply(f.to);
            const P = g.playerPos();
            f.dest.set(P.x, P.y, P.z);
            f.yaw = g.mode === 'drive' && g.vehicle ? g.vehicle.yaw : w.yaw;
        }
        // the world goes on under the camera (nothing is pressed)
        input.edges.clear();
        const s = input.state;
        s.throttle = 0; s.brake = 0; s.steer = 0; s.handbrake = f.swapped ? 1 : s.handbrake; s.moveX = 0; s.moveY = 0; s.jump = 0; s.fire = 0; s.aim = 0; s.lookX = 0; s.lookY = 0; s.wheel = 0; s.charWheel = 0; s.horn = 0;
        g.updatePlay(dt);
        if (f.swapped) { const P = g.playerPos(); f.dest.set(P.x, P.y, P.z); }
        const high = 150 + Math.min(120, f.from.distanceTo(f.swapped ? f.dest : f.from) * 0.08);
        cam.up.set(0, 1, 0);
        if (f.t < UP) {
            // up off the one being left, looking down at them
            const k = ss(f.t / UP);
            _a.set(f.from.x, f.from.y + high, f.from.z + 0.1);
            cam.position.lerpVectors(f.cam0, _a, k);
            _l.lerpVectors(f.look0, f.from, Math.min(1, k * 1.6));
            cam.lookAt(_l);
        } else if (f.t < UP + ACROSS) {
            // across the map
            const k = ss((f.t - UP) / ACROSS);
            cam.position.set(f.from.x + (f.dest.x - f.from.x) * k, Math.max(f.from.y, f.dest.y) + high, f.from.z + (f.dest.z - f.from.z) * k + 0.1);
            cam.lookAt(cam.position.x, 0, cam.position.z - 0.1);
        } else {
            // down onto the other, to where the camera will be
            const k = ss((f.t - UP - ACROSS) / DOWN);
            const yaw = f.yaw || 0;
            _a.set(f.dest.x, f.dest.y + high, f.dest.z + 0.1);
            _b.set(f.dest.x - Math.sin(yaw) * 5.5, f.dest.y + 2.6, f.dest.z - Math.cos(yaw) * 5.5);
            cam.position.lerpVectors(_a, _b, k);
            _l.set(f.dest.x, f.dest.y + 1.2, f.dest.z);
            cam.lookAt(_l);
        }
        if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
        if (f.t >= total) {
            if (!f.swapped) { f.swapped = true; this.roster.apply(f.to); }
            this.fly = null;
            g.state = 'playing';
            g.ui.showHud(true);
            g.input.clearButtons();
            if (g.rig) { g.rig.yaw = f.yaw !== undefined ? f.yaw : g.rig.yaw; }
            this.flown = (this.flown || 0) + 1;
        }
    }
}

// Text broken over a few lines.
function wrap(x, text, cx, y, width, lh, max) {
    const words = String(text || '').split(' ');
    let line = '', n = 0;
    for (const w of words) {
        const t = line ? `${line} ${w}` : w;
        if (x.measureText(t).width > width && line) { x.fillText(line, cx, y + n * lh); line = w; n++; if (n >= max) return; } else line = t;
    }
    if (line && n < max) x.fillText(line, cx, y + n * lh);
}
