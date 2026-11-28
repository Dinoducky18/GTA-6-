// Stats and Save: "Save now" (the autosave slot, at once), the progress through the
// game, the time played, and each of the four characters' own numbers.

import { storageErrorText } from '../../core/settings.js';
import { row, el, head, money, span, ICON } from './kit.js';

export function statsApp(game, phone) {
    const pair = (parent, k, v) => { const r = el('div', 'ph-kv', null, parent); el('span', null, k, r); el('b', null, String(v), r); return r; };
    const open = (s) => {
        const safe = game.safeToSave ? game.safeToSave() : true;
        const save = row(s, { title: 'Save now', sub: phone.saveNote || 'Writes the autosave slot', icon: ICON.stats, pick: () => {
            // (the game's own rule: never in the air, sinking, half way into a car, down or being arrested)
            if (game.safeToSave && !game.safeToSave()) phone.saveNote = 'Not now: wait until you are on the ground and safe';
            else { game.save('auto', true); phone.saveNote = game.saveOk ? 'Game saved' : `Not saved. ${storageErrorText() || 'The browser refused to store it.'}`; }
            phone.saved = game.saveOk;
            phone.render();
        } });
        save.dataset.act = 'save';
        if (!safe && !phone.saveNote) save.sEl.textContent = 'Wait until you are on the ground and safe';
        phone.saveNote = '';
        const pr = game.progress || {}, A = game.activities, M = A && A.map, Mi = game.missions;
        const b = el('div', 'ph-item ph-block', null, s);
        head(b, 'Progress');
        pair(b, 'Time played', span(game.playTime || 0));
        if (Mi) {
            let list = [];
            try { list = Mi.list(); } catch (e) { list = []; }
            const done = list.filter((m) => m.done).length;
            pair(b, 'Story', `Act ${Mi.currentAct()}`);
            pair(b, 'Missions and heists done', `${done}/${list.length}`);
        }
        pair(b, 'Postcards', `${(pr.postcards || []).length}/${game.totalCards()}`);
        pair(b, 'Stunt jumps', `${(pr.stunts || []).length}/${A ? A.ramps.length : 10}`);
        if (M) {
            pair(b, 'Hidden packages', `${(pr.packages || []).length}/${M.packages.length}`);
            pair(b, 'Places tried', `${Object.keys(pr.acts || {}).length}/${M.sites.length}`);
        }
        pair(b, 'Races with a time', Object.keys(pr.races || {}).length);
        if (game.street) pair(b, 'Reputation', game.street.label());      // (SBS r11 street events: events/index.js)
        const R = game.roster, C = game.crimes;
        if (R) for (const c of R.chars) {
            const me = c.i === game.who, st = (C && C.statsOf && C.statsOf[c.i]) || {};
            const d = el('div', 'ph-item ph-block', null, s);
            d.dataset.who = c.def.id;
            head(d, me ? `${c.name} (you)` : c.name);
            pair(d, 'Money', money(me ? game.money : c.money));
            const stars = me ? (game.police ? game.police.wanted : 0) : c.wanted;
            pair(d, 'Wanted', stars > 0 ? `${stars} star${stars > 1 ? 's' : ''}` : 'no');
            pair(d, 'Killed', st.kills || 0);
            pair(d, 'Cars taken', st.cars || 0);
            pair(d, 'Robberies', st.robberies || 0);
            pair(d, 'Burglaries', st.burglaries || 0);
            if (game.skills) game.skills.phoneRows((k, v) => pair(d, k, v), c.i);       // (skills that grow with use: skills.js)
        }
        return null;
    };
    return { id: 'stats', name: 'Stats', icon: ICON.stats, open };
}
