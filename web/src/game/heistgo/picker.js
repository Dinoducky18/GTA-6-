// The one-screen "change crew" of a heist started the new way (game/heistgo/index.js). Never needed: the crew is chosen
// by sensible defaults. Opened with E while the crew drives in, or from the mission list's button. On it:
//   - quiet or loud
//   - the heists of two of you (the story's, Cyrus Bellwether's): who takes the wheel, and the hired driver, hacker
//     and gunman (each with their skill and cut)
//   - "The Four": who drives, who opens the vault and who keeps the room (once the car is on its way, the parts stay)
// The choices go into the heist's plan (the missions' save), marked as picked so the defaults leave them alone.
//
//   picker.open(id, during)   picker.act(what, value, role)   picker.close()

import { SPECIALISTS, specialist, PLAYERS } from '../missions/cast.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v) => `${Math.round(v * 100)} %`;
const ROLE4 = { driver: 'Driver', hacker: 'Vault and hacker', gunman: 'Crowd and the gun' };

export class CrewPicker {
    constructor(game, G) {
        this.game = game; this.G = G;
        this.el = null; this.id = null; this.open_ = false;
    }
    make() {
        if (this.el) return this.el;
        const host = document.getElementById('app') || document.body;
        const el = this.el = document.createElement('div');
        el.id = 'crewpick'; el.className = 'screen panel hidden';
        el.innerHTML = '<div class="panelbox wide withfoot"><h2 id="cptitle">Change the crew</h2><div id="cpbody"></div><div class="menu row sticky"><button data-cp="done" class="primary">Go with this crew</button></div></div>';
        host.appendChild(el);
        el.addEventListener('click', (e) => { const b = e.target.closest('[data-cp]'); if (b) this.act(b.dataset.cp, b.dataset.v, b.dataset.r); });
        if (!document.getElementById('crewpick-style')) {
            const s = document.createElement('style'); s.id = 'crewpick-style';
            s.textContent = '#crewpick .cprow{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}#crewpick .cplab{min-width:150px;opacity:.85}#crewpick .note{opacity:.7;font-size:.9em}#crewpick .btn.on{outline:2px solid #ffc837}';
            document.head.appendChild(s);
        }
        return el;
    }
    plan(def) { const M = this.game.missions; return def.track === 'four' && M.four ? M.four.planOf({ def }) : M.plan(def.id); }
    open(id, during = false) {
        const g = this.game, M = g.missions, def = M.defs.get(id);
        if (!def || def.kind !== 'heist') return false;
        if (def.track === 'grand') { g.ui.message('All twenty-four are coming: the teams are set by their skills', 3); return false; }
        this.id = id; this.during = !!during;
        this.make();
        if (g.state === 'paused') { this.fromPause = true; }
        else {
            if (g.state !== 'playing') return false;
            this.fromPause = false;
            g.state = 'modal'; g.modal = this;
            if (g.input) { g.input.releaseLock(); g.input.clearButtons(); }
            if (g.mode === 'drive' && g.vehicle) { g.vehicle.controls.throttle = 0; g.vehicle.controls.brake = 1; }
            g.ui.showHud(false);
        }
        this.el.classList.remove('hidden');
        this.open_ = true;
        this.render();
        return true;
    }
    close() {
        const g = this.game;
        if (!this.open_) return;
        this.open_ = false;
        this.el.classList.add('hidden');
        if (this.fromPause) return;
        if (g.state === 'modal' && g.modal === this) { g.state = 'playing'; g.modal = null; g.ui.showHud(true); if (g.canvas) g.canvas.focus(); if (g.input) g.input.clearButtons(); }
    }
    update() { /* (nothing each frame) */ }
    name(i) { return this.G.name(i); }
    render() {
        const g = this.game, M = g.missions, def = M.defs.get(this.id), p = this.plan(def), R = g.roster;
        const m = M.current && M.current.def.id === this.id ? M.current : null;
        const approach = m ? (m.quietOut ? 'quiet' : m.approach) : p.approach;
        document.getElementById('cptitle').textContent = `${def.name}: the crew`;
        let s = `<p class="note">Nothing here has to be changed: the crew is already the best one available. ${this.during ? 'They are on their way.' : 'Go to the place and they will meet you there.'}</p>`;
        s += `<div class="cprow"><span class="cplab">Approach</span>${['quiet', 'loud'].map((a) => `<button class="btn small${approach === a ? ' on' : ''}" data-cp="approach" data-v="${a}">${a === 'quiet' ? 'Quiet' : 'Loud'}</button>`).join('')}</div>`;
        const others = [0, 1, 2, 3].filter((i) => i !== g.who && !(M.state.lost || []).includes(i));
        const sk = (i, k) => (R && R.chars[i] ? R.chars[i].def.skills[k] || 0 : 0);
        if (def.track === 'four') {
            const locked = !!m;
            for (const role of ['driver', 'hacker', 'gunman']) {
                s += `<div class="cprow"><span class="cplab">${ROLE4[role]}</span>${others.map((i) => `<button class="btn small${p.roles[role] === i ? ' on' : ''}${locked ? ' cant' : ''}" data-cp="${locked ? '' : 'role4'}" data-r="${role}" data-v="${i}">${esc(this.name(i))} (${pct(sk(i, role === 'driver' ? 'driving' : role === 'hacker' ? 'stealth' : 'shooting'))})</button>`).join('')}</div>`;
            }
            if (locked) s += '<p class="note">The car is on its way: who does what stays as it is for this job.</p>';
        } else {
            if (def.roles && 'wheel' in def.roles) s += `<div class="cprow"><span class="cplab">At the wheel</span>${others.map((i) => `<button class="btn small${p.roles.wheel === i ? ' on' : ''}${m ? ' cant' : ''}" data-cp="${m ? '' : 'wheel'}" data-v="${i}">${esc(this.name(i))} (driving ${pct(sk(i, 'driving'))})</button>`).join('')}</div>`;
            for (const r of def.crew || []) {
                const list = SPECIALISTS.filter((x) => x.role === r && M.hireable(x));
                s += `<div class="cprow"><span class="cplab">Hired ${r}</span>${list.map((x) => `<button class="btn small${p.crew[r] === x.id ? ' on' : ''}" data-cp="hire" data-r="${r}" data-v="${x.id}" title="${esc(x.note)}">${esc(x.name)} · skill ${pct(x.skill)} · cut ${pct(x.cut)}</button>`).join('')}</div>`;
            }
        }
        document.getElementById('cpbody').innerHTML = s;
    }
    act(what, v, r) {
        const g = this.game, M = g.missions, def = M.defs.get(this.id);
        if (!def) return this.close();
        const p = this.plan(def), m = M.current && M.current.def.id === this.id ? M.current : null;
        if (what === 'done') return this.close();
        if (what === 'approach' && (v === 'quiet' || v === 'loud')) {
            p.approach = v;
            if (m && !m.quietOut) { m.approach = v; if (m.heist) m.heist.plan.approach = v; m.wentLoud = false; if (M.four && M.four.squad && def.track === 'four') M.four.squad.wentLoud = v === 'loud'; }
        } else if (what === 'hire' && specialist(v) && specialist(v).role === r) {
            p.crew[r] = v;
            if (m && m.heist) m.heist.plan.crew = { ...m.heist.plan.crew, [r]: v };
        } else if (what === 'wheel') {
            const i = +v;
            if (i >= 0 && i < 4 && i !== g.who) { p.roles.wheel = i; p.roles.inside = g.who; }
        } else if (what === 'role4') {
            const i = +v, old = p.roles[r];
            const k = Object.keys(p.roles).find((x) => p.roles[x] === i);
            if (k) p.roles[k] = old;
            p.roles[r] = i;
        } else return;
        p.goPicked = true;
        this.render();
    }
}
void PLAYERS;
