// The weapon wheel: hold Tab (or Q, or LB on a gamepad) and a ring of weapon classes
// opens; move the mouse (or the right stick) towards a class and let go to take its gun
// in hand. Scrolling, or tapping the class's number again, steps through the guns owned
// in that class. The world runs slow while the wheel is open.

import { CLASSES, CALIBRES, GUNS } from '../data/guns.js';
import { gunOf, gunName, className } from './weapondata.js';
import { gunParts, drawGun, drawFist } from './gunmesh.js';

const N = CLASSES.length, SEG = Math.PI * 2 / N;
const R0 = 104, R1 = 306, C = 320;
const RP = (R0 + R1) / 2;      // where the pointer is drawn when pushed all the way out (the middle of the ring)
const GW = Math.min(112, 198 * SEG * 0.82);      // the width of a gun's outline in its sector
// what is in it: rounds in the magazine and spare; a tool's own measure; nothing for a bat
const amount = (gun, it, L) => (!gun.melee ? `${it.mag} / ${L.ammoOf(gun)}` : gun.count === 'both' ? `${it.mag} / ${L.ammoOf(gun)}` : gun.count ? `${it.mag}` : '');

export class Wheel {
    constructor(game, weapons) {
        this.game = game;
        this.weapons = weapons;
        this.el = document.getElementById('wheel');
        this.cv = document.getElementById('wheelcv');
        this.ctx = this.cv.getContext('2d');
        this.open = false;
        this.k = 0;                 // how far open (0 to 1): the world slows with it
        this.vx = 0; this.vy = 0;   // where the pointer is, from the middle
        this.hot = -1;              // the sector pointed at
        this.sel = {};              // class -> the gun shown in its sector
        this.key = '';
        this.clicked = false;
        this.taken = -1;           // the sector a click took (letting go of the key there takes nothing more)      // the left button was down last frame (a click takes the gun at once)
        this.specs = new Map();     // outlines of guns as they come from the factory
    }

    spec(id, att) {
        const k = id + (att ? JSON.stringify(att) : '');
        let s = this.specs.get(k);
        if (!s) { if (this.specs.size > 80) this.specs.clear(); s = gunParts(gunOf(id), att); this.specs.set(k, s); }
        return s;
    }

    show() {
        const L = this.weapons.L;
        this.open = true;
        this.vx = 0; this.vy = 0; this.hot = -1; this.key = '';
        for (const c of CLASSES) {
            const own = L.owned(c.id);
            this.sel[c.id] = own.includes(L.pick[c.id]) ? L.pick[c.id] : own[0] || null;
        }
        if (L.current) this.sel[gunOf(L.current).cls] = L.current;
        this.el.classList.remove('hidden');
        this.weapons.wheelOpen = true;
        this.taken = -1; this.clicked = true;      // (a button already down when the wheel opens is not a click)
        this.game.input.holdLock = true;
    }

    hide(take) {
        if (!this.open) return;
        this.open = false;
        this.el.classList.add('hidden');
        this.weapons.wheelOpen = false;
        this.game.input.holdLock = false;
        if (take && this.hot !== this.taken) this.take();
    }

    // Take the gun of the sector pointed at in hand.
    take() {
        if (this.hot < 0) return;
        const c = CLASSES[this.hot];
        if (c.id === 'hands') { if (this.weapons.L.current) this.weapons.equip(null); }
        else if (this.sel[c.id]) { if (this.sel[c.id] !== this.weapons.L.current) this.weapons.equip(this.sel[c.id]); }
        else this.game.ui.message(`No ${c.name.toLowerCase()} owned. ${c.store === 'hardware' ? 'Hardware shops and petrol stations sell' : 'Harbor Arms sells'} them.`, 2.5);
    }

    // Step through the guns owned in a class.
    step(cls, dir) {
        const own = this.weapons.L.owned(cls);
        if (own.length < 2) return;
        this.sel[cls] = own[(own.indexOf(this.sel[cls]) + dir + own.length) % own.length];
        this.weapons.sound.dry();
    }

