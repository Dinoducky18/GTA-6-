// The final heist's planning board: the way in (each opened by its prep job), the way out,
// who does what, the projected take and the crew's loyalty, and "Start the job".
// A `.screen.panel` like the missions' own screens, so the keyboard, the mouse and the
// gamepad move through it the same way.

import { FINALE_TAKE } from '../story/chapters_c1.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const ROLES = { tunnel: ['Tomas drills', 'Dez keeps the truck', 'Lena watches the street', 'Mara drives'], loud: ['Dez sets off the city', 'Lena takes the door', 'Tomas opens the vault', 'Mara drives'], inside: ['Lena walks in as the auditor', 'Tomas opens the vault', 'Dez carries', 'Mara drives'] };

export class FinaleBoard {
    constructor(game, F) {
        this.game = game; this.F = F; this.shown = false;
        if (typeof document === 'undefined') return;
        const ui = game.ui;
        const host = document.getElementById('record') ? document.getElementById('record').parentNode : document.getElementById('app');
        let el = document.getElementById('finaleboard');
        if (!el) {
            el = document.createElement('div'); el.id = 'finaleboard'; el.className = 'screen panel hidden';
            el.innerHTML = '<div class="panelbox wide withfoot hboardbox"><h2>The Meridian Job: the planning board</h2><div id="fbbody" class="hboard"></div><div class="menu row sticky"><button data-fdo="start" id="fbstart" class="primary">Start the job</button><button data-fdo="close">Leave the board</button></div></div>';
            host.appendChild(el);
            el.addEventListener('click', (e) => { const d = e.target.closest('[data-fdo]'); if (d && !d.classList.contains('cant')) this.act(d.dataset); });
        }
        if (ui && ui.screens && !ui.screens.includes('finaleboard')) ui.screens.push('finaleboard');
        this.el = el;
    }
    open() {
        const g = this.game;
        if (g.missions && g.missions.current) { g.ui.message('Finish the mission under way first', 2.5); return false; }
        if (g.state === 'paused') { this.fromPause = true; g.ui.push('finaleboard'); }
        else {
            if (g.state !== 'playing') return false;
            this.fromPause = false;
            g.state = 'modal'; g.modal = this;
            if (g.weapons) g.weapons.hide();
            g.input.releaseLock(); g.input.clearButtons();
            if (g.mode === 'drive' && g.vehicle) { g.vehicle.controls.throttle = 0; g.vehicle.controls.brake = 1; }
            g.ui.show('finaleboard'); g.ui.showHud(false);
        }
        this.shown = true;
        this.render();
        return true;
    }
    close() {
        const g = this.game;
        this.shown = false;
        if (this.fromPause) { g.ui.pop(); return; }
        if (g.state !== 'modal') return;
        g.state = 'playing'; g.modal = null;
        g.ui.hideAll(); g.ui.showHud(true);
        if (g.canvas) g.canvas.focus();
        g.input.clearButtons();
        if (g.weapons) g.weapons.refresh();
    }
    render() {
        const F = this.F, o = F.options(), p = F.plan, L = F.loyalty(), f = F.M.state.flags;
        const row = (k, x, on) => `<button class="item hbopt${on ? ' on' : ''}${x.open ? '' : ' cant'}" data-fdo="pick" data-k="${k}" data-v="${x.id}"><div class="what"><b>${esc(x.name)}${on ? ' &#10003;' : ''}</b><span>${esc(x.note)}</span>${x.open ? '' : `<span class="mwhy">${esc(x.why)}</span>`}</div></button>`;
        let h = '<p class="small">Ashgrove\'s private vault under the Civic Centre. Each prep job opens a way in or a way out. <span class="note">Ines runs the board.</span></p>';
        if (f.c1_lead) h += `<p class="note">The crew asked for it ${f.c1_lead === 'loud' ? 'loud' : 'quiet'} (chapter 5).</p>`;
        h += '<h3>The way in</h3><div class="list">' + o.plans.map((x) => row('plan', x, p.plan === x.id)).join('') + '</div>';
        h += '<h3>The way out</h3><div class="list">' + o.escapes.map((x) => row('esc', x, p.esc === x.id)).join('') + '</div>';
        if (p.plan) h += `<h3>Who does what</h3><p class="small">${ROLES[p.plan].map(esc).join(' · ')}</p>`;
        const take = p.plan ? FINALE_TAKE[p.plan] : 0;
        const mood = L.score >= 4 ? 'solid: they would follow you anywhere' : L.score >= 0 ? 'steady, for now' : 'shaky: somebody is counting the bags';
        h += `<div class="chips"><span class="chip money">Projected take <b>${p.plan ? money(take) : '-'}</b></span><span class="chip">Split <b>4 ways</b></span><span class="chip">Crew loyalty <b>${L.score >= 0 ? '+' : ''}${L.score}</b></span></div><p class="note">Crew mood: ${esc(mood)}.</p>`;
        const why = F.why();
        if (why) h += `<p class="mwhy">${esc(why)}</p>`;
        const body = document.getElementById('fbbody');
        if (body) body.innerHTML = h;
        const b = document.getElementById('fbstart');
        if (b) b.classList.toggle('cant', !!why);
    }
    act(d) {
        const g = this.game;
        if (g.audio && g.audio.click) g.audio.click();
        if (d.fdo === 'pick') { this.F.choose(d.k, d.v); this.render(); return; }
        if (d.fdo === 'close') { this.close(); return; }
        if (d.fdo === 'start') {
            if (this.F.why()) { this.render(); return; }
            if (this.fromPause) { g.ui.stack = []; g.resume(); this.shown = false; } else this.close();
            this.F.go();
        }
    }
}
