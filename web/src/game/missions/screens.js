// The missions' screens, built from the shared classes of the interface (style.css):
//   - the mission list (pause menu "Missions", or O in play): every mission and heist by
//     county, what is done and the best time, a route to where each starts, replays;
//   - a heist's planning board: the approach, who of the four does which part, the hired
//     driver, hacker and gunman with their skill and cut, the set-ups and what they
//     bring, the projected take, and "Start the job";
//   - the end of a mission: passed (time, damage taken, stars, money, reputation, the
//     heist's split) or failed (why), with Retry from the checkpoint and Quit.
// Every screen is a `.screen.panel` > `.panelbox`, so the keyboard, the mouse and the
// gamepad move through it as through the others.

import { HEISTS } from './data.js';
import { SPECIALISTS, specialist, PLAYERS, CAST } from './cast.js';
import { ACTS, ENDINGS } from './campaign.js';
import { COUNTY_LONG } from '../../data/miami.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const fmtT = (s) => { const m = Math.floor(s / 60), x = Math.floor(s % 60); return `${m}:${x < 10 ? '0' : ''}${x}`; };
const bar = (k) => `<span class="skillbar"><i style="width:${Math.round(k * 100)}%"></i></span>`;

export class MissionScreens {
    constructor(game, M) {
        this.game = game; this.M = M;
        const ui = game.ui;
        const host = document.getElementById('record') ? document.getElementById('record').parentNode : document.getElementById('app');
        const make = (id, cls, inner) => {
            let el = document.getElementById(id);
            if (!el) { el = document.createElement('div'); el.id = id; el.className = `screen panel hidden ${cls || ''}`.trim(); el.innerHTML = inner; host.appendChild(el); }
            if (!ui.screens.includes(id)) ui.screens.push(id);
            el.addEventListener('click', (e) => {
                const b = e.target.closest('button[data-act]');
                if (b && ui.handlers[b.dataset.act]) { ui.handlers[b.dataset.act](b); return; }
                const d = e.target.closest('[data-do]');
                if (d && !d.classList.contains('cant')) this.act(d.dataset);
            });
            return el;
        };
        make('missions', '', '<div class="panelbox wide withfoot mlistbox"><h2>Missions</h2><div id="mlistbody"></div><div class="menu row sticky"><button data-act="back">Back</button></div></div>');
        make('heistboard', '', '<div class="panelbox wide withfoot hboardbox"><h2 id="hbtitle">Planning board</h2><div id="hbbody" class="hboard"></div><div class="menu row sticky"><button data-do="hstart" id="hbstart" class="primary">Start the job</button><button data-do="hclose">Leave the board</button></div></div>');
        make('missionend', '', '<div class="panelbox withfoot mendbox"><h2 id="metitle">Mission passed</h2><div id="mebody"></div><div class="menu row sticky" id="mefoot"></div></div>');
        make('mchoice', '', '<div class="panelbox mendbox"><h2>A choice</h2><p id="mcprompt" class="mwhy"></p><div class="menu" id="mcopts"></div></div>');
        // the flash of a photograph
        if (!document.getElementById('mflash')) { const f = document.createElement('div'); f.id = 'mflash'; document.getElementById('app').appendChild(f); }
        // "Missions" in the pause menu, under the criminal record
        const pm = document.getElementById('pausemenu');
        if (pm && !pm.querySelector('[data-act="missions"]')) {
            const b = document.createElement('button'); b.dataset.act = 'missions'; b.textContent = 'Missions';
            const rec = pm.querySelector('[data-act="record"]');
            if (rec) rec.after(b); else pm.appendChild(b);
        }
        ui.on('missions', () => { ui.push('missions'); this.renderList(); });
        this.filter = 'all';
    }

