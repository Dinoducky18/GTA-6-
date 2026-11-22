// A small window over the game for the things done indoors: a shop counter, a lift, a
// hotel desk, a car on a showroom floor. The world goes on behind it; Esc or the button
// closes it. One at a time.
//
//   game.panel.open({ title, render: () => html, act: (dataset) => {}, onClose, update: (dt) => {}, wide })
// Buttons in the html carry data-do (and whatever else act() wants to read).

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
        return true;
    }

    render() {
        if (!this.cfg) return;
        $('ipanelmoney').innerHTML = `Money: <b>$${Math.round(this.game.money).toLocaleString('en-US')}</b>`;
        this.body.innerHTML = this.cfg.render();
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
