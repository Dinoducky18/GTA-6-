// Saves in and out (round 22).
//
//   Settings, Game     "Export save to a file" and "Import save from a file": the same code as the Saved games
//                      screen (ui/saves.js exportFile / importText), reachable where a player looks first.
//   the desktop app    the one-game app is the HD edition, with its own storage; games saved in the app's older
//                      Full, Light and Mini editions are in theirs. The app (desktop/oldsaves.js) reads those and
//                      hands them over through two checked calls, window.sbsDesktop.oldSaves.list() and .get();
//                      nothing is changed or deleted where they were. On the first start, when there is such a
//                      save and it is newer than anything saved here (or nothing is saved here), the title screen
//                      offers to bring the newest over: "Bring it over" / "Not now" / "Do not ask again". Later
//                      the same is on the Saved games screen and in Settings, Game: "Bring a save over from the
//                      Full or Light edition".
//                      A save brought over goes through importSave() into a free slot; a slot in use is never
//                      written over. Only saves of the city this page is playing are offered (each city has its
//                      own saves and its own map: a place in one is not a place in another).
//
// settings.oldSaves remembers the offer: 'none' (looked: nothing to bring), 'done' (brought over), 'never' (do not
// ask again); "Not now" leaves it unset, so the next start asks again.

import { listSaves, loadGame, saveSettings, SLOT_NAMES } from '../core/settings.js';
import { saveLine } from '../ui/saves.js';
import { CITY } from '../core/city.js';

