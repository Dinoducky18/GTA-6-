// Screens: the criminal record (what was done, who saw it, what the police were told and
// what was pinned on the player; from the pause menu, or J), and the shops that belong to
// crime: hardware and fuel (petrol, a lighter, petrol bombs, spray paint, lock picks, a
// bat, a knife, a crowbar) and the clothes shops (other clothes are the quickest way to
// stop fitting a description).

import { GUNS } from '../data/guns.js';
import { gunOf } from '../game/weapondata.js';
import { CRIME, STATUS } from './law.js';
import { TOOLS } from './cartheft.js';
import { usd } from '../game/prices.js';

const $ = (id) => document.getElementById(id);
const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HARDWARE = ['jerrycan', 'lighter', 'molotov', 'spraycan', 'lockpick', 'crowbar', 'bat', 'knife'];
const BLURB = {
    jerrycan: 'Five litres. Pour it (hold left mouse), then light it. G beside a car siphons a refill.',
    lighter: 'Lights petrol, grass, bins and benches.',
    molotov: 'Thrown (left mouse): breaks and burns where it lands.',
    spraycan: 'Hold left mouse at a wall.',
    lockpick: 'Five picks. E at the door of a house, or of a shop after dark.',
    crowbar: 'Forces doors more quietly than a boot; swings like a bat.',
    bat: 'Two or three blows put someone down.',
    knife: 'Quick and quiet.',
};
// (round 31: 2026 dollars, prices.js) the outfits and the refills at old (about 2020) shop prices x 'retail'
const REFILL = usd('retail', 15), PICKS = usd('retail', 60);
export const OUTFITS = [
    { id: 'hoodie', name: 'Grey hoodie and jeans', shirt: 0x6e737b, pants: 0x2a3a5a, sleeves: 1, shorts: false, price: usd('retail', 60) },
    { id: 'suit', name: 'Black suit', shirt: 0x15171c, pants: 0x15171c, sleeves: 1, shorts: false, price: usd('retail', 320) },
    { id: 'hivis', name: 'Hi-vis jacket and work trousers', shirt: 0xd8e020, pants: 0x3a3a3a, sleeves: 1, shorts: false, price: usd('retail', 45) },
    { id: 'track', name: 'Red tracksuit', shirt: 0xb02a2a, pants: 0xb02a2a, sleeves: 1, shorts: false, price: usd('retail', 80) },
    { id: 'chinos', name: 'White shirt and chinos', shirt: 0xf2f2f2, pants: 0xa09070, sleeves: 0, shorts: false, price: usd('retail', 110) },
    { id: 'parka', name: 'Green parka', shirt: 0x2a7a4a, pants: 0x1a1a1a, sleeves: 1, shorts: false, price: usd('retail', 140) },
    { id: 'beach', name: 'Orange shirt and shorts', shirt: 0xf08a3a, pants: 0x8a8070, sleeves: 0, shorts: true, price: usd('retail', 50) },
    { id: 'overalls', name: 'Navy overalls', shirt: 0x16335f, pants: 0x16335f, sleeves: 1, shorts: false, price: usd('retail', 70) },
];

export class RecordScreen {
    constructor(game, crimes) {
        this.game = game;
        this.crimes = crimes;
        const ui = game.ui;
        for (const id of ['record', 'store']) {
            if (!ui.screens.includes(id)) ui.screens.push(id);
            $(id).addEventListener('click', (e) => {
                const b = e.target.closest('button[data-act]');
                if (b && ui.handlers[b.dataset.act]) { ui.handlers[b.dataset.act](b); return; }
                const d = e.target.closest('[data-do]');
                if (d) this.act(d.dataset);
            });
        }
        ui.on('record', () => { ui.push('record'); this.render(); });
        ui.on('leavestore', () => this.close());
        this.kind = null;
        // the shops
        for (const p of [...crimes.places.hardware, ...crimes.places.clothes]) this.adopt(p);
    }

    // A hardware or a clothes shop: a marker at its door.
    adopt(p) {
        const game = this.game;
        if (!game.activities || p.marker) return;
        const hw = p.kind === 'hardware';
        const m = game.activities.addMarker(p.kind, p.x + p.out.x * 0.9, p.z + p.out.z * 0.9, 1.8, { name: p.name, foot: true });
        m.use = () => this.open(p.kind, p);
        m.hint = hw ? `E: ${p.name} (petrol, lighter, petrol bombs, spray paint, lock picks, tools)` : `E: ${p.name} (clothes: a change of them and the police no longer know you by sight)`;
        m.hintDrive = `${p.name}: get out and walk in`;
        p.marker = m;
        if (game.parked) game.parked.clearAround(m.x, m.z, 3);
    }

    get L() { return this.game.loadouts[this.game.who]; }