    // ------------------------------------------------------------------ the list
    key() {
        const g = this.game;
        if (g.state !== 'playing') return;
        g.pause();
        g.ui.push('missions');
        this.renderList();
    }
    renderList() {
        const M = this.M, list = M.list(), st = M.state;
        const missions = list.filter((d) => d.kind === 'story' || d.kind === 'side');
        const heists = list.filter((d) => d.kind === 'heist');
        const chip = (l, v, c = '') => `<span class="chip ${c}">${l} <b>${v}</b></span>`;
        const act = ACTS[M.currentAct() - 1];
        const ending = st.ending ? ENDINGS[st.ending] : null;
        let h = `<div class="chips">${chip('Story', ending ? `ended: ${ending.name}` : `Act ${act.n}, ${act.name}`)}${chip('Missions', `${missions.filter((d) => d.done).length}/${missions.length}`)}${chip('Heists', `${heists.filter((d) => d.done).length}/${heists.length}`)}${chip('Reputation', st.rep)}</div>`;
        h += `<p class="note">${esc(ending ? ending.text : act.blurb)}</p>`;
        // CREW HEIST LABELS (game/crewcall.js): the crew heists have a tab and a name of their own
        const tagOf = (d) => (M.heistTag ? M.heistTag(M.defs.get(d.id)) : null);
        h += `<div class="tabs mtabs">${['all', 'open', 'done', 'heists', 'crew'].map((f) => `<button data-do="filter" data-v="${f}" class="${this.filter === f ? 'on' : ''}">${{ all: 'All', open: 'To do', done: 'Done', heists: 'Heists', crew: 'Crew heists' }[f]}</button>`).join('')}</div>`;
        const show = (d) => this.filter === 'all' || (this.filter === 'open' && !d.done && d.kind !== 'setup') || (this.filter === 'done' && d.done) || (this.filter === 'heists' && (d.kind === 'heist' || d.kind === 'setup') && !(tagOf(d) || {}).crew) || (this.filter === 'crew' && !!(tagOf(d) || {}).crew);
        for (let c = 0; c < 3; c++) {
            const rows = list.filter((d) => d.county === c && show(d));
            if (!rows.length) continue;
            h += `<h3 class="mcounty">${esc(COUNTY_LONG[c])}</h3><div class="list">`;
            for (const d of rows) {
                const tg = tagOf(d);
                const kind = tg ? `<b class="crewtag${tg.crew ? '' : ' solo'}">${tg.kind}</b>` : d.kind === 'heist' ? 'Heist' : d.kind === 'setup' ? 'Heist set-up' : d.kind === 'story' ? 'Story' : 'Side job';
                const who = d.who ? `for ${d.who.map((i) => PLAYERS[i]).join(' or ')}` : 'anyone of the four';
                const state = d.done ? `done${d.best ? `, best ${fmtT(d.best)}` : ''}` : d.locked ? 'locked' : 'open';
                const acts = [];
                if (d.start && !d.done) acts.push(`<button class="btn small" data-do="route" data-v="${d.id}">Route</button>`);
                if (d.kind === 'heist' && !d.locked) acts.push(`<button class="btn small" data-do="board" data-v="${d.id}">Board</button>`);
                if (d.done && d.kind !== 'heist') acts.push(`<button class="btn small" data-do="replay" data-v="${d.id}">Replay</button>`);
                h += `<div class="item${d.done ? ' mdone' : d.locked ? ' mlocked' : ''}"><div class="what"><b>${esc(d.name)}${d.offered && !d.done ? ` <span class="mtag">from ${esc(d.offered)}</span>` : ''}</b><span>${d.act ? `Act ${d.act} · ` : ''}${kind} · ${esc(d.giver)} · ${who} · ${state}${d.locked && d.why ? ` (${esc(d.why)})` : ''}</span><span>${esc(d.blurb)}</span></div><div class="acts">${acts.join('')}</div></div>`;
            }
            h += '</div>';
        }
        document.getElementById('mlistbody').innerHTML = h;
    }