const ED_NAMES = { full: 'Full', light: 'Light', mini: 'Mini', hd: 'HD' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class SavePort {
    constructor(game) {
        this.game = game;
        this.note = ''; this.bad = false;
        this.file = null;
        this.box = null;
    }
    get bridge() { const D = typeof window !== 'undefined' ? window.sbsDesktop : null; return D && D.oldSaves && typeof D.oldSaves.list === 'function' && typeof D.oldSaves.get === 'function' ? D.oldSaves : null; }

    // ---------------------------------------------------------------- Settings: export, import
    say(text, bad = false) {
        this.note = text || ''; this.bad = !!bad;
        const n = document.getElementById('saveportnote');
        if (n) { n.textContent = this.note; n.classList.toggle('bad', this.bad); }
    }
    mirror() { const n = this.game.saves && this.game.saves.note; if (n) this.say(n.textContent, n.classList.contains('bad')); }
    exportNewest() {
        const g = this.game;
        // (from the pause menu: the game as it is now, not as it was at the last autosave)
        if (g.state === 'paused') { try { g.save('auto', true); } catch (e) { /* the last save is exported */ } }
        const newest = loadGame();
        if (!newest) { this.say('There is no saved game to export yet: play first, the game saves by itself.', true); return null; }
        g.saves.exportFile(newest.slot);
        this.mirror();
        return newest.slot;
    }
    pickFile() {
        if (!this.file) {
            const f = document.createElement('input');
            f.type = 'file'; f.accept = '.json,.sbs,application/json'; f.id = 'saveportfile'; f.tabIndex = -1;
            f.style.display = 'none';
            f.addEventListener('change', () => {
                const file = f.files && f.files[0];
                if (!file) return;
                if (file.size > 8 * 1048576) { this.say('That file is too large to be a save of this game.', true); return; }
                const r = new FileReader();
                r.onload = () => this.importText(String(r.result || ''));
                r.onerror = () => this.say('That file could not be read', true);
                r.readAsText(file);
            });
            document.body.appendChild(f);
            this.file = f;
        }
        this.file.value = '';
        this.file.click();
    }
    // A save from a file's text into the first free slot (ui/saves.js importText). Returns the slot or null.
    importText(text) {
        const g = this.game, ui = g.ui, was = ui.current;
        const slot = g.saves.importText(text);
        this.mirror();
        // (on the title screen an import shows the title again, for its Continue button: back to where the player was)
        if (was && was !== 'title' && ui.current !== was) ui.show(was);
        if (slot && this.note && !this.bad) this.say(`${this.note}. ${g.state === 'title' ? 'Continue on the title screen plays it.' : 'Load it from the pause menu, Saved games.'}`);
        return slot;
    }
    rows({ section, row, form }) {
        const ui = this.game.ui;
        section('Game');
        const ex = ui.button('Export save to a file', () => this.exportNewest(), 'btn');
        ex.id = 'btn-save-export';
        row('Keep a save safe', ex, 'Writes your newest saved game to a file you can keep, copy to another computer or import again. The Saved games screen exports any slot.');
        const im = ui.button('Import save from a file', () => this.pickFile(), 'btn');
        im.id = 'btn-save-import';
        row('Bring a save back', im, 'Reads a file exported from this game (in a browser or in the app) into the first free save slot. Nothing is written over.');
        const note = ui.el('div', 'note', this.note);
        note.id = 'saveportnote'; note.setAttribute('role', 'status'); note.setAttribute('aria-live', 'polite');
        note.style.gridColumn = '1 / -1';
        note.classList.toggle('bad', this.bad);
        // (the desktop app: also here, because the title screen shows "Load game" only once something is saved)
        if (this.bridge) {
            const old = ui.button('Bring a save over from the Full or Light edition', () => { this.manualOffer((t, bad) => this.say(t, bad)); }, 'btn');
            old.id = 'btn-oldsaves-settings';
            row('From an older edition', old, 'Games saved in this app\'s Full, Light or Mini edition can be brought over into a free save slot here. Nothing is changed where they were saved.');
        }
        note.dataset.sec = 'Game';
        form.appendChild(note);
    }

    // ---------------------------------------------------------------- the desktop app: saves of the older editions
    mark(v) { const s = this.game.settings; s.oldSaves = v; try { saveSettings(s); } catch (e) { /* asked again next time */ } }

    // The older editions' saves of this city, the newest first: [{ edition, slot, savedAt, bytes }].
    // null: the app does not answer this page (not the edition that may ask, or an older app).
    async find() {
        const b = this.bridge;
        if (!b) return null;
        let list = null;
        try { list = await b.list(); } catch (e) { list = null; }
        if (!Array.isArray(list)) return null;
        return list.filter((e) => e && typeof e.edition === 'string' && typeof e.slot === 'string' && (e.city || 'miami') === CITY)
            .map((e) => ({ edition: e.edition, slot: e.slot, savedAt: Number(e.savedAt) || 0, bytes: Number(e.bytes) || 0 }))
            .sort((a, b2) => b2.savedAt - a.savedAt);
    }
    // One of them as text and as what the save screen shows of it; null when it cannot be read.
    async read(entry) {
        let text = null;
        try { text = await this.bridge.get(entry.edition, entry.slot, CITY); } catch (e) { text = null; }
        if (typeof text !== 'string' || !text) return null;
        let g = null;
        try { g = JSON.parse(text); } catch (e) { return null; }
        if (!g || typeof g !== 'object' || g.version !== 1 || typeof g.money !== 'number') return null;
        const sm = g.summary || {};
        const line = saveLine({ savedAt: g.savedAt || 0, summary: { who: sm.who || 'Player', place: sm.place || 'Miami', money: sm.money ?? g.money ?? 0, playTime: sm.playTime ?? g.playTime ?? 0, wearing: typeof sm.wearing === 'string' ? sm.wearing.slice(0, 80) : '' } });
        return { ...entry, text, line, savedAt: g.savedAt || entry.savedAt };
    }

    // The first start in the app: offer the newest, once it is known to be worth offering.
    async autoOffer() {
        const s = this.game.settings;
        if (!this.bridge || s.oldSaves === 'never' || s.oldSaves === 'done' || s.oldSaves === 'none') return 'skipped';
        const list = await this.find();
        if (list === null) return 'not asked';
        if (!list.length) { this.mark('none'); return 'none'; }
        const own = loadGame();
        if (own && (own.savedAt || 0) >= list[0].savedAt) { this.mark('none'); return 'older'; }
        const item = await this.read(list[0]);
        if (!item) { this.mark('none'); return 'unreadable'; }
        // (the player is already playing: nothing is put in the way; the next start asks)
        if (this.game.state !== 'title') return 'late';
        this.dialog([item], true);
        return 'offered';
    }
    // From the Saved games screen: every save of the older editions, to choose from.
    // (say: where to put a line when there is nothing to show: the Saved games screen's note, or the settings')
    async manualOffer(say) {
        const sv = say ? { say } : this.game.saves;
        const list = await this.find();
        if (list === null) { sv.say('This edition cannot read the other editions\' saves here. Export the save to a file there and import it here.', true); return 'not asked'; }
        const items = [];
        for (const e of list.slice(0, 12)) { const it = await this.read(e); if (it) items.push(it); }
        if (!items.length) { sv.say(`No saved game of the Full, Light or Mini edition was found on this computer${CITY === 'miami' ? '' : ' for this city'}.`); return 'none'; }
        this.dialog(items, false);
        return 'offered';
    }

    close() { if (this.box) { this.box.remove(); this.box = null; } }
    dialog(items, auto) {
        this.close();
        const ui = this.game.ui;
        const box = document.createElement('div');
        box.id = 'oldsavebox';
        box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Bring a saved game over');
        box.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,8,24,0.72);z-index:200;';
        const card = document.createElement('div');
        card.style.cssText = 'background:rgba(16,18,48,0.97);border:1px solid rgba(255,255,255,0.18);border-radius:0.8rem;padding:1.3rem 1.5rem;max-width:36rem;width:90%;max-height:86vh;overflow:auto;color:#fff;';
        const one = items.length === 1;
        const head = document.createElement('div');
        head.innerHTML = `<div style="font-size:1.25rem;font-weight:700;margin-bottom:0.3rem">${one ? `A saved game from the ${esc(ED_NAMES[items[0].edition] || items[0].edition)} edition` : 'Saved games from the other editions'}</div>`
            + `<div class="small" style="opacity:0.85;margin-bottom:0.8rem">${one ? 'It was' : 'They were'} made in this app before. Bring ${one ? 'it' : 'one'} over to play on here? It goes into a free save slot of this edition; nothing is changed where it was saved, and no save here is written over.</div>`;
        card.appendChild(head);
        const status = document.createElement('div');
        status.id = 'oldsavenote'; status.className = 'note'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
        for (const it of items) {
            const rowEl = document.createElement('div');
            rowEl.className = 'oldsave';
            rowEl.dataset.edition = it.edition; rowEl.dataset.slot = it.slot;
            rowEl.style.cssText = 'display:flex;gap:0.8rem;align-items:center;justify-content:space-between;margin:0.4rem 0;padding:0.6rem 0.8rem;border-radius:0.5rem;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);';
            const what = document.createElement('div');
            what.innerHTML = `<b>${esc(ED_NAMES[it.edition] || it.edition)} edition &middot; ${esc(SLOT_NAMES[it.slot] || it.slot)}</b><div class="small" style="opacity:0.85">${esc(it.line)}</div>`;
            const b = ui.button('Bring it over', () => this.bring(it, card, status), 'btn');
            b.dataset.do = 'bring';
            if (one) b.id = 'btn-oldsave-yes';
            rowEl.appendChild(what); rowEl.appendChild(b);
            card.appendChild(rowEl);
        }
        card.appendChild(status);
        const foot = document.createElement('div');
        foot.style.cssText = 'display:flex;gap:0.6rem;flex-wrap:wrap;margin-top:0.8rem;';
        const later = ui.button('Not now', () => this.close(), 'btn');
        later.id = 'btn-oldsave-later';
        foot.appendChild(later);
        if (auto) {
            const never = ui.button('Do not ask again', () => { this.mark('never'); this.close(); }, 'btn');
            never.id = 'btn-oldsave-never';
            foot.appendChild(never);
            const hint = document.createElement('div');
            hint.className = 'small'; hint.style.cssText = 'opacity:0.75;flex-basis:100%;';
            hint.textContent = 'Later you find this under Load game (Saved games): "Bring a save over from the Full or Light edition".';
            foot.appendChild(hint);
        }
        card.appendChild(foot);
        box.appendChild(card);
        // (clicks and keys stay in the dialog: nothing behind it is pressed by accident)
        box.addEventListener('click', (e) => e.stopPropagation());
        box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') this.close(); });
        document.body.appendChild(box);
        this.box = box;
        const first = card.querySelector('button');
        if (first) first.focus();
    }
    bring(it, card, status) {
        const g = this.game;
        const say = (t, bad) => { status.textContent = t; status.classList.toggle('bad', !!bad); };
        const free = listSaves().find((s) => s.empty && s.slot !== 'auto');
        if (!free) { say('All three save slots of this edition are in use. Delete one on the Saved games screen, then bring the save over from there.', true); return null; }
        const slot = this.importText(it.text);
        if (!slot) { say((g.saves.note && g.saves.note.textContent) || 'The save could not be stored.', true); return null; }
        this.mark('done');
        // the dialog says what happened, with one button
        card.textContent = '';
        const done = document.createElement('div');
        done.id = 'oldsavedone';
        done.innerHTML = `<div style="font-size:1.2rem;font-weight:700;margin-bottom:0.4rem">Brought over</div><div class="small" style="opacity:0.9;margin-bottom:0.9rem">The ${esc(ED_NAMES[it.edition] || it.edition)} edition's game is now in ${esc(SLOT_NAMES[slot] || slot)} of this edition${g.state === 'title' ? ': Continue plays the newest save' : ''}. It is still where it was, too.</div>`;
        card.appendChild(done);
        const ok = g.ui.button('OK', () => this.close(), 'btn');
        ok.id = 'btn-oldsave-ok';
        card.appendChild(ok);
        ok.focus();
        return slot;
    }

    // The Saved games screen's own button (desktop app only).
    savesButton() {
        if (!this.bridge || document.getElementById('btn-oldsaves')) return;
        const bar = document.querySelector('#saves .menu.row');
        if (!bar) return;
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'btn-oldsaves';
        b.textContent = 'Bring a save over from the Full or Light edition';
        b.addEventListener('click', () => { this.manualOffer(); });
        bar.appendChild(b);
    }
}

export function installSavePort(game) {
    if (game.savePort) return game.savePort;
    const sp = new SavePort(game);
    game.savePort = sp;
    if (game.ui && game.ui.addSettings) game.ui.addSettings((api) => sp.rows(api));
    if (typeof window !== 'undefined' && sp.bridge) {
        sp.savesButton();
        // the first time the title screen is up (a game that starts by itself, after a restart or a flight, is left alone)
        let tries = 0;
        const t = setInterval(() => {
            tries++;
            if (window.__NH_started && game.state === 'title') { clearInterval(t); setTimeout(() => { sp.autoOffer().then((r) => { sp.offerResult = r; }, () => { sp.offerResult = 'error'; }); }, 600); }
            else if (window.__NH_started || tries > 2400) clearInterval(t);
        }, 500);
    }
    return sp;
}