    // ------------------------------------------------------------------ a shop
    open(kind, place) {
        const g = this.game;
        if (g.state !== 'playing' || g.mode !== 'foot') return;
        if (kind !== 'wardrobe' && g.police && g.police.seen && g.police.wanted > 0) { g.ui.message('Not with the police on your heels', 2.5); return; }
        this.kind = kind; this.place = place;
        g.state = 'modal'; g.modal = this;
        g.weapons.hide();
        g.input.releaseLock(); g.input.clearButtons();
        g.player.vel.set(0, 0, 0);
        g.ui.show('store');
        g.ui.showHud(false);
        this.renderStore();
    }
    close() {
        const g = this.game;
        if (g.state !== 'modal') return;
        g.state = 'playing'; g.modal = null;
        g.ui.hideAll();
        g.ui.showHud(true);
        g.canvas.focus();
        g.input.clearButtons();
        g.weapons.refresh();
        g.autosaveSoon('shop');
    }

    btn(what, v, label, price, on = false) {
        const cant = price > this.game.money && !on;
        return `<button data-do="${what}" data-v="${v}" class="btn small${on ? ' on' : ''}${cant ? ' cant' : ''}">${label}${price ? ` <small>${money(price)}</small>` : ''}</button>`;
    }
    // One line of a shop in the shared look (.list > .item: what it is, then the buttons).
    row(name, blurb, state, acts, pre = '') {
        const line = [blurb, state].filter(Boolean).map(esc).join(' · ');
        return `<div class="item"><div class="what"><b>${pre}${esc(name)}</b>${line ? `<span>${line}</span>` : ''}</div><div class="acts">${acts}</div></div>`;
    }

    renderStore() {
        const g = this.game, L = this.L, R = g.roster;
        $('storetitle').textContent = this.kind === 'wardrobe' ? `${R ? R.cur.name : 'Your'}: the wardrobe at home` : this.place.name || 'The fence';
        $('storemoney').innerHTML = `Money: <b>${money(g.money)}</b>`;
        let h = '<div class="list">';
        if (this.kind === 'hardware') {
            for (const id of HARDWARE) {
                const gun = gunOf(id), own = L.has(id), it = L.inv[id];
                let state = '', opts = '';
                if (id === 'jerrycan') { state = own ? `${it.mag}% full` : ''; opts = own ? (it.mag < 100 ? this.btn('fill', id, 'Fill it up', REFILL) : '<span class="small">full</span>') : this.btn('buy', id, 'Buy, full', gun.$); }
                else if (id === 'spraycan') { state = own ? `${Math.round(it.mag)}% left` : ''; opts = own ? (it.mag < 100 ? this.btn('fill', id, 'A new can', REFILL) : '<span class="small">full</span>') : this.btn('buy', id, 'Buy', gun.$); }
                else if (id === 'lockpick') { state = own ? `${it.mag} picks` : ''; opts = own ? (it.mag < 5 ? this.btn('fill', id, 'A new set', PICKS) : '<span class="small">a full set</span>') : this.btn('buy', id, 'Buy', gun.$); }
                else if (id === 'molotov') { const n = own ? it.mag + (L.ammo.bottle || 0) : 0; state = own ? `${n} of 6` : ''; opts = n < 6 ? this.btn(own ? 'bottle' : 'buy', id, own ? 'One more' : 'Buy one', gun.$) : '<span class="small">all you can carry</span>'; }
                else opts = own ? '<span class="small">owned</span>' : this.btn('buy', id, 'Buy', gun.$);
                h += this.row(gun.model, BLURB[id], state, opts);
            }
            h += this.toolRows('hardware');
            h += '</div><p class="note">Melee weapons are on key 0 and tools on key - (or the weapon wheel: Tab). Car tools are used at a car: the prompt says which.</p>';
        } else if (this.kind === 'fence') {
            const B = this.crimes.burglary, n = B.swag.length;
            h += this.row('What is in the bag', n ? B.swag.map((s) => s[0]).join(', ') : 'nothing: break into a house, or a shop after dark', '', n ? this.btn('sell', 1, `Sell the lot: ${money(Math.round(B.value() * this.place.rate))}`, 0) : '');
            h += this.toolRows('fence');
            h += '</div><p class="note">Tools for cars: each is good for so many cars, and an arrest takes them.</p>';
        } else {
            const cur = R ? R.cur : null, own = cur ? cur.wardrobe : [], wearing = cur ? cur.outfit : '';
            const list = this.kind === 'wardrobe' ? OUTFITS.filter((o) => own.includes(o.id)) : OUTFITS;
            if (cur) h += this.row(cur.own.name, `what ${cur.name.split(' ')[0]} usually wears`, '', this.btn('wear', 'own', wearing === 'own' ? 'Wearing it' : 'Put it on', 0, wearing === 'own'));
            for (const o of list) {
                const have = own.includes(o.id), on = wearing === o.id;
                const sw = `<i style="display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:-2px;background:#${o.shirt.toString(16).padStart(6, '0')}"></i><i style="display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:-2px;margin:0 6px 0 2px;background:#${o.pants.toString(16).padStart(6, '0')}"></i>`;
                h += this.row(o.name, have ? 'in the wardrobe' : '', '', have ? this.btn('wear', o.id, on ? 'Wearing it' : 'Put it on', 0, on) : this.btn('outfit', o.id, 'Buy and put on', o.price), sw);
            }
            h += `</div><p class="note">${g.police && g.police.wanted > 0 ? 'The police are looking for you: in other clothes they will not know you from a distance.' : 'What is bought here hangs in the wardrobe at home afterwards.'}</p>`;
        }
        $('storebody').innerHTML = h;
    }