    // ------------------------------------------------------------------ the planning board
    board(id) {
        const g = this.game, M = this.M;
        const h = HEISTS.find((x) => x.id === id);
        if (!h) return;
        if (M.current) { g.ui.message('Finish the mission under way first', 2.5); return; }
        this.heist = h;
        if (g.state === 'paused') { this.fromPause = true; g.ui.push('heistboard'); }
        else {
            if (g.state !== 'playing') return;
            this.fromPause = false;
            g.state = 'modal'; g.modal = this;
            if (g.weapons) g.weapons.hide();
            g.input.releaseLock(); g.input.clearButtons();
            if (g.mode === 'drive' && g.vehicle) { g.vehicle.controls.throttle = 0; g.vehicle.controls.brake = 1; }
            g.ui.show('heistboard'); g.ui.showHud(false);
        }
        this.renderBoard();
    }
    close() {
        const g = this.game;
        if (this.endShown) { this.endAct(this.endFail ? 'quit' : 'ok'); return; }
        if (this.fromPause) { g.ui.pop(); return; }
        if (g.state !== 'modal') return;
        g.state = 'playing'; g.modal = null;
        g.ui.hideAll(); g.ui.showHud(true);
        g.canvas.focus(); g.input.clearButtons();
        if (g.weapons) g.weapons.refresh();
    }
    renderBoard() {
        const M = this.M, h = this.heist, p = M.plan(h.id), g = this.game;
        document.getElementById('hbtitle').textContent = `${h.name}: the planning board`;
        const R = g.roster;
        let s = `<p class="small">${esc(h.blurb)} <span class="note">${esc(CAST[h.giver] ? CAST[h.giver].name : '')} runs the board.</span></p>`;
        // approach
        s += `<div class="hsec"><h3>Approach</h3><div class="menu row">${['quiet', 'loud'].map((a) => `<button data-do="approach" data-v="${a}" class="btn${p.approach === a ? ' on' : ''}">${a === 'quiet' ? 'Quiet: masks, cameras off, power cut' : 'Loud: guns, alarm, five stars'}</button>`).join('')}</div>`;
        s += `<p class="note">Base take: ${money(h.base[p.approach])}. A quiet job that the police hear about goes loud and loses a seventh.</p></div>`;
        // parts for the four
        s += '<div class="hsec"><h3>The crew: who does what</h3>';
        for (const [role, what] of Object.entries(h.roles)) {
            s += `<div class="hrow"><span class="hlabel">${esc(what)}</span>${PLAYERS.map((n, i) => {
                const sk = R ? R.chars[i].def.skills : null;
                const tip = sk ? `driving ${Math.round(sk.driving * 100)}, shooting ${Math.round(sk.shooting * 100)}, stealth ${Math.round(sk.stealth * 100)}` : '';
                return `<button data-do="role" data-r="${role}" data-v="${i}" class="btn small${p.roles[role] === i ? ' on' : ''}" title="${tip}">${n}</button>`;
            }).join('')}</div>`;
        }
        s += '<p class="note">Stealth makes a safe quicker; the job switches between the people you choose.</p></div>';
        // hired hands
        s += '<div class="hsec"><h3>Hired hands</h3>';
        let cut = 0;
        for (const role of h.crew) {
            s += `<div class="hcrew"><span class="hlabel">${role[0].toUpperCase() + role.slice(1)}</span><div class="list">`;
            for (const sp of SPECIALISTS.filter((x) => x.role === role)) {
                const on = p.crew[role] === sp.id, can = M.hireable(sp);
                if (on) cut += sp.cut;
                s += `<div class="item${on ? ' on' : ''}"><div class="what"><b>${esc(sp.name)} ${bar(sp.skill)}</b><span>${esc(sp.note)}${can ? '' : ' (beat the Gulls\' run first)'}</span></div><div class="acts"><button data-do="hire" data-r="${role}" data-v="${sp.id}" class="btn small${on ? ' on' : ''}${can ? '' : ' cant'}">${Math.round(sp.cut * 100)} %</button></div></div>`;
            }
            s += '</div></div>';
        }
        s += '</div>';
        // set-ups
        s += '<div class="hsec"><h3>Set-ups</h3><div class="list">';
        for (const su of h.setups) {
            const done = M.isDone(su.id), need = su.for === 'both' || su.for === p.approach;
            s += `<div class="item${done ? ' mdone' : ''}"><div class="what"><b>${esc(su.name)}${done ? ' ✓' : ''}</b><span>${esc(su.blurb)} · ${su.for === 'both' ? 'needed for either approach' : `needed for the ${su.for} way`}${!need && !done ? ' (not needed now)' : ''}</span></div><div class="acts">${done ? '' : `<button data-do="route" data-v="${su.id}" class="btn small">Route</button>`}</div></div>`;
        }
        s += '</div></div>';
        const ready = M.ready(h);
        const net = h.base[p.approach] * (1 - cut);
        const parts = new Set(Object.values(p.roles)).size;
        s += `<div class="chips hsum"><span class="chip">Take <b>${money(h.base[p.approach])}</b></span><span class="chip">Hired hands <b>${Math.round(cut * 100)} %</b></span><span class="chip money">Each of ${parts} <b>${money(net / Math.max(1, parts))}</b></span>${p.lastTake ? `<span class="chip">Last time <b>${money(p.lastTake)}</b></span>` : ''}</div>`;
        if (!ready) s += '<p class="note">Do the set-ups needed for this approach first (their markers are on the map).</p>';
        if (new Set(Object.values(p.roles)).size < Object.keys(h.roles).length) s += '<p class="note">Choose a different person for each part.</p>';
        document.getElementById('hbbody').innerHTML = s;
        const okRoles = new Set(Object.values(p.roles)).size === Object.keys(h.roles).length;
        const btn = document.getElementById('hbstart');
        btn.classList.toggle('cant', !(ready && okRoles));
        btn.textContent = M.isDone(h.id) ? 'Do it again' : 'Start the job';
    }

