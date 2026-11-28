// Clock and Settings (our own icons).
//
// Clock: the game's time, large, and alarms at a game hour: one rings (the ringtone, a banner
// or a toast) when the game's clock passes its hour, every game day while it is on. Saved with
// the phone. Checked once a second by phone.update (a comparison of two numbers).
// Settings: the phone's look (iPhone or Samsung Galaxy), the wallpaper, the ringtone, the
// phone's volume (its clicks, buzzes and ringtone) and dark mode. Kept with the game's
// settings (look.js).

import { LOOKS, WALLS, RINGS } from './look.js';
import { row, line, head, el, clock, ICON } from './kit.js';

export class Alarms {
    constructor(game, phone) { this.game = game; this.phone = phone; this.list = []; this.last = null; this.t = 0; }
    add(h) { h = ((Math.round(h * 4) / 4) % 24 + 24) % 24; if (this.list.some((a) => a.h === h)) return false; this.list.push({ h, on: true }); this.list.sort((a, b) => a.h - b.h); return true; }
    remove(a) { const i = this.list.indexOf(a); if (i >= 0) this.list.splice(i, 1); }
    // once a second: did the clock pass an alarm's hour?
    update(dt) {
        this.t -= dt;
        if (this.t > 0) return;
        this.t = 1;
        const h = ((this.game.hour % 24) + 24) % 24;
        const was = this.last;
        this.last = h;
        if (was === null || !this.list.length) return;
        for (const a of this.list) {
            if (!a.on) continue;
            const passed = was <= h ? was < a.h && a.h <= h : was < a.h || a.h <= h;      // (across midnight too)
            if (passed && (h - was + 24) % 24 < 3) this.ring(a);
        }
    }
    ring(a) {
        const P = this.phone, g = this.game;
        this.rang = (this.rang || 0) + 1;
        this.lastRang = a.h;
        if (P.look) P.look.ring();
        if (P.isOpen && P.look) P.look.notify('Alarm', `${clock(a.h)}: time to get up`, 'clock');
        else if (g.ui && g.ui.toast) g.ui.toast(`*Alarm*: ${clock(a.h)}`, { kind: 'info', icon: 'info', key: 'alarm', secs: 4 });
    }
    serialize() { return this.list.map((a) => [a.h, a.on ? 1 : 0]); }
    load(d) { this.list = []; this.last = null; if (Array.isArray(d)) for (const x of d.slice(0, 12)) if (Array.isArray(x) && Number.isFinite(x[0])) this.list.push({ h: ((x[0] % 24) + 24) % 24, on: !!x[1] }); }
}

export function clockApp(game, phone) {
    const AL = phone.alarms;
    const pickHour = () => phone.push('New alarm', (s) => {
        line(s, 'Rings when the game\'s clock reaches it, every day.');
        for (const h of [5, 6, 6.5, 7, 7.5, 8, 9, 12, 18, 20, 22, 0]) row(s, { title: clock(h), pick: () => { AL.add(h); phone.back(); } }).dataset.hour = h;
        return null;
    });
    const open = (s) => {
        const big = el('div', 'ph-clockbig', clock(game.hour), s);
        line(s, `Day length: ${game.settings.dayMinutes || 24} minutes of play.`);
        head(s, 'Alarms');
        if (!AL.list.length) line(s, 'No alarms.');
        for (const a of AL.list) {
            const r = row(s, { title: clock(a.h), sub: a.on ? 'On: rings every day' : 'Off', right: a.on ? 'On' : 'Off', cls: a.on ? 'done' : '', pick: () => { a.on = !a.on; phone.render(); } });
            r.dataset.alarm = a.h;
        }
        row(s, { title: 'Add an alarm', sub: 'At a game hour', icon: '+', pick: pickHour }).dataset.act = 'add';
        if (AL.list.length) row(s, { title: 'Delete every alarm', pick: () => { AL.list.length = 0; phone.render(); } }).dataset.act = 'clear';
        return { tick: () => { const c = clock(game.hour); if (big.textContent !== c) big.textContent = c; } };
    };
    return { id: 'clock', name: 'Clock', icon: ICON.app, open };
}

export function settingsApp(game, phone) {
    const S = () => game.settings;
    const change = (key, v) => { S()[key] = v; if (game.ui && game.ui.changed) game.ui.changed(key); else if (phone.look) phone.look.apply(); phone.render(); };
    const sub = (title, fill) => phone.push(title, (s) => { fill(s); return null; });
    const open = (s) => {
        const L = LOOKS[S().phoneLook] || LOOKS.iphone;
        const c = el('div', 'ph-card', null, s);
        el('div', 'ph-big', L.model, c);
        el('div', 'ph-note', 'Your phone. The look, the wallpaper and the sounds are kept for every game.', c);
        head(s, 'Phone');
        for (const [id, l] of Object.entries(LOOKS)) {
            const on = S().phoneLook === id;
            const r = row(s, { title: l.name, sub: l.model, right: on ? '✓' : '', cls: on ? 'done' : '', icon: l.name.charAt(0), pick: () => change('phoneLook', id) });
            r.dataset.look = id;
        }
        head(s, 'Display');
        row(s, { title: 'Wallpaper', sub: (WALLS[S().phoneWall] || WALLS.dusk).name, icon: ICON.camera, pick: () => sub('Wallpaper', (q) => {
            const pick = el('div', 'ph-wallpick', null, q);
            for (const [id, w] of Object.entries(WALLS)) {
                const sw = el('div', `ph-item ph-swatch${S().phoneWall === id ? ' on' : ''}`, null, pick);
                sw.style.background = w.css; sw.title = w.name; sw.dataset.wall = id;
                sw._pick = () => change('phoneWall', id);
            }
            line(q, 'The arrows choose; Enter sets it.');
        }) }).dataset.act = 'wall';
        const dark = S().phoneDark !== false;
        row(s, { title: 'Dark mode', sub: dark ? 'Dark screens' : 'Light screens', right: dark ? 'On' : 'Off', pick: () => change('phoneDark', !dark) }).dataset.act = 'dark';
        head(s, 'Sounds');
        row(s, { title: 'Ringtone', sub: (RINGS[S().phoneRing] || RINGS.marimba).name, icon: '♪', pick: () => sub('Ringtone', (q) => {
            for (const [id, r] of Object.entries(RINGS)) row(q, { title: r.name, right: S().phoneRing === id ? '✓' : '', cls: S().phoneRing === id ? 'done' : '', pick: () => { change('phoneRing', id); if (phone.look) phone.look.ring(); } }).dataset.ring = id;
        }) }).dataset.act = 'ring';
        const vol = Math.round((S().phoneVol ?? 0.8) * 100);
        row(s, { title: 'Volume', sub: `${vol} %: clicks, buzzes and the ringtone`, right: `${vol} %`, pick: () => sub('Volume', (q) => {
            for (const v of [0, 0.25, 0.5, 0.75, 1]) row(q, { title: `${Math.round(v * 100)} %`, right: Math.abs((S().phoneVol ?? 0.8) - v) < 0.01 ? '✓' : '', pick: () => { change('phoneVol', v); if (phone.look) phone.look.ring(); } }).dataset.vol = v;
        }) }).dataset.act = 'vol';
        return null;
    };
    return { id: 'settings', name: 'Settings', icon: ICON.app, open };
}