    // Once a frame while playing. Returns how fast the world runs (1: normal).
    update(dt, input) {
        const g = this.game, s = input.state;
        const can = g.state === 'playing' && !(g.vehicle && g.vehicle.type === 'plane') && !this.weapons.down;
        const want = can && s.wheel > 0.5;
        if (want && !this.open) this.show();
        else if (!want && this.open) this.hide(can);
        this.k = Math.max(0, Math.min(1, this.k + (this.open ? dt : -dt) * 7));
        if (!this.open) return 1 - 0.85 * this.k;
        // the pointer: the stick places it; a free cursor (mouse not locked to the game) is
        // followed where it is on the wheel; a locked mouse moves it
        const r = s.stick || !(s.cursorX >= 0) ? null : this.cv.getBoundingClientRect();
        if (s.stick) { this.vx = s.pickX * 150; this.vy = s.pickY * 150; }
        else if (r && r.width > 0) {
            this.vx = ((s.cursorX - r.left) * 640 / r.width - C) * 150 / RP;
            this.vy = ((s.cursorY - r.top) * 640 / r.height - C) * 150 / RP;
            const l = Math.hypot(this.vx, this.vy);
            if (l > 150) { this.vx *= 150 / l; this.vy *= 150 / l; }
        } else {
            this.vx += s.pickX * 1.3; this.vy += s.pickY * 1.3;
            const l = Math.hypot(this.vx, this.vy);
            if (l > 150) { this.vx *= 150 / l; this.vy *= 150 / l; }
        }
        // a left click takes the gun pointed at at once (the wheel stays open until the key is let go)
        const click = !!s.click;
        if (click && !this.clicked && this.hot >= 0) { this.take(); this.taken = this.hot; this.key = ''; }
        this.clicked = click;
        s.lookX = 0; s.lookY = 0; s.fire = 0; s.aim = 0;
        if (Math.hypot(this.vx, this.vy) > 22) {
            const a = Math.atan2(this.vx, -this.vy);
            this.hot = ((Math.round(a / SEG) % N) + N) % N;
        }
        // number keys point at a class; a second tap steps through its guns
        for (let i = 0; i < N; i++) {
            if (!input.consume('slot' + (i + 1))) continue;
            if (this.hot === i) this.step(CLASSES[i].id, 1);
            this.hot = i;
            const a = i * SEG;
            this.vx = Math.sin(a) * 110; this.vy = -Math.cos(a) * 110;
        }
        const cls = this.hot >= 0 ? CLASSES[this.hot].id : (this.weapons.gunDef ? this.weapons.gunDef.cls : 'hands');
        if (input.consume('weaponNext')) this.step(cls, 1);
        if (input.consume('weaponPrev')) this.step(cls, -1);
        this.draw();
        return 1 - 0.85 * this.k;
    }