    // The car thief's tools sold here.
    toolRows(shop) {
        const T = this.crimes.theft;
        let h = '';
        for (const id of Object.keys(TOOLS)) {
            const t = TOOLS[id];
            if (t.shop !== shop) continue;
            const left = T.kit[id] || 0;
            h += this.row(t.name, t.blurb, left ? `good for ${left} more` : '', left >= t.uses ? '<span class="small">new</span>' : this.btn('tool', id, left ? 'A new one' : 'Buy', t.price));
        }
        return h;
    }

    pay(price) {
        const g = this.game;
        if (price > g.money) { if (g.audio) g.audio.beep(3); return false; }
        g.money -= price;
        if (g.audio && price > 0) g.audio.cash();
        return true;
    }

    act(d) {
        const g = this.game, L = this.L, what = d.do, v = d.v, R = g.roster;
        if (what === 'buy') {
            const gun = gunOf(v);
            if (!gun || L.has(v) || !this.pay(gun.$)) return;
            L.give(v, 0);
            g.weapons.equip(v, true);
        } else if (what === 'fill') {
            const it = L.inv[v], gun = gunOf(v);
            if (!it || !this.pay(v === 'lockpick' ? PICKS : REFILL)) return;
            it.mag = gun.mag[0];
        } else if (what === 'bottle') {
            const gun = gunOf(v), it = L.inv[v];
            if (!it || it.mag + (L.ammo.bottle || 0) >= 6 || !this.pay(gun.$)) return;
            if (it.mag <= 0) it.mag = 1; else L.addAmmo('bottle', 1);
        } else if (what === 'outfit') {
            const o = OUTFITS.find((x) => x.id === v);
            if (!o || !R || R.cur.wardrobe.includes(v) || !this.pay(o.price)) return;
            R.cur.wardrobe.push(v);
            R.wear(v);
        } else if (what === 'wear') { if (R) R.wear(v); }
        else if (what === 'tool') { const t = TOOLS[v]; if (!t || !this.pay(t.price)) return; this.crimes.theft.give(v); }
        else if (what === 'sell') this.crimes.burglary.sell(this.place);
        this.renderStore();
        g.autosaveSoon('shop');
    }

    // ------------------------------------------------------------------ the record
    render() {
        const g = this.game, C = this.crimes, R = g.roster, pol = g.police;
        const rec = C.record, st = C.stats;
        const name = R ? R.cur.name : 'You';
        $('recordtitle').textContent = `Criminal record: ${name}`;
        const count = (s) => rec.filter((e) => e.status === s).length;
        const chip = (label, v) => `<span class="chip">${label} <b>${v}</b></span>`;
        let h = `<div class="chips recsum">${chip('Offences', rec.length)}${chip('Nobody saw', count(0))}${chip('Seen, not reported', count(1))}${chip('Reported', count(2) + count(3))}${chip('Pinned on you', count(3))}${chip('Convictions', count(4))}</div>`;
        const heat = pol && pol.wanted > 0 ? `Wanted now: ${'★'.repeat(pol.wanted)}. ${esc(C.response.line || '')}` : 'The police are not looking for you.';
        h += `<p class="small">${heat}</p>`;
        h += `<div class="chips recstats">${chip('Killed', st.kills || 0)}${chip('Cars taken', st.cars || 0)}${chip('Robberies', st.robberies || 0)}${chip('Burglaries', st.burglaries || 0)}<span class="chip money">Money from crime <b>${money(st.takings || 0)}</b></span>${chip('Arrests', st.arrests || 0)}${chip('In hospital', st.deaths || 0)}${chip('Chases escaped', st.escapes || 0)}${chip('In the bag for the fence', C.burglary.swag.length)}</div>`;
        if (!rec.length) h += '<p>A clean sheet. Nothing is known against this person.</p>';
        else {
            h += '<table class="rectable"><tr><th>When</th><th>Where</th><th>What was done</th><th>What the police know</th></tr>';
            for (let i = rec.length - 1; i >= Math.max(0, rec.length - 60); i--) {
                const e = rec[i];
                const hh = Math.floor(e.hour), mm = Math.floor((e.hour - hh) * 60);
                h += `<tr class="s${e.status}"><td>Day ${e.day + 1}, ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</td><td>${esc(e.where || '')}</td><td><b>${esc(e.name)}</b>${e.detail ? `<br><span class="small">${esc(e.detail)}</span>` : ''}</td><td>${STATUS[e.status]}${e.note && e.note.toLowerCase() !== STATUS[e.status].toLowerCase() ? `<br><span class="small">${esc(e.note)}</span>` : ''}</td></tr>`;
            }
            h += '</table>';
        }
        $('recordbody').innerHTML = h;
        void CRIME; void GUNS;
    }

    // J in play: the pause menu, opened at the record.
    key() {
        const g = this.game;
        if (g.state !== 'playing') return;
        g.pause();
        g.ui.push('record');
        this.render();
    }

    blips() { /* the shops are markers (activities.js) */ }
}
