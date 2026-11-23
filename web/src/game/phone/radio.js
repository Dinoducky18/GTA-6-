// Radio: the five stations through earphones, so they play on foot as well as in a car
// (audio/radio.js; the same station as the car radio's , and . keys choose).

import { STATIONS } from '../../audio/radio.js';
import { row, line, ICON } from './kit.js';

const STYLE = { synth: 'synth pop', lounge: 'lounge jazz', drive: 'rock', chill: 'slow electronics', house: 'house' };

export function radioApp(game, phone) {
    const set = (k) => {
        const A = game.audio;
        if (!A) return;
        A.station = k; A.radioText = '';
        phone.earphones = k >= 0;
        A.radioAnywhere = phone.earphones;
        phone.render();
    };
    const open = (s) => {
        const A = game.audio;
        if (!A) { line(s, 'No sound on this device.'); return null; }
        const on = phone.earphones || (game.mode === 'drive' && A.station >= 0);
        line(s, phone.earphones ? 'Earphones in: the radio plays wherever you are.' : 'Choose a station to listen through earphones.');
        STATIONS.forEach((st, k) => {
            const r = row(s, { title: st.name, sub: STYLE[st.style] || st.style, right: on && A.station === k ? 'playing' : '', cls: on && A.station === k ? 'done' : '', pick: () => set(k) });
            r.dataset.station = k;
        });
        row(s, { title: 'Off', sub: 'Earphones out', right: !on ? 'off' : '', pick: () => set(-1) }).dataset.station = -1;
        return null;
    };
    return { id: 'radio', name: 'Radio', icon: ICON.radio, open };
}
