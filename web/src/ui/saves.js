// Saved games: the autosave slot and three slots the player saves into by hand, each
// with a line that says what is in it (who, where, money, time played, when), and Save
// here, Load, Export to a file, Delete (asked twice). A save from a file is imported
// into the first empty slot. Every failure of the browser's storage is said here.

import { listSaves, deleteSave, exportSave, importSave, storageErrorText } from '../core/settings.js';

const $ = (id) => document.getElementById(id);

export function playTimeText(secs) {
    const m = Math.floor((secs || 0) / 60);
    return m < 60 ? `${m} min played` : `${Math.floor(m / 60)} h ${m % 60} min played`;
}
export function saveLine(s) {
    const d = new Date(s.savedAt || 0);
    const when = s.savedAt ? `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : '';
    const sm = s.summary;
    return `${sm.who}${sm.wearing ? ` (${sm.wearing})` : ''} · ${sm.place} · $${Math.round(sm.money).toLocaleString('en-US')} · ${playTimeText(sm.playTime)}${when ? ` · ${when}` : ''}`;
}

export class SavesScreen {
    // api: { inGame(): bool, save(slot): bool, load(slot) }
    constructor(ui, api) {
        this.ui = ui; this.api = api;
        this.list = $('saveslist'); this.note = $('savesnote'); this.file = $('savefile');
        ui.on('saves', () => this.open());
        ui.on('import', () => { this.file.value = ''; this.file.click(); });
        this.file.addEventListener('change', () => {
            const f = this.file.files && this.file.files[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => this.importText(String(r.result || ''));
            r.onerror = () => this.say('That file could not be read', true);
            r.readAsText(f);
        });
    }

    open() { this.say(''); this.ui.push('saves'); this.render(); this.ui.focusFirst(); }
    say(text, bad = false) { this.note.textContent = text || ''; this.note.classList.toggle('bad', !!bad); }

    render() {
        const ui = this.ui, inGame = this.api.inGame();
        this.list.innerHTML = '';
        for (const s of listSaves()) {
            const item = ui.el('div', `item${s.empty ? ' empty' : ''}`);
            item.dataset.slot = s.slot;
            const what = ui.el('div', 'what');
            what.appendChild(ui.el('b', '', s.name));
            what.appendChild(ui.el('span', '', s.empty ? (s.slot === 'auto' ? 'Nothing saved yet: the game saves here by itself' : 'Empty') : saveLine(s)));
            const acts = ui.el('div', 'acts');
            if (inGame && s.slot !== 'auto') acts.appendChild(this.act('Save here', 'save', () => {
                const go = () => { const ok = this.api.save(s.slot); this.say(ok ? `Saved in ${s.name}` : `Not saved: ${storageErrorText() || 'the browser refused to store it'}`, !ok); this.render(); };
                if (s.empty) go(); else ui.confirm(acts.querySelector('[data-do="save"]'), 'Replace this save?', go);
            }, 'btn small'));
            if (!s.empty) {
                acts.appendChild(this.act('Load', 'load', () => this.api.load(s.slot), 'btn small'));
                acts.appendChild(this.act('Export', 'export', () => this.exportFile(s.slot), 'btn small'));
                acts.appendChild(this.act('Delete', 'delete', (b) => ui.confirm(b, `Delete ${s.name}?`, () => {
                    const ok = deleteSave(s.slot);
                    this.say(ok ? `${s.name} deleted` : `Not deleted: ${storageErrorText() || 'the browser refused'}`, !ok);
                    this.render();
                    if (this.api.changed) this.api.changed();
                }), 'btn small danger'));
            }
            item.appendChild(what); item.appendChild(acts);
            this.list.appendChild(item);
        }
    }
    act(label, what, fn, cls) { const b = this.ui.button(label, fn, cls); b.dataset.do = what; return b; }

    // The text of the file a slot is exported to (null: the slot is empty).
    exportText(slot) { return exportSave(slot); }
    exportFile(slot) {
        const text = this.exportText(slot);
        if (!text) { this.say('There is nothing in that slot to export', true); return; }
        try {
            const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
            const a = document.createElement('a');
            a.href = url; a.download = `SBS-save-${slot}-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
            this.say('Exported: the file is in your downloads folder');
        } catch (e) { this.say('This browser would not write the file', true); }
    }
    // A save from the text of a file, into the first empty slot. Returns the slot or null.
    importText(text) {
        const free = listSaves().find((s) => s.empty && s.slot !== 'auto');
        if (!free) { this.say('All three slots are in use: delete one, then import', true); return null; }
        const r = importSave(text, free.slot);
        this.say(r.ok ? `Imported into ${free.name}` : r.error, !r.ok);
        this.render();
        if (r.ok && this.api.changed) this.api.changed();
        return r.ok ? free.slot : null;
    }
}
