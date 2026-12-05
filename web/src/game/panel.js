// A small window over the game for the things done indoors: a shop counter, a lift, a
// hotel desk, a car on a showroom floor. The world goes on behind it; Esc or the button
// closes it. One at a time.
//
//   game.panel.open({ title, render: () => html, act: (dataset) => {}, onClose, update: (dt) => {}, wide })
// Buttons in the html carry data-do (and whatever else act() wants to read).

import { keysInHTML } from '../ui/padui.js';

const $ = (id) => document.getElementById(id);

export class Panel {
    constructor(game) {
        this.game = game;
        this.cfg = null;
        this.el = $('ipanel');
        this.body = $('ipanelbody');
        this.el.addEventListener('click', (e) => {
            const b = e.target.closest('[data-do]');
            if (!b || !this.cfg) return;
            if (b.dataset.do === 'close') { this.close(); return; }
            const keep = this.cfg.act ? this.cfg.act(b.dataset) : false;
            if (this.cfg && keep !== 'closed') this.render();
        });
    }

    get isOpen() { return !!this.cfg; }

    open(cfg) {
        const g = this.game;
        if (g.state !== 'playing') return false;
        this.cfg = cfg;
        g.state = 'modal';
        g.modal = this;
        g.input.releaseLock(); g.input.clearButtons();
        if (g.weapons) g.weapons.hide();
        g.player.vel.set(0, 0, 0);
        $('ipaneltitle').textContent = cfg.title || '';
        this.el.querySelector('.panelbox').classList.toggle('wide', !!cfg.wide);
        this.el.classList.toggle('side', !!cfg.side);
        g.ui.show('ipanel');
        g.ui.showHud(false);
        this.render();
        // (with the controller the first of the window's own buttons has the focus, not Close: A is the way to play)
        if (g.input.lastDevice === 'gamepad') { const first = Array.from(this.body.querySelectorAll('button, select, input')).find((x) => !x.disabled); if (first) { try { first.focus({ preventScroll: true }); } catch (e) { /* not essential */ } } }
        return true;
    }

    render() {
        if (!this.cfg) return;
        $('ipanelmoney').innerHTML = `Money: <b>$${Math.round(this.game.money).toLocaleString('en-US')}</b>`;
        // (the keyboard's and the controller's place in the window is kept: the button that was
        // chosen is drawn again, and a second press of Enter or A must find it)
        const a = document.activeElement, had = a && a !== document.body && this.el.contains(a) ? a : null;
        const all = () => Array.from(this.body.querySelectorAll('button, select, input')).filter((x) => !x.disabled);
        const at = had && this.body.contains(had) ? all().indexOf(had) : -1;
        const d = had && had.dataset ? { do: had.dataset.do, v: had.dataset.v } : null;
        this.body.innerHTML = keysInHTML(this.game, this.cfg.render());      // (a key a text names is drawn as the key or button it is on now)
        const inp = this.game.input;
        if (at >= 0 || (!had && inp && inp.lastDevice === 'gamepad')) {
            const list = all();
            const same = d && d.do !== undefined ? list.find((x) => x.dataset.do === d.do && x.dataset.v === d.v) : null;
            const to = same || list[Math.min(Math.max(at, 0), list.length - 1)];
            if (to) { try { to.focus({ preventScroll: true }); } catch (e) { /* not essential */ } }
        }
    }

    update(dt) { if (this.cfg && this.cfg.update) this.cfg.update(dt); }

    close() {
        const g = this.game, cfg = this.cfg;
        if (!cfg) return;
        this.cfg = null;
        if (g.state === 'modal') {
            g.state = 'playing';
            g.modal = null;
            g.ui.hideAll();
            g.ui.showHud(true);
            g.canvas.focus();
            g.input.clearButtons();
            if (g.weapons) g.weapons.refresh();
        }
        if (cfg.onClose) cfg.onClose();
    }

    // Pay or say why not.
    pay(price) {
        const g = this.game;
        if (price > g.money) {
            g.ui.message(`Not enough money: that costs $${Math.round(price).toLocaleString('en-US')}`, 2.5);
            if (g.audio) g.audio.beep(3);
            return false;
        }
        g.money -= price;
        if (g.audio && price > 0) g.audio.cash();
        return true;
    }
}

export const btn = (what, v, label, price, money, on = false, extra = '') => `<button data-do="${what}" data-v="${v}" ${extra} class="${on ? 'on' : ''} ${price > money && !on ? 'cant' : ''}">${label}${price ? ` <small>$${Math.round(price).toLocaleString('en-US')}</small>` : ''}</button>`;