    draw() {
        const L = this.weapons.L;
        let key = `${this.hot}|${L.current}|${Math.round(this.vx / 2)}|${Math.round(this.vy / 2)}`;
        for (const c of CLASSES) key += `|${this.sel[c.id]}`;
        if (key === this.key) return;
        this.key = key;
        const ctx = this.ctx;
        ctx.clearRect(0, 0, 640, 640);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < N; i++) {
            const c = CLASSES[i], a = i * SEG - Math.PI / 2, a0 = a - SEG / 2 + 0.012, a1 = a + SEG / 2 - 0.012;
            const own = c.id === 'hands' ? [null] : L.owned(c.id);
            const id = this.sel[c.id], hot = i === this.hot, have = own.length > 0;
            const inHand = c.id === 'hands' ? !L.current : !!id && id === L.current;
            ctx.beginPath(); ctx.arc(C, C, R1, a0, a1); ctx.arc(C, C, R0, a1, a0, true); ctx.closePath();
            ctx.fillStyle = hot ? 'rgba(255,61,154,0.94)' : have ? 'rgba(27,21,82,0.9)' : 'rgba(11,10,42,0.74)';
            ctx.fill();
            ctx.lineWidth = hot ? 4 : 2; ctx.strokeStyle = hot ? '#ffc23a' : inHand ? '#ffc23a' : 'rgba(94,233,226,0.6)';
            ctx.stroke();
            const mx = C + Math.cos(a) * 198, my = C + Math.sin(a) * 198;
            const ink = hot ? '#0b0a2a' : have ? '#fff6ee' : 'rgba(255,246,238,0.38)';
            // the class, by the rim, with its number key
            ctx.font = '800 12px sans-serif'; ctx.fillStyle = hot ? '#0b0a2a' : have ? '#5ee9e2' : 'rgba(94,233,226,0.45)';
            // (written along the rim, the right way up)
            ctx.save();
            ctx.translate(C + Math.cos(a) * 287, C + Math.sin(a) * 287);
            ctx.rotate(Math.sin(a) > 0.01 ? a - Math.PI / 2 : a + Math.PI / 2);
            ctx.fillText(`${i < 9 ? i + 1 : i === 9 ? '0' : '-'}  ${c.name.toUpperCase()}`, 0, 0);
            ctx.restore();
            if (c.id === 'hands') { drawFist(ctx, mx - 30, my - 34, 60, 46, ink); ctx.font = '800 15px sans-serif'; ctx.fillStyle = ink; ctx.fillText('Unarmed', mx, my + 28); continue; }
            if (!have) {
                // nothing owned in this class: the outline of what the shop sells
                const first = GUNS.find((x) => x.cls === c.id);
                drawGun(ctx, this.spec(first.id), mx - GW * 0.46, my - 30, GW * 0.92, 40, 'rgba(255,246,238,0.2)');
                ctx.font = '700 12px sans-serif'; ctx.fillStyle = ink; ctx.fillText('none owned', mx, my + 26);
                continue;
            }
            const gun = gunOf(id), it = L.inv[id];
            drawGun(ctx, this.spec(id, it.att), mx - GW / 2, my - 36, GW, 44, ink);
            ctx.font = '800 14px sans-serif'; ctx.fillStyle = ink;
            // (a model that is only a number goes with its maker: "Glock 17", "Remington 870")
            const label = /^\d/.test(gun.model) ? `${gun.maker} ${gun.model}` : gun.model;
            ctx.fillText(label.length > 15 ? label.slice(0, 14) + '.' : label, mx, my + 20);
            ctx.font = '700 12px sans-serif'; ctx.fillStyle = hot ? '#0b0a2a' : '#ffc23a';
            ctx.fillText(`${amount(gun, it, L)}${own.length > 1 ? `    ${own.indexOf(id) + 1} of ${own.length}` : ''}`, mx, my + 37);
        }
        // the middle: what would be taken in hand
        ctx.beginPath(); ctx.arc(C, C, R0 - 8, 0, 7); ctx.fillStyle = 'rgba(11,10,42,0.95)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(94,233,226,0.7)'; ctx.stroke();
        const hc = this.hot >= 0 ? CLASSES[this.hot] : null;
        const hid = hc ? (hc.id === 'hands' ? null : this.sel[hc.id]) : L.current;
        const none = hc && hc.id !== 'hands' && !hid;
        ctx.fillStyle = '#ffc23a'; ctx.font = '900 16px sans-serif';
        if (none) { ctx.fillText(hc.name, C, C - 12); ctx.fillStyle = '#fff6ee'; ctx.font = '600 12px sans-serif'; ctx.fillText('none owned', C, C + 8); ctx.fillText('Harbor Arms sells them', C, C + 24); }
        else if (!hid) { ctx.fillText('Unarmed', C, C - 8); ctx.fillStyle = '#fff6ee'; ctx.font = '600 12px sans-serif'; ctx.fillText('left mouse: shove', C, C + 12); }
        else {
            const gun = gunOf(hid), it = L.inv[hid], own = L.owned(gun.cls);
            const name = gunName(gun);
            let fs = 17;
            do { ctx.font = `900 ${fs}px sans-serif`; fs--; } while (fs > 9 && ctx.measureText(name).width > 172);
            ctx.fillText(name, C, C - 34);
            ctx.fillStyle = '#fff6ee'; ctx.font = '600 12px sans-serif';
            ctx.fillText(className(gun), C, C - 14);
            ctx.fillText(CALIBRES[gun.cal].name, C, C + 2);
            ctx.font = '900 20px sans-serif'; ctx.fillStyle = '#ffc23a';
            ctx.fillText(amount(gun, it, L), C, C + 26);
            if (own.length > 1) { ctx.font = '600 11px sans-serif'; ctx.fillStyle = '#5ee9e2'; ctx.fillText(`scroll: ${own.length} in class`, C, C + 48); }
        }
        // the pointer: an arc on the inner rim towards it, a line out from the middle and
        // a cursor where it is, so it is plain which gun a release (or a click) takes
        const l = Math.hypot(this.vx, this.vy);
        if (l > 6) {
            const a = Math.atan2(this.vy, this.vx);
            ctx.beginPath(); ctx.arc(C, C, R0 - 4, a - 0.22, a + 0.22); ctx.lineWidth = 6; ctx.strokeStyle = '#ffc23a'; ctx.stroke();
        }
        const px = C + this.vx / 150 * RP, py = C + this.vy / 150 * RP;
        if (l > 6) {
            ctx.beginPath(); ctx.moveTo(C + Math.cos(Math.atan2(this.vy, this.vx)) * (R0 - 2), C + Math.sin(Math.atan2(this.vy, this.vx)) * (R0 - 2));
            if (l / 150 * RP > R0) { ctx.lineTo(px, py); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,194,58,0.55)'; ctx.stroke(); }
        }
        // (an arrow cursor, dark edged so it shows on any sector)
        ctx.save();
        ctx.translate(px, py);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 26); ctx.lineTo(7, 20); ctx.lineTo(12, 31); ctx.lineTo(17, 29); ctx.lineTo(12, 18); ctx.lineTo(21, 18); ctx.closePath();
        ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#0b0a2a'; ctx.stroke();
        ctx.fillStyle = '#ffc23a'; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff6ee'; ctx.stroke();
        ctx.restore();
    }
}
