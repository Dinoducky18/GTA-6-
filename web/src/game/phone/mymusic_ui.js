// My Music outside the phone: songs dropped on the game's window, the settings' "My Music"
// section, "Outside music", and My Music as the station of every car the player gets into.
//
//   - Drag music files, or a whole folder, onto the game's window at any time (playing, paused,
//     in a menu): they are added to My Music (audio/mymusic.js). A note says how many, and
//     which files could not be read and why.
//   - Settings (and so the pause menu's Settings), section "My Music": Add songs, Add a folder,
//     every song with a Remove button, the files that could not be read, "Every car plays My
//     Music" and "Outside music" (the game's own radio silent everywhere: audio.js).
//   - Every car plays My Music: getting into any car sets the radio to My Music while it has
//     songs (a comparison of the vehicle a frame, in phone.update).
//
// Nothing here runs per frame but that comparison; the listeners act only on their events.

import { MY_STATION } from '../../audio/radio.js';
import { pickMusic, folderPicking } from './spotify.js';

export function installMyMusicUI(game, phone) {
    const mine = () => (game.audio && game.audio.radio ? game.audio.radio.mine : null);
    const s = game.settings || {};
    if (typeof s.myMusicDefault !== 'boolean') s.myMusicDefault = false;
    if (typeof s.outsideMusic !== 'boolean') s.outsideMusic = false;
    const say = (n, m) => {
        const bad = m && m.failed.length ? ` ${m.failed.length} could not be read: ${m.failed.slice(0, 3).map((f) => `${f.name} (${f.why})`).join('; ')}${m.failed.length > 3 ? ' ...' : ''}` : '';
        if (game.ui && game.ui.toast) game.ui.toast(n ? `My Music: ${n} song${n === 1 ? '' : 's'} added.${bad}` : `My Music: nothing added.${bad}`, { kind: n ? 'good' : 'info', key: 'mymusic', secs: bad ? 8 : 4 });
        phone.added = n;
    };
    // ---- drag and drop on the window
    let over = 0;
    const isFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    window.addEventListener('dragover', (e) => { if (!isFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    window.addEventListener('dragenter', (e) => {
        if (!isFiles(e) || over++) return;
        if (game.ui && game.ui.toast) game.ui.toast('Drop music files or a folder to add them to My Music', { kind: 'info', key: 'mymusic', secs: 3 });
    });
    window.addEventListener('dragleave', () => { over = Math.max(0, over - 1); });
    window.addEventListener('drop', async (e) => {
        if (!isFiles(e)) return;
        e.preventDefault();
        over = 0;
        const m = mine();
        if (!m) return;
        const n = await m.fromDrop(e.dataTransfer);
        phone.dropped = (phone.dropped || 0) + 1;
        say(n, m);
        if (phone.isOpen && phone.view && phone.view.app === 'radio') phone.render();
    });
    // ---- the settings' section
    if (game.ui && game.ui.addSettings) {
        game.ui.addSettings(({ section, row, toggle, form }) => {
            section('My Music');
            const m = mine();
            const box = document.createElement('div');
            box.id = 'mymusic-settings';
            box.style.cssText = 'grid-column: 1 / -1; display: flex; flex-direction: column; gap: 0.3rem;';
            const draw = () => {
                const mm = mine();
                box.textContent = '';
                const btn = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = text; b.addEventListener('click', fn); return b; };
                const line = (text, cls) => { const d = document.createElement('div'); d.className = cls || 'note'; d.textContent = text; box.appendChild(d); return d; };
                if (!mm) { line('My Music is not available here (no sound on this device).'); return; }
                line(mm.note || 'Your own music files, kept in this browser (never in the game\'s file). Drop files or a folder on the window, or add them here. They play on the station "My Music" in cars and in the phone\'s Spotify.');
                const bar = document.createElement('div'); bar.style.cssText = 'display:flex; gap:0.4rem; flex-wrap:wrap;';
                bar.appendChild(btn('Add songs', () => pickMusic(mm, false, (n) => { say(n, mm); draw(); })));
                if (folderPicking()) bar.appendChild(btn('Add a folder', () => pickMusic(mm, true, (n) => { say(n, mm); draw(); })));
                box.appendChild(bar);
                if (mm.failed.length) line(`Could not be read: ${mm.failed.map((f) => `${f.name} (${f.why})`).join('; ')}`);
                if (!mm.songs.length) line('No songs yet.');
                for (const a of mm.artists()) {
                    const h = line(`${a.name} (${a.idx.length})`, 'mymusic-artist'); h.style.cssText = 'font-weight:800; margin-top:0.3rem;';
                    for (const i of a.idx) {
                        const sg = mm.songs[i], r = document.createElement('div');
                        r.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:0.5rem;';
                        r.dataset.song = String(i);
                        const t = document.createElement('span'); t.textContent = sg.title; r.appendChild(t);
                        r.appendChild(btn('Remove', async () => { await mm.remove(sg.id); draw(); }));
                        box.appendChild(r);
                    }
                }
            };
            draw();
            box._draw = draw;
            // (the list follows My Music while the settings show: the box of the form now on the page)
            if (m && !m.settingsHooked) { m.settingsHooked = true; m.onChange(() => { const b = document.getElementById('mymusic-settings'); if (b && b._draw) b._draw(); }); }
            row('Songs', box);
            row('Every car plays My Music', toggle('myMusicDefault'), 'Getting into any car puts the radio on My Music (while it has songs).');
            row('Outside music', toggle('outsideMusic'), 'The game\'s radio stays silent everywhere, so music from another tab or app is heard. Engines, guns and voices stay.');
            void form;
        });
    }
    // ---- every car plays My Music (called by phone.update every frame: one comparison)
    let lastVeh = null;
    return function tick() {
        const v = game.mode === 'drive' ? game.vehicle : null;
        if (v === lastVeh) return;
        lastVeh = v;
        const A = game.audio, m = mine();
        // (a pasted link playing goes on playing in the car: game/linkplayer.js)
        if (game.linkPlayer && game.linkPlayer.held) return;
        if (v && game.settings.myMusicDefault && A && m && m.songs.length && (v.type === 'car' || v.type === 'boat')) { A.station = MY_STATION; A.radioText = ''; }
    };
}