    // ------------------------------------------------------------------ the end of a mission
    result(r) {
        const g = this.game;
        this.endShown = true; this.endFail = !r.pass;
        document.getElementById('metitle').textContent = r.pass ? `${r.name}: passed` : `${r.name}: failed`;
        let h = '';
        if (r.pass) {
            const chip = (l, v, c = '') => `<span class="chip ${c}">${l} <b>${v}</b></span>`;
            h += `<div class="chips">${chip('Time', fmtT(r.time))}${r.best ? chip('Best', fmtT(r.best)) : ''}${chip('Taken down', r.kills)}${chip('Damage taken', r.hurt)}${chip('Most stars', r.stars)}${chip('Paid', money(r.money), 'money')}${r.rep ? chip('Reputation', `+${r.rep}`) : ''}${r.retries ? chip('Retries', r.retries) : ''}</div>`;
            if (!r.first) h += '<p class="note">A replay pays a third of the first time.</p>';
            if (r.lines && r.lines.length) h += `<ul class="mlines">${r.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
        } else h += `<p class="mwhy">${esc(r.why)}</p><p class="note">Retry starts again from the last checkpoint.</p>`;
        document.getElementById('mebody').innerHTML = h;
        document.getElementById('mefoot').innerHTML = r.pass ? '<button data-do="endok" class="primary">Continue</button>' : '<button data-do="endretry" class="primary">Retry</button><button data-do="endquit">Quit</button>';
        if (g.state === 'playing') {
            g.state = 'modal'; g.modal = this;
            g.input.releaseLock(); g.input.clearButtons();
            if (g.weapons) g.weapons.hide();
        }
        g.ui.show('missionend'); g.ui.showHud(false);
    }
    endAct(what) {
        const g = this.game, M = this.M;
        this.endShown = false;
        if (g.state === 'modal') { g.state = 'playing'; g.modal = null; }
        g.ui.hideAll(); g.ui.showHud(true); g.canvas.focus(); g.input.clearButtons();
        if (g.weapons) g.weapons.refresh();
        if (what === 'retry') M.retry();
        else if (what === 'quit') M.abort();
    }

    // ------------------------------------------------------------------ a choice the story remembers
    choice(def, cb) {
        const g = this.game;
        this.choiceCb = cb;
        document.getElementById('mcprompt').textContent = def.prompt || '';
        document.getElementById('mcopts').innerHTML = def.options.map((o, i) => `<button data-do="choose" data-v="${esc(o.v)}" class="${i === 0 ? 'primary' : ''}">${esc(o.label)}</button>`).join('');
        if (g.state === 'playing') { g.state = 'modal'; g.modal = { close: () => {}, choice: true }; g.input.releaseLock(); g.input.clearButtons(); if (g.weapons) g.weapons.hide(); }
        g.ui.show('mchoice'); g.ui.showHud(false);
        this.choiceShown = true;
    }
    closeChoice() {
        const g = this.game;
        if (!this.choiceShown) return;
        this.choiceShown = false; this.choiceCb = null;
        if (g.state === 'modal' && g.modal && g.modal.choice) { g.state = 'playing'; g.modal = null; }
        g.ui.hideAll(); g.ui.showHud(true); g.canvas.focus(); g.input.clearButtons();
        if (g.weapons) g.weapons.refresh();
    }

    // ------------------------------------------------------------------ buttons
    act(d) {
        const g = this.game, M = this.M;
        if (g.audio) g.audio.click();
        if (d.do === 'choose') { const cb = this.choiceCb; if (cb) cb(d.v); this.closeChoice(); return; }
        if (d.do === 'filter') { this.filter = d.v; this.renderList(); return; }
        if (d.do === 'route') {
            const def = M.defs.get(d.v), p = def && M.startOf(def);
            if (p) { g.nav.setWaypoint(p.x, p.z, def.name, { quiet: true }); g.ui.toast(`Route set: *${def.name}*`, { kind: 'nav', key: 'nav', secs: 2.5 }); }
            if (g.state === 'paused') { this.renderList(); g.drawPauseMap(); }
            return;
        }
        if (d.do === 'replay') { if (g.state === 'paused') g.resume(); M.start(d.v, { replay: true }); return; }
        if (d.do === 'board') { this.board(d.v); return; }
        const h = this.heist;
        if (!h) return;
        const p = M.plan(h.id);
        if (d.do === 'approach') p.approach = d.v;
        else if (d.do === 'role') p.roles[d.r] = +d.v;
        else if (d.do === 'hire') { const s = specialist(d.v); if (s && M.hireable(s)) p.crew[d.r] = d.v; }
        else if (d.do === 'hclose') { this.close(); return; }
        else if (d.do === 'hstart') {
            if (!M.ready(h)) return;
            if (this.fromPause) { g.ui.stack = []; g.resume(); } else this.close();
            M.start(h.id, { force: true });
            return;
        }
        else if (d.do === 'endok') { this.endAct('ok'); return; }
        else if (d.do === 'endretry') { this.endAct('retry'); return; }
        else if (d.do === 'endquit') { this.endAct('quit'); return; }
        this.renderBoard();
    }
}
